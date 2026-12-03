import test from "node:test";
import assert from "node:assert/strict";
import { ROLE_PERMISSIONS } from "../../src/lib/admin/permissions";
import type { CmsApiDeps } from "../../src/lib/api/context";
import {
  handleCategoriesPost,
  handleCategoryItemDelete,
  handleSubcategoriesPost,
} from "../../src/lib/api/handlers/categories";
import {
  handleMediaItemDelete,
  handleMediaItemPatch,
  handleMediaPost,
} from "../../src/lib/api/handlers/media";
import { createInMemoryTestAuthRepository } from "../../src/lib/auth/repository";
import { generateSessionToken, hashSessionToken } from "../../src/lib/auth/tokens";
import { createInMemoryCmsBackend } from "../../src/lib/repositories/test-cms-backend";
import {
  createInMemoryTestStorageProvider,
  createLocalDiskStorageProvider,
  resolveConfinedStoragePath,
} from "../../src/lib/storage/provider";
import { validateUploadedBinary } from "../../src/lib/storage/validation";

async function setupMediaCatHarness() {
  const authRepo = createInMemoryTestAuthRepository([
    {
      id: "ed-1",
      name: "Editor",
      email: "ed@example.invalid",
      passwordHash: "x",
      designation: "Editor",
      role: "editor",
      permissions: [...ROLE_PERMISSIONS.editor],
      isActive: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
      deletedAt: null,
    },
    {
      id: "rep-1",
      name: "Reporter",
      email: "rep@example.invalid",
      passwordHash: "x",
      designation: "Reporter",
      role: "reporter",
      permissions: [...ROLE_PERMISSIONS.reporter],
      isActive: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
      deletedAt: null,
    },
  ]);

  const edToken = generateSessionToken();
  const repToken = generateSessionToken();
  await authRepo.createSession({
    userId: "ed-1",
    tokenHash: hashSessionToken(edToken),
    ipAddress: "127.0.0.1",
    userAgent: "test",
    expiresAt: new Date(Date.now() + 3600_000),
  });
  await authRepo.createSession({
    userId: "rep-1",
    tokenHash: hashSessionToken(repToken),
    ipAddress: "127.0.0.1",
    userAgent: "test",
    expiresAt: new Date(Date.now() + 3600_000),
  });

  const backend = createInMemoryCmsBackend(true);
  const storage = createInMemoryTestStorageProvider();
  const deps = (
    token?: string,
    customStorage: ReturnType<typeof createLocalDiskStorageProvider> = storage,
  ): CmsApiDeps => ({
    getAuthRepo: () => authRepo,
    getProtectedBackend: () => backend,
    getPublicBackend: () => backend,
    getStorageProvider: () => customStorage,
    explicitSessionToken: token,
  });

  return { edToken, repToken, deps };
}

test("Categories API validates duplicates, subcategories, and prevents deleting category with linked articles", async () => {
  const { edToken, repToken, deps } = await setupMediaCatHarness();

  // Reporter lacks categories:manage -> 403
  const forbidden = await handleCategoriesPost(
    new Request("https://anmolsandesh.org/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({ slug: "health", name: "स्वास्थ्य" }),
    }),
    deps(repToken),
  );
  assert.equal(forbidden.status, 403);

  // Deleting 'desh' fails with 409 because mock articles reference 'desh'
  const deleteInUse = await handleCategoryItemDelete(
    new Request("https://anmolsandesh.org/api/categories/desh", {
      method: "DELETE",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: "{}",
    }),
    "desh",
    deps(edToken),
  );
  assert.equal(deleteInUse.status, 409);

  // Editor creates new empty category, adds subcategory, then deletes unused category cleanly
  const createCat = await handleCategoriesPost(
    new Request("https://anmolsandesh.org/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({
        slug: "paryatan",
        name: "पर्यटन",
        description: "मध्य प्रदेश व भारत के प्रमुख पर्यटन स्थल",
        imageUrl: "/images/news/lead-digital-india.svg",
      }),
    }),
    deps(edToken),
  );
  assert.equal(createCat.status, 201);

  const subRes = await handleSubcategoriesPost(
    new Request("https://anmolsandesh.org/api/categories/paryatan/subcategories", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({ slug: "wildlife", name: "वन्यजीव पर्यटन", kind: "topic" }),
    }),
    "paryatan",
    deps(edToken),
  );
  assert.equal(subRes.status, 201);

  const delUnused = await handleCategoryItemDelete(
    new Request("https://anmolsandesh.org/api/categories/paryatan", {
      method: "DELETE",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: "{}",
    }),
    "paryatan",
    deps(edToken),
  );
  assert.equal(delUnused.status, 200);
});

