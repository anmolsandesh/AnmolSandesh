import test from "node:test";
import assert from "node:assert/strict";
import { ROLE_PERMISSIONS } from "../../src/lib/admin/permissions";
import { handleBreakingNewsPost } from "../../src/lib/api/handlers/breaking-news";
import { handleCategoriesPost } from "../../src/lib/api/handlers/categories";
import { handleEpaperPost } from "../../src/lib/api/handlers/epaper";
import { handleMediaPost } from "../../src/lib/api/handlers/media";
import {
  handleNewsItemPatch,
  handleNewsPost,
  handleNewsWorkflowAction,
} from "../../src/lib/api/handlers/news";
import {
  handleActivityGet,
  handleSettingsPatch,
} from "../../src/lib/api/handlers/settings-and-activity";
import {
  createInMemoryTestAuthRepository,
  type AuthUserRecord,
} from "../../src/lib/auth/repository";
import { hashPassword } from "../../src/lib/auth/password";
import { generateSessionToken, hashSessionToken } from "../../src/lib/auth/tokens";
import { createInMemoryCmsBackend } from "../../src/lib/repositories/test-cms-backend";
import { createInMemoryTestStorageProvider } from "../../src/lib/storage/provider";
import type { AdminRole } from "../../src/types/admin";

const ORIGIN = "https://staging.anmolsandesh.org";

const ALL_7_ROLES: AdminRole[] = [
  "super_admin",
  "administrator",
  "editor",
  "sub_editor",
  "reporter",
  "content_writer",
  "epaper_manager",
];

const VALID_PNG = new Uint8Array(
  Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082",
    "hex",
  ),
);

