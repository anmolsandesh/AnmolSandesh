import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { handleMediaPost } from "../../src/lib/api/handlers/media";
import { ROLE_PERMISSIONS } from "../../src/lib/admin/permissions";
import { createInMemoryTestAuthRepository } from "../../src/lib/auth/repository";
import { generateSessionToken, hashSessionToken } from "../../src/lib/auth/tokens";
import { createInMemoryCmsBackend } from "../../src/lib/repositories/test-cms-backend";
import { createLocalDiskStorageProvider } from "../../src/lib/storage/provider";
import { handleMediaAssetServe } from "../../src/lib/storage/serve";
import { UPLOAD_MAX_BYTES, validateUploadedBinary } from "../../src/lib/storage/validation";

test("Real local disk storage provider uploads, retrieves via /uploads handler, validates signatures/sizes, blocks traversal/SVG, and deletes cleanly", async (t) => {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "anmol-media-test-"));
  t.after(async () => {
    await fs.rm(tempRoot, { recursive: true, force: true });
  });

  const diskStorage = createLocalDiskStorageProvider(tempRoot);
  assert.equal(diskStorage.isConfigured(), true);

  const authRepo = createInMemoryTestAuthRepository([
    {
      id: "ed-storage-test",
      name: "Storage Tester",
      email: "storage@example.invalid",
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
  ]);
  const token = generateSessionToken();
  await authRepo.createSession({
    userId: "ed-storage-test",
    tokenHash: hashSessionToken(token),
    ipAddress: "127.0.0.1",
    userAgent: "storage-test",
    expiresAt: new Date(Date.now() + 3600_000),
  });
  const backend = createInMemoryCmsBackend(false);

  // 1. Valid real PNG binary upload written to local disk via handleMediaPost + LocalDiskStorageProvider
  const validPng = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x04, 0x00, // 1024px wide
    0x00, 0x00, 0x02, 0x40, // 576px high
    0x08, 0x02, 0x00, 0x00, 0x00,
  ]);
  const fd = new FormData();
  fd.append("file", new File([validPng], "bhopal-news.png", { type: "image/png" }));
  fd.append("altText", "भोपाल मुख्य चित्र");

  const uploadRes = await handleMediaPost(
    new Request("https://anmolsandesh.org/api/media", {
      method: "POST",
      headers: { Origin: "https://anmolsandesh.org" },
      body: fd,
    }),
    {
      getAuthRepo: () => authRepo,
      getProtectedBackend: () => backend,
      getStorageProvider: () => diskStorage,
      explicitSessionToken: token,
    },
  );
  assert.equal(uploadRes.status, 201);

  const uploaded = (await uploadRes.json()) as {
    data: {
      id: string;
      url: string;
      storageKey: string;
      width: number;
      height: number;
      persistedToDisk: boolean;
    };
  };
  assert.equal(uploaded.data.persistedToDisk, true);
  assert.equal(uploaded.data.width, 1024);
  assert.equal(uploaded.data.height, 576);
  assert.match(uploaded.data.url, /^\/uploads\/news\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.png$/);

  // 2. Retrieve actual bytes from disk through handleMediaAssetServe
  const keySegments = uploaded.data.storageKey.split("/");
  const serveRes = await handleMediaAssetServe(keySegments, tempRoot);
  assert.equal(serveRes.status, 200);
  assert.equal(serveRes.headers.get("content-type"), "image/png");
  assert.equal(serveRes.headers.get("x-content-type-options"), "nosniff");
  const servedBytes = new Uint8Array(await serveRes.arrayBuffer());
  assert.deepEqual(servedBytes, validPng);

  // 3. Reject SVG uploads and reject serving stray SVG files on disk
  const straySvgPath = path.join(tempRoot, "evil.svg");
  await fs.writeFile(straySvgPath, "<svg><script>alert(1)</script></svg>");
  const svgServe = await handleMediaAssetServe(["evil.svg"], tempRoot);
  assert.equal(svgServe.status, 403);

  // 4. Block path traversal attempts
  const travServe = await handleMediaAssetServe(["..", "package.json"], tempRoot);
  assert.equal(travServe.status, 404);

  // 5. Reject oversized file (> 10 MB image cap)
  const oversized = new Uint8Array(UPLOAD_MAX_BYTES.image + 1);
  oversized[0] = 0xff;
  oversized[1] = 0xd8;
  oversized[2] = 0xff;
  const tooBigCheck = validateUploadedBinary(oversized, "huge.jpg", "image/jpeg", "image");
  assert.equal(tooBigCheck.ok, false);
  if (!tooBigCheck.ok) {
    assert.equal(tooBigCheck.httpStatus, 413);
  }

  // 6. Real PDF write and retrieval
  const pdfBytes = new TextEncoder().encode("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF");
  const pdfReceipt = await diskStorage.putObject("epaper/2026-12-03/edition.pdf", pdfBytes);
  const pdfServe = await handleMediaAssetServe(pdfReceipt.storageKey.split("/"), tempRoot);
  assert.equal(pdfServe.status, 200);
  assert.equal(pdfServe.headers.get("content-type"), "application/pdf");

  // 7. Real disk deletion removes file cleanly and returns 404 afterwards
  await diskStorage.deleteObject(uploaded.data.storageKey);
  const afterDeleteServe = await handleMediaAssetServe(keySegments, tempRoot);
  assert.equal(afterDeleteServe.status, 404);
});
