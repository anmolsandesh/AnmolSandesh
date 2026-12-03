import test from "node:test";
import assert from "node:assert/strict";
import { ROLE_PERMISSIONS } from "../../src/lib/admin/permissions";
import type { CmsApiDeps } from "../../src/lib/api/context";
import {
  handleBreakingNewsGet,
  handleBreakingNewsPost,
} from "../../src/lib/api/handlers/breaking-news";
import {
  handleEpaperPageDelete,
  handleEpaperPagesPost,
  handleEpaperPagesReorder,
  handleEpaperPdfAttach,
  handleEpaperPost,
  handleEpaperPublish,
} from "../../src/lib/api/handlers/epaper";
import {
  handleActivityGet,
  handleSettingsGet,
  handleSettingsPatch,
} from "../../src/lib/api/handlers/settings-and-activity";
import { createInMemoryTestAuthRepository } from "../../src/lib/auth/repository";
import { generateSessionToken, hashSessionToken } from "../../src/lib/auth/tokens";
import { createInMemoryCmsBackend } from "../../src/lib/repositories/test-cms-backend";
import { createInMemoryTestStorageProvider } from "../../src/lib/storage/provider";

async function setupOtherCmsHarness() {
  const authRepo = createInMemoryTestAuthRepository([
    {
      id: "sa-1",
      name: "Super Admin",
      email: "sa@example.invalid",
      passwordHash: "x",
      designation: "Super Admin",
      role: "super_admin",
      permissions: [...ROLE_PERMISSIONS.super_admin],
      isActive: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
      deletedAt: null,
    },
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
      id: "ep-1",
      name: "Epaper Mgr",
      email: "ep@example.invalid",
      passwordHash: "x",
      designation: "Epaper Manager",
      role: "epaper_manager",
      permissions: [...ROLE_PERMISSIONS.epaper_manager],
      isActive: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
      deletedAt: null,
    },
  ]);

  const saToken = generateSessionToken();
  const edToken = generateSessionToken();
  const epToken = generateSessionToken();

  for (const [uid, tok] of [
    ["sa-1", saToken],
    ["ed-1", edToken],
    ["ep-1", epToken],
  ] as const) {
    await authRepo.createSession({
      userId: uid,
      tokenHash: hashSessionToken(tok),
      ipAddress: "127.0.0.1",
      userAgent: "test",
      expiresAt: new Date(Date.now() + 3600_000),
    });
  }

  const backend = createInMemoryCmsBackend(true);
  const storage = createInMemoryTestStorageProvider();
  const deps = (token?: string): CmsApiDeps => ({
    getAuthRepo: () => authRepo,
    getProtectedBackend: () => backend,
    getPublicBackend: () => backend,
    getStorageProvider: () => storage,
    explicitSessionToken: token,
  });

  return { saToken, edToken, epToken, deps };
}

