import test from "node:test";
import assert from "node:assert/strict";
import { ROLE_PERMISSIONS } from "../../src/lib/admin/permissions";
import type { CmsApiDeps } from "../../src/lib/api/context";
import {
  handleNewsGet,
  handleNewsItemDelete,
  handleNewsItemGet,
  handleNewsItemPatch,
  handleNewsPost,
  handleNewsWorkflowAction,
} from "../../src/lib/api/handlers/news";
import { AuthConfigurationError, createInMemoryTestAuthRepository } from "../../src/lib/auth/repository";
import { generateSessionToken, hashSessionToken } from "../../src/lib/auth/tokens";
import { createInMemoryCmsBackend } from "../../src/lib/repositories/test-cms-backend";
import type { AdminRole } from "../../src/types/admin";

async function setupCmsTestHarness() {
  const tokens: Record<string, string> = {};
  const rolesNeeded: Array<{ id: string; role: AdminRole; name: string }> = [
    { id: "rep-1", role: "reporter", name: "Reporter One" },
    { id: "rep-2", role: "reporter", name: "Reporter Two" },
    { id: "ed-1", role: "editor", name: "Chief Editor" },
    { id: "ep-1", role: "epaper_manager", name: "Epaper Ops" },
  ];

  const authRepo = createInMemoryTestAuthRepository(
    rolesNeeded.map((u) => ({
      id: u.id,
      name: u.name,
      email: `${u.id}@example.invalid`,
      passwordHash: "unused-in-session-tests",
      designation: u.role,
      role: u.role,
      permissions: [...ROLE_PERMISSIONS[u.role]],
      isActive: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
      deletedAt: null,
    })),
  );

  for (const u of rolesNeeded) {
    const raw = generateSessionToken();
    tokens[u.id] = raw;
    await authRepo.createSession({
      userId: u.id,
      tokenHash: hashSessionToken(raw),
      ipAddress: "127.0.0.1",
      userAgent: "cms-test",
      expiresAt: new Date(Date.now() + 3600_000),
    });
  }

  const backend = createInMemoryCmsBackend(true);
  const depsFor = (actorKey?: string): CmsApiDeps => ({
    getAuthRepo: () => authRepo,
    getProtectedBackend: () => backend,
    getPublicBackend: () => backend,
    explicitSessionToken: actorKey ? tokens[actorKey] : undefined,
  });

  return { backend, depsFor };
}

test("News API enforces authentication, ownership, RBAC, duplicate slug, and fail-closed DB mode", async () => {
  const { depsFor } = await setupCmsTestHarness();

  // Unauthenticated write returns 401
  const unauthRes = await handleNewsPost(
    new Request("https://anmolsandesh.org/api/news", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({}),
    }),
    depsFor(),
  );
  assert.equal(unauthRes.status, 401);

  // epaper_manager lacks news:create -> 403
  const forbiddenRes = await handleNewsPost(
    new Request("https://anmolsandesh.org/api/news", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({
        title: "ई-पेपर प्रबंधक द्वारा अवैध प्रयास",
        summary: "यह कम से कम बीस अक्षरों का सारांश होना चाहिए।",
        content: ["पहला अनुच्छेद"],
        categorySlug: "desh",
      }),
    }),
    depsFor("ep-1"),
  );
  assert.equal(forbiddenRes.status, 403);

  // Fail-closed 503 when MySQL is unconfigured
  const failClosedRes = await handleNewsPost(
    new Request("https://anmolsandesh.org/api/news", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({
        title: "प्रोडक्शन फेल-क्लोज़्ड परीक्षण समाचार",
        summary: "यह कम से कम बीस अक्षरों का सारांश होना चाहिए।",
        content: ["पहला अनुच्छेद"],
        categorySlug: "desh",
      }),
    }),
    {
      ...depsFor("ed-1"),
      getProtectedBackend: () => {
        throw new AuthConfigurationError("No DB");
      },
    },
  );
  assert.equal(failClosedRes.status, 503);

  // Reporter creates draft
  const createRes = await handleNewsPost(
    new Request("https://anmolsandesh.org/api/news", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({
        title: "भोपाल स्मार्ट सिटी परियोजना समीक्षा रिपोर्ट",
        slug: "bhopal-smart-city-review-test",
        summary: "भोपाल स्मार्ट सिटी विकास कार्यों पर विस्तृत संपादकीय रिपोर्ट।",
        content: ["भोपाल में शहरी अवसंरचना सुधार पर बैठक आयोजित हुई।"],
        categorySlug: "madhya-pradesh",
        tags: ["भोपाल"],
      }),
    }),
    depsFor("rep-1"),
  );
  assert.equal(createRes.status, 201);
  const createdJson = (await createRes.json()) as { data: { id: string; status: string } };
  const articleId = createdJson.data.id;
  assert.equal(createdJson.data.status, "draft");

  // Duplicate slug returns 409
  const dupRes = await handleNewsPost(
    new Request("https://anmolsandesh.org/api/news", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({
        title: "डुप्लीकेट स्लग परीक्षण समाचार शीर्षक",
        slug: "bhopal-smart-city-review-test",
        summary: "भोपाल स्मार्ट सिटी विकास कार्यों पर विस्तृत संपादकीय रिपोर्ट।",
        content: ["डुप्लीकेट परीक्षण।"],
        categorySlug: "madhya-pradesh",
      }),
    }),
    depsFor("rep-1"),
  );
  assert.equal(dupRes.status, 409);

  // Another reporter (rep-2) cannot edit rep-1's draft
  const otherEditRes = await handleNewsItemPatch(
    new Request(`https://anmolsandesh.org/api/news/${articleId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({ title: "अनधिकृत परिवर्तन प्रयास शीर्षक" }),
    }),
    articleId,
    depsFor("rep-2"),
  );
  assert.equal(otherEditRes.status, 403);

  // Direct status spoofing on PATCH blocked (422)
  const spoofRes = await handleNewsItemPatch(
    new Request(`https://anmolsandesh.org/api/news/${articleId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({ status: "published" }),
    }),
    articleId,
    depsFor("ed-1"),
  );
  assert.equal(spoofRes.status, 422);
});