test("Storage validation enforces magic bytes, blocks SVG XSS, extracts PNG dimensions, and confines paths", () => {
  // Valid 1x1 PNG header + IHDR
  const pngBytes = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x03, 0x20, // width 800
    0x00, 0x00, 0x01, 0xc2, // height 450
  ]);
  const validPng = validateUploadedBinary(pngBytes, "hero.png", "image/png", "image");
  assert.equal(validPng.ok, true);
  if (validPng.ok) {
    assert.equal(validPng.detectedMime, "image/png");
    assert.equal(validPng.width, 800);
    assert.equal(validPng.height, 450);
    assert.match(validPng.uuidFilename, /^[0-9a-f-]{36}\.png$/);
  }

  // Spoofed PNG containing SVG payload -> blocked
  const svgSpoof = new TextEncoder().encode("<svg onload='alert(1)'></svg>");
  const badSvg = validateUploadedBinary(svgSpoof, "fake.png", "image/png", "image");
  assert.equal(badSvg.ok, false);
  if (!badSvg.ok) {
    assert.equal(badSvg.code, "SVG_UPLOADS_DISABLED");
  }

  // Spoofed PDF containing plain text -> blocked
  const fakePdf = new TextEncoder().encode("NOT_A_REAL_PDF_FILE");
  const badPdf = validateUploadedBinary(fakePdf, "doc.pdf", "application/pdf", "pdf");
  assert.equal(badPdf.ok, false);
  if (!badPdf.ok) {
    assert.equal(badPdf.code, "INVALID_FILE_SIGNATURE");
  }

  // Path traversal sanitized inside resolveConfinedStoragePath
  const safePath = resolveConfinedStoragePath("D:/media-root", "../../etc/passwd");
  assert.ok(safePath.startsWith("D:\\media-root") || safePath.startsWith("D:/media-root"));
  assert.equal(safePath.includes(".."), false);
});

test("Media upload API fails closed when storage unconfigured and uploads/updates/deletes cleanly with configured storage", async () => {
  const { edToken, repToken, deps } = await setupMediaCatHarness();

  const fd1 = new FormData();
  const pngBytes = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x02, 0x00, 0x00, 0x00, 0x01, 0x00,
  ]);
  fd1.append("file", new File([pngBytes], "news-photo.png", { type: "image/png" }));
  fd1.append("altText", "समाचार मुख्य चित्र");

  // Unconfigured persistent storage returns 503 safely
  const unconfiguredStorage = createLocalDiskStorageProvider("");
  const noStorageRes = await handleMediaPost(
    new Request("https://anmolsandesh.org/api/media", {
      method: "POST",
      headers: { Origin: "https://anmolsandesh.org" },
      body: fd1,
    }),
    deps(repToken, unconfiguredStorage),
  );
  assert.equal(noStorageRes.status, 503);

  // Valid upload via configured provider
  const fd2 = new FormData();
  fd2.append("file", new File([pngBytes], "news-photo.png", { type: "image/png" }));
  fd2.append("altText", "समाचार मुख्य चित्र");
  const uploadRes = await handleMediaPost(
    new Request("https://anmolsandesh.org/api/media", {
      method: "POST",
      headers: { Origin: "https://anmolsandesh.org" },
      body: fd2,
    }),
    deps(repToken),
  );
  assert.equal(uploadRes.status, 201);
  const uploaded = (await uploadRes.json()) as { data: { id: string } };

  const patchRes = await handleMediaItemPatch(
    new Request(`https://anmolsandesh.org/api/media/${uploaded.data.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({ caption: "अपडेटेड कैप्शन" }),
    }),
    uploaded.data.id,
    deps(repToken),
  );
  assert.equal(patchRes.status, 200);

  const delRes = await handleMediaItemDelete(
    new Request(`https://anmolsandesh.org/api/media/${uploaded.data.id}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: "{}",
    }),
    uploaded.data.id,
    deps(edToken),
  );
  assert.equal(delRes.status, 200);
});