test("E-Paper CRUD, completeness validation, page add/reorder/delete, PDF attach, and RBAC", async () => {
  const { edToken, epToken, deps } = await setupOtherCmsHarness();

  // Editor lacks epaper:manage -> 403
  const edForbidden = await handleEpaperPost(
    new Request("https://anmolsandesh.org/api/epaper", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({
        publicationDate: "2026-12-10",
        editionName: "भोपाल संस्करण",
        coverUrl: "/images/epaper/2026-12-03/page-1.svg",
      }),
    }),
    deps(edToken),
  );
  assert.equal(edForbidden.status, 403);

  // epaper_manager creates draft with 0 pages
  const createRes = await handleEpaperPost(
    new Request("https://anmolsandesh.org/api/epaper", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({
        publicationDate: "2026-12-10",
        editionName: "भोपाल मुख्य संस्करण",
        cityEdition: "भोपाल",
        coverUrl: "/images/epaper/2026-12-03/page-1.svg",
        status: "draft",
      }),
    }),
    deps(epToken),
  );
  assert.equal(createRes.status, 201);
  const editionId = ((await createRes.json()) as { data: { id: string } }).data.id;

  // Publishing edition with 0 pages fails completeness check (422 EPAPER_INCOMPLETE)
  const incompletePub = await handleEpaperPublish(
    new Request(`https://anmolsandesh.org/api/epaper/${editionId}/publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({ status: "published" }),
    }),
    editionId,
    deps(epToken),
  );
  assert.equal(incompletePub.status, 422);

  // Add 2 pages, reorder them, attach PDF, delete 1, then publish succeeds
  await handleEpaperPagesPost(
    new Request(`https://anmolsandesh.org/api/epaper/${editionId}/pages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({
        title: "प्रथम पृष्ठ",
        sectionLabel: "मुख्य",
        imageUrl: "/images/epaper/2026-12-03/page-1.svg",
      }),
    }),
    editionId,
    deps(epToken),
  );
  const addP2 = await handleEpaperPagesPost(
    new Request(`https://anmolsandesh.org/api/epaper/${editionId}/pages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({
        title: "दूसरा पृष्ठ",
        sectionLabel: "देश",
        imageUrl: "/images/epaper/2026-12-03/page-2.svg",
      }),
    }),
    editionId,
    deps(epToken),
  );
  const pList = ((await addP2.json()) as { data: { pages: Array<{ id: string }> } }).data
    .pages;
  assert.equal(pList.length, 2);

  const reorderRes = await handleEpaperPagesReorder(
    new Request(`https://anmolsandesh.org/api/epaper/${editionId}/pages/reorder`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({ orderedPageIds: [pList[1].id, pList[0].id] }),
    }),
    editionId,
    deps(epToken),
  );
  assert.equal(reorderRes.status, 200);

  const pdfRes = await handleEpaperPdfAttach(
    new Request(`https://anmolsandesh.org/api/epaper/${editionId}/pdf`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({
        pdfUrl: "/epaper/anmol-sandesh-demo-2026-12-03.pdf",
        allowDownload: true,
      }),
    }),
    editionId,
    deps(epToken),
  );
  assert.equal(pdfRes.status, 200);

  const delPageRes = await handleEpaperPageDelete(
    new Request(`https://anmolsandesh.org/api/epaper/${editionId}/pages/${pList[0].id}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: "{}",
    }),
    editionId,
    pList[0].id,
    deps(epToken),
  );
  assert.equal(delPageRes.status, 200);

  const publishOk = await handleEpaperPublish(
    new Request(`https://anmolsandesh.org/api/epaper/${editionId}/publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({ status: "published" }),
    }),
    editionId,
    deps(epToken),
  );
  assert.equal(publishOk.status, 200);
});

test("Breaking news scheduling hides expired/inactive items publicly and settings/activity respect RBAC", async () => {
  const { saToken, edToken, deps } = await setupOtherCmsHarness();

  // Expired breaking news added by Editor must be omitted from public feed
  const expiredRes = await handleBreakingNewsPost(
    new Request("https://anmolsandesh.org/api/breaking-news", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({
        headline: "समाप्त हो चुकी पुरानी ब्रेकिंग खबर",
        href: "/news",
        categoryLabel: "देश",
        priority: "high",
        isActive: true,
        startsAt: "2020-01-01T00:00:00.000Z",
        endsAt: "2020-01-02T00:00:00.000Z",
      }),
    }),
    deps(edToken),
  );
  assert.equal(expiredRes.status, 201);
  const expiredId = ((await expiredRes.json()) as { data: { id: string } }).data.id;

  const publicBrk = await handleBreakingNewsGet(
    new Request("https://anmolsandesh.org/api/breaking-news"),
    deps(),
  );
  const publicItems = ((await publicBrk.json()) as { data: Array<{ id: string }> }).data;
  assert.equal(
    publicItems.some((item) => item.id === expiredId),
    false,
    "Expired breaking item must never appear in public breaking ticker",
  );

  // Public settings never expose internal phone/contactEmail
  const pubSetRes = await handleSettingsGet(
    new Request("https://anmolsandesh.org/api/settings"),
    deps(),
  );
  assert.equal(pubSetRes.status, 200);
  const pubSetData = ((await pubSetRes.json()) as { data: Record<string, unknown> }).data;
  assert.equal("contactPhone" in pubSetData, false);
  assert.equal("contactEmail" in pubSetData, false);

  // Editor cannot PATCH settings (403); super_admin can PATCH settings (200)
  const edPatchSet = await handleSettingsPatch(
    new Request("https://anmolsandesh.org/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({ tagline: "नया टैगलाइन" }),
    }),
    deps(edToken),
  );
  assert.equal(edPatchSet.status, 403);

  const saPatchSet = await handleSettingsPatch(
    new Request("https://anmolsandesh.org/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({ tagline: "सत्य, संवाद और जनसरोकार" }),
    }),
    deps(saToken),
  );
  assert.equal(saPatchSet.status, 200);

  const actRes = await handleActivityGet(
    new Request("https://anmolsandesh.org/api/activity"),
    deps(edToken),
  );
  assert.equal(actRes.status, 200);
});