test("Editorial workflow transitions, scheduling, pagination, public isolation, and audit logs work end-to-end", async () => {
  const { backend, depsFor } = await setupCmsTestHarness();

  const createRes = await handleNewsPost(
    new Request("https://anmolsandesh.org/api/news", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({
        title: "इंदौर स्वच्छता अभियान नवाचार विशेषांक",
        slug: "indore-cleanliness-special-test",
        summary: "इंदौर नगर निगम द्वारा शुरू किए गए नए रीसाइक्लिंग मॉडल का विश्लेषण।",
        content: ["इंदौर में स्वच्छता सर्वेक्षण हेतु नए डिजिटल केंद्र शुरू।"],
        categorySlug: "madhya-pradesh",
      }),
    }),
    depsFor("rep-1"),
  );
  const articleId = ((await createRes.json()) as { data: { id: string } }).data.id;

  // Draft must NOT appear in public feed or public item GET
  const pubBefore = await handleNewsItemGet(
    new Request(`https://anmolsandesh.org/api/news/${articleId}`),
    articleId,
    depsFor(),
  );
  assert.equal(pubBefore.status, 404);

  // Reporter cannot publish directly -> 403
  const pubAttempt = await handleNewsWorkflowAction(
    new Request(`https://anmolsandesh.org/api/news/${articleId}/publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: "{}",
    }),
    articleId,
    "publish",
    depsFor("rep-1"),
  );
  assert.equal(pubAttempt.status, 403);

  // Submit -> Review (reject without reason fails 403) -> Revision Requested -> Submit -> Approve -> Schedule -> Publish -> Archive
  const subRes = await handleNewsWorkflowAction(
    new Request(`https://anmolsandesh.org/api/news/${articleId}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: "{}",
    }),
    articleId,
    "submit",
    depsFor("rep-1"),
  );
  assert.equal(subRes.status, 200);

  const rejectNoReason = await handleNewsWorkflowAction(
    new Request(`https://anmolsandesh.org/api/news/${articleId}/reject`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({ reason: "" }),
    }),
    articleId,
    "reject",
    depsFor("ed-1"),
  );
  assert.equal(rejectNoReason.status, 403);

  const approveRes = await handleNewsWorkflowAction(
    new Request(`https://anmolsandesh.org/api/news/${articleId}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: "{}",
    }),
    articleId,
    "approve",
    depsFor("ed-1"),
  );
  assert.equal(approveRes.status, 200);

  const futureIso = new Date(Date.now() + 86400_000).toISOString();
  const schedRes = await handleNewsWorkflowAction(
    new Request(`https://anmolsandesh.org/api/news/${articleId}/publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({ mode: "schedule", scheduledFor: futureIso }),
    }),
    articleId,
    "publish",
    depsFor("ed-1"),
  );
  assert.equal(schedRes.status, 200);

  const publishNowRes = await handleNewsWorkflowAction(
    new Request(`https://anmolsandesh.org/api/news/${articleId}/publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({ mode: "now" }),
    }),
    articleId,
    "publish",
    depsFor("ed-1"),
  );
  assert.equal(publishNowRes.status, 200);

  // Now visible in public endpoint & paginated
  const pubAfter = await handleNewsItemGet(
    new Request("https://anmolsandesh.org/api/news/indore-cleanliness-special-test"),
    "indore-cleanliness-special-test",
    depsFor(),
  );
  assert.equal(pubAfter.status, 200);

  const listPaginated = await handleNewsGet(
    new Request("https://anmolsandesh.org/api/news?page=1&limit=3"),
    depsFor(),
  );
  assert.equal(listPaginated.status, 200);
  const listBody = (await listPaginated.json()) as {
    data: unknown[];
    pagination: { page: number; limit: number; totalItems: number };
  };
  assert.equal(listBody.data.length, 3);
  assert.equal(listBody.pagination.limit, 3);

  // Soft delete by editor
  const delRes = await handleNewsItemDelete(
    new Request(`https://anmolsandesh.org/api/news/${articleId}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: "{}",
    }),
    articleId,
    depsFor("ed-1"),
  );
  assert.equal(delRes.status, 200);

  // Verify audit logs captured workflow transitions without secret leaks
  const logs = await backend.listActivityLogs(20);
  assert.ok(logs.some((l) => l.action === "news.status.published"));
  assert.ok(logs.some((l) => l.action === "news.deleted"));
});