test("7-role server-side API authorization matrix enforces allowed and denied operations across all CMS endpoints", async () => {
  const pwdHash = await hashPassword("MatrixTestPass!2026");
  const users: AuthUserRecord[] = ALL_7_ROLES.map((role) => ({
    id: `usr-${role}`,
    name: `User ${role}`,
    email: `${role}@example.invalid`,
    passwordHash: pwdHash,
    designation: role,
    role,
    permissions: [...ROLE_PERMISSIONS[role]],
    isActive: true,
    failedLoginAttempts: 0,
    lockedUntil: null,
    lastLoginAt: null,
    deletedAt: null,
  }));

  const authRepo = createInMemoryTestAuthRepository(users);
  const backend = createInMemoryCmsBackend(true);
  const storage = createInMemoryTestStorageProvider();

  const tokensByRole = new Map<AdminRole, string>();
  for (const role of ALL_7_ROLES) {
    const raw = generateSessionToken();
    await authRepo.createSession({
      userId: `usr-${role}`,
      tokenHash: hashSessionToken(raw),
      ipAddress: "127.0.0.1",
      userAgent: "RBAC-Matrix-Test",
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    });
    tokensByRole.set(role, raw);
  }

  const makeDeps = (role: AdminRole) => ({
    getAuthRepo: () => authRepo,
    getProtectedBackend: () => backend,
    getPublicBackend: () => backend,
    getStorageProvider: () => storage,
    explicitSessionToken: tokensByRole.get(role)!,
  });

  // Seed one article owned by reporter so edit_any vs edit_own can be verified
  const reporterCreateRes = await handleNewsPost(
    new Request(`${ORIGIN}/api/news`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: ORIGIN },
      body: JSON.stringify({
        slug: "matrix-reporter-draft",
        title: "रिपोर्टर ड्राफ्ट लेख — सर्वर RBAC परीक्षण",
        summary: "यह सात भूमिकाओं के सर्वर-साइड प्रमाणीकरण परीक्षण हेतु तैयार सारांश है।",
        content: ["यह सात भूमिकाओं के सर्वर-साइड प्रमाणीकरण और संपादकीय कार्यप्रवाह परीक्षण का पहला अनुच्छेद है।"],
        categorySlug: "desh",
        imageUrl: "/images/news/lead-digital-india.svg",
        imageAlt: "RBAC Matrix Alt",
        author: "Reporter",
        tags: ["देश"],
      }),
    }),
    makeDeps("reporter"),
  );
  assert.equal(reporterCreateRes.status, 201);
  const reporterArticleId = ((await reporterCreateRes.json()) as { data: { id: string } }).data.id;

  // Separate article for publish permission checks so reporterArticleId stays in draft
  const pubTargetRes = await handleNewsPost(
    new Request(`${ORIGIN}/api/news`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: ORIGIN },
      body: JSON.stringify({
        slug: "matrix-publish-target",
        title: "प्रकाशन अनुमति परीक्षण लेख",
        summary: "यह प्रकाशन अनुमति परीक्षण हेतु एक अलग ड्राफ्ट लेख का सारांश है।",
        content: ["यह प्रकाशन अनुमति परीक्षण का पहला अनुच्छेद है।"],
        categorySlug: "desh",
        imageUrl: "/images/news/lead-digital-india.svg",
        imageAlt: "RBAC Publish Alt",
        author: "Reporter",
        tags: ["देश"],
      }),
    }),
    makeDeps("reporter"),
  );
  assert.equal(pubTargetRes.status, 201);
  const publishTargetId = ((await pubTargetRes.json()) as { data: { id: string } }).data.id;

  const expectedMatrix: Record<
    AdminRole,
    {
      newsCreate: boolean;
      editReporterDraft: boolean;
      newsPublish: boolean;
      categoriesManage: boolean;
      mediaUpload: boolean;
      epaperManage: boolean;
      breakingManage: boolean;
      settingsManage: boolean;
      activityView: boolean;
    }
  > = {
    super_admin: {
      newsCreate: true,
      editReporterDraft: true,
      newsPublish: true,
      categoriesManage: true,
      mediaUpload: true,
      epaperManage: true,
      breakingManage: true,
      settingsManage: true,
      activityView: true,
    },
    administrator: {
      newsCreate: true,
      editReporterDraft: true,
      newsPublish: true,
      categoriesManage: true,
      mediaUpload: true,
      epaperManage: true,
      breakingManage: true,
      settingsManage: true,
      activityView: true,
    },
    editor: {
      newsCreate: true,
      editReporterDraft: true,
      newsPublish: true,
      categoriesManage: true,
      mediaUpload: true,
      epaperManage: false,
      breakingManage: true,
      settingsManage: false,
      activityView: true,
    },
    sub_editor: {
      newsCreate: true,
      editReporterDraft: true,
      newsPublish: false,
      categoriesManage: false,
      mediaUpload: true,
      epaperManage: false,
      breakingManage: true,
      settingsManage: false,
      activityView: false,
    },
    reporter: {
      newsCreate: true,
      editReporterDraft: true,
      newsPublish: false,
      categoriesManage: false,
      mediaUpload: true,
      epaperManage: false,
      breakingManage: false,
      settingsManage: false,
      activityView: false,
    },
    content_writer: {
      newsCreate: true,
      editReporterDraft: false,
      newsPublish: false,
      categoriesManage: false,
      mediaUpload: false,
      epaperManage: false,
      breakingManage: false,
      settingsManage: false,
      activityView: false,
    },
    epaper_manager: {
      newsCreate: false,
      editReporterDraft: false,
      newsPublish: false,
      categoriesManage: false,
      mediaUpload: true,
      epaperManage: true,
      breakingManage: false,
      settingsManage: false,
      activityView: false,
    },
    end_user: {
      newsCreate: false,
      editReporterDraft: false,
      newsPublish: false,
      categoriesManage: false,
      mediaUpload: false,
      epaperManage: false,
      breakingManage: false,
      settingsManage: false,
      activityView: false,
    },
  };

  for (const role of ALL_7_ROLES) {
    const exp = expectedMatrix[role];
    const deps = makeDeps(role);
    const roleSlug = role.replace(/_/g, "-");

    // 1. News Create
    const nCreate = await handleNewsPost(
      new Request(`${ORIGIN}/api/news`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({
          slug: `matrix-${roleSlug}-story`,
          title: `शीर्षक ${role} — RBAC परीक्षण समाचार`,
          summary: `यह ${role} भूमिका के लिए सर्वर-साइड प्राधिकरण परीक्षण सारांश है।`,
          content: [`यह ${role} भूमिका के लिए सर्वर-साइड प्राधिकरण परीक्षण का विस्तृत अनुच्छेद है।`],
          categorySlug: "desh",
          imageUrl: "/images/news/lead-digital-india.svg",
          imageAlt: "RBAC Matrix Alt",
          author: role,
        }),
      }),
      deps,
    );
    assert.equal(nCreate.status, exp.newsCreate ? 201 : 403, `${role} newsCreate`);

    // 2. Edit reporter's draft (edit_any vs edit_own)
    const nPatch = await handleNewsItemPatch(
      new Request(`${ORIGIN}/api/news/${reporterArticleId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({ subheadline: `Edited by ${role}` }),
      }),
      reporterArticleId,
      deps,
    );
    assert.equal(nPatch.status, exp.editReporterDraft ? 200 : 403, `${role} editReporterDraft`);

    // 3. Publish news
    const nPub = await handleNewsWorkflowAction(
      new Request(`${ORIGIN}/api/news/${publishTargetId}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: "{}",
      }),
      publishTargetId,
      "publish",
      deps,
    );
    assert.equal(nPub.status, exp.newsPublish ? 200 : 403, `${role} newsPublish`);

    // 4. Categories manage
    const cCreate = await handleCategoriesPost(
      new Request(`${ORIGIN}/api/categories`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({
          slug: `cat-${roleSlug}`,
          name: `Category ${role}`,
          description: "Desc",
        }),
      }),
      deps,
    );
    assert.equal(cCreate.status, exp.categoriesManage ? 201 : 403, `${role} categoriesManage`);

    // 5. Media upload
    const fd = new FormData();
    fd.append("file", new Blob([VALID_PNG], { type: "image/png" }), `${role}.png`);
    fd.append("kind", "image");
    const mUp = await handleMediaPost(
      new Request(`${ORIGIN}/api/media`, {
        method: "POST",
        headers: { Origin: ORIGIN },
        body: fd,
      }),
      deps,
    );
    assert.equal(mUp.status, exp.mediaUpload ? 201 : 403, `${role} mediaUpload`);

    // 6. E-Paper manage
    const epRes = await handleEpaperPost(
      new Request(`${ORIGIN}/api/epaper`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({
          publicationDate: `2098-01-0${ALL_7_ROLES.indexOf(role) + 1}`,
          editionName: `Edition ${role}`,
          cityEdition: "भोपाल",
          coverUrl: "/images/epaper/2026-12-03/page-1.svg",
          pages: [],
        }),
      }),
      deps,
    );
    assert.equal(epRes.status, exp.epaperManage ? 201 : 403, `${role} epaperManage`);

    // 7. Breaking news manage
    const brRes = await handleBreakingNewsPost(
      new Request(`${ORIGIN}/api/breaking-news`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({ headline: `Breaking ${role}`, href: "/news" }),
      }),
      deps,
    );
    assert.equal(brRes.status, exp.breakingManage ? 201 : 403, `${role} breakingManage`);

    // 8. Settings manage
    const setRes = await handleSettingsPatch(
      new Request(`${ORIGIN}/api/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({ tagline: `Tagline ${role}` }),
      }),
      deps,
    );
    assert.equal(setRes.status, exp.settingsManage ? 200 : 403, `${role} settingsManage`);

    // 9. Activity logs view
    const actRes = await handleActivityGet(
      new Request(`${ORIGIN}/api/activity?limit=10`),
      deps,
    );
    assert.equal(actRes.status, exp.activityView ? 200 : 403, `${role} activityView`);
  }
});