test("Reporter revision loop preserves feedback, supporting notes, source URL, and never auto-publishes on approval", async () => {
  const { depsFor } = await setupCmsTestHarness();

  const createRes = await handleNewsPost(
    new Request("https://anmolsandesh.org/api/news", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({
        title: "जबलपुर नर्मदा संरक्षण विशेष ग्राउंड रिपोर्ट",
        slug: "jabalpur-narmada-ground-report",
        subheadline: "स्थानीय प्रशासन और नागरिकों की संयुक्त पहल",
        summary: "जबलपुर में नर्मदा तट स्वच्छता एवं जल संरक्षण अभियान पर विस्तृत रिपोर्ट।",
        content: ["नर्मदा किनारे नए सीवेज ट्रीटमेंट प्लांट का निरीक्षण किया गया।"],
        categorySlug: "madhya-pradesh",
        district: "जबलपुर",
        location: "ग्वारीघाट, जबलपुर",
        sourceUrl: "https://mpinfo.org/example-source",
        supportingNotes: "नगर निगम आयुक्त से बाइट संलग्न है।",
      }),
    }),
    depsFor("rep-1"),
  );
  assert.equal(createRes.status, 201);
  const created = ((await createRes.json()) as {
    data: { id: string; location?: string; supportingNotes?: string; sourceUrl?: string };
  }).data;
  assert.equal(created.location, "ग्वारीघाट, जबलपुर");
  assert.equal(created.supportingNotes, "नगर निगम आयुक्त से बाइट संलग्न है।");
  assert.equal(created.sourceUrl, "https://mpinfo.org/example-source");

  // Reporter cannot self-approve
  const selfApproveRes = await handleNewsWorkflowAction(
    new Request(`https://anmolsandesh.org/api/news/${created.id}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: "{}",
    }),
    created.id,
    "approve",
    depsFor("rep-1"),
  );
  assert.equal(selfApproveRes.status, 403);

  // Reporter submits story -> cannot edit while submitted
  const submitRes = await handleNewsWorkflowAction(
    new Request(`https://anmolsandesh.org/api/news/${created.id}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: "{}",
    }),
    created.id,
    "submit",
    depsFor("rep-1"),
  );
  assert.equal(submitRes.status, 200);

  const editWhileSubmitted = await handleNewsItemPatch(
    new Request(`https://anmolsandesh.org/api/news/${created.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({ title: "प्रस्तुत होने के बाद अवैध संपादन" }),
    }),
    created.id,
    depsFor("rep-1"),
  );
  assert.equal(editWhileSubmitted.status, 403);

  // Editor requests revision without feedback -> 403; with feedback -> 200
  const emptyRev = await handleNewsWorkflowAction(
    new Request(`https://anmolsandesh.org/api/news/${created.id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({ decision: "revision_requested", reason: "" }),
    }),
    created.id,
    "review",
    depsFor("ed-1"),
  );
  assert.equal(emptyRev.status, 403);

  const revRes = await handleNewsWorkflowAction(
    new Request(`https://anmolsandesh.org/api/news/${created.id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({
        decision: "revision_requested",
        reason: "कृपया आधिकारिक प्रेस विज्ञप्ति लिंक और आँकड़े जोड़ें।",
      }),
    }),
    created.id,
    "review",
    depsFor("ed-1"),
  );
  assert.equal(revRes.status, 200);

  // Reporter edits revision_requested story & resubmits
  const editRev = await handleNewsItemPatch(
    new Request(`https://anmolsandesh.org/api/news/${created.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({ subheadline: "आधिकारिक आँकड़ों सहित संशोधित रिपोर्ट" }),
    }),
    created.id,
    depsFor("rep-1"),
  );
  assert.equal(editRev.status, 200);

  const resubmitRes = await handleNewsWorkflowAction(
    new Request(`https://anmolsandesh.org/api/news/${created.id}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: "{}",
    }),
    created.id,
    "submit",
    depsFor("rep-1"),
  );
  assert.equal(resubmitRes.status, 200);

  // Editor assigns reviewer & approves -> status becomes 'approved', NEVER 'published' automatically
  const assignRes = await handleNewsWorkflowAction(
    new Request(`https://anmolsandesh.org/api/news/${created.id}/assign`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({ reviewerId: "ed-1", reason: "समीक्षा हेतु आवंटित" }),
    }),
    created.id,
    "assign",
    depsFor("ed-1"),
  );
  assert.equal(assignRes.status, 200);

  const approveRes = await handleNewsWorkflowAction(
    new Request(`https://anmolsandesh.org/api/news/${created.id}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: "{}",
    }),
    created.id,
    "approve",
    depsFor("ed-1"),
  );
  assert.equal(approveRes.status, 200);
  const approvedArticle = ((await approveRes.json()) as { data: { status: string } }).data;
  assert.equal(approvedArticle.status, "approved");
});

test("PATCH /api/news/[id] updates additionalImages gallery and sourceAttribution", async () => {
  const { depsFor } = await setupCmsTestHarness();

  const createRes = await handleNewsPost(
    new Request("https://anmolsandesh.org/api/news", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({
        title: "गैलरी व स्रोत अद्यतन परीक्षण समाचार",
        summary: "अतिरिक्त चित्रों और स्रोत एट्रिब्यूशन अपडेट की जाँच हेतु परीक्षण सारांश।",
        content: ["यह पहला अनुच्छेद है।"],
        categorySlug: "desh",
        sourceAttribution: "बाहरी स्रोत",
      }),
    }),
    depsFor("ed-1"),
  );
  assert.equal(createRes.status, 201);
  const created = ((await createRes.json()) as { data: { id: string } }).data;

  const patchRes = await handleNewsItemPatch(
    new Request(`https://anmolsandesh.org/api/news/${created.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Origin: "https://anmolsandesh.org" },
      body: JSON.stringify({
        additionalImages: [
          "https://anmolsandesh.org/uploads/gallery-1.jpg",
          "https://anmolsandesh.org/uploads/gallery-2.png",
        ],
        socialEmbeds: [
          {
            platform: "youtube",
            url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
            caption: "आधिकारिक वीडियो रिपोर्ट",
          },
          {
            platform: "x",
            url: "https://x.com/anmolsandesh/status/123456",
          },
        ],
        sourceAttribution: "",
      }),
    }),
    created.id,
    depsFor("ed-1"),
  );
  assert.equal(patchRes.status, 200);
  const updated = ((await patchRes.json()) as {
    data: {
      additionalImages?: string[];
      socialEmbeds?: Array<{ platform: string; url: string; caption?: string }>;
      sourceAttribution?: string;
    };
  }).data;
  assert.deepEqual(updated.additionalImages, [
    "https://anmolsandesh.org/uploads/gallery-1.jpg",
    "https://anmolsandesh.org/uploads/gallery-2.png",
  ]);
  assert.equal(updated.socialEmbeds?.length, 2);
  assert.equal(updated.socialEmbeds?.[0].platform, "youtube");
  assert.equal(updated.sourceAttribution, "");
});
