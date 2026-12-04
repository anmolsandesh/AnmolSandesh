import test from "node:test";
import assert from "node:assert/strict";
import {
  ALL_ADMIN_ROLES,
  ASSIGNABLE_ROLE_ORDER,
  REPORTER_BEAT_CATEGORIES,
  ROLE_PERMISSIONS,
} from "../../src/lib/admin/permissions";
import {
  assertArticleEditAccess,
  assertCanManageUserAccount,
  assertWorkflowTransitionAccess,
  AuthorizationError,
  canAccessAdminPath,
  requirePermission,
} from "../../src/lib/auth/rbac";
import {
  evaluateAdminRouteGate,
  resolvePostLoginDestination,
} from "../../src/lib/auth/route-guard";
import { generateSessionToken } from "../../src/lib/auth/tokens";
import type { AuthenticatedUserDTO } from "../../src/lib/auth/types";
import type { AdminRole } from "../../src/types/admin";

function makeActor(role: AdminRole, id = `usr-${role}`): AuthenticatedUserDTO {
  return {
    id,
    name: `Actor ${role}`,
    email: `${role}@example.invalid`,
    designation: null,
    role,
    roleLabel: role,
    roleHindiLabel: role,
    permissions: [...ROLE_PERMISSIONS[role]],
    lastLoginAt: null,
  };
}

test("all 7 roles enforce exact path-level and permission-level RBAC", () => {
  assert.equal(ALL_ADMIN_ROLES.length, 7);

  // super_admin and administrator access all CMS sections
  for (const role of ["super_admin", "administrator"] as const) {
    const actor = makeActor(role);
    assert.equal(canAccessAdminPath(actor, "/admin/dashboard"), true);
    assert.equal(canAccessAdminPath(actor, "/admin/news"), true);
    assert.equal(canAccessAdminPath(actor, "/admin/epaper"), true);
    assert.equal(canAccessAdminPath(actor, "/admin/users"), true);
    assert.equal(canAccessAdminPath(actor, "/admin/settings"), true);
  }
  assert.equal(canAccessAdminPath(makeActor("super_admin"), "/admin/api-manager"), true);
  assert.equal(canAccessAdminPath(makeActor("administrator"), "/admin/api-manager"), false);
  assert.equal(canAccessAdminPath(makeActor("super_admin"), "/admin/reporters"), true);
  assert.equal(canAccessAdminPath(makeActor("administrator"), "/admin/reporters"), true);
  assert.equal(canAccessAdminPath(makeActor("editor"), "/admin/reporters"), false);

  assert.equal(ASSIGNABLE_ROLE_ORDER[0], "administrator");
  assert.equal(ASSIGNABLE_ROLE_ORDER.includes("super_admin"), false);
  assert.ok(REPORTER_BEAT_CATEGORIES.some((b) => b.includes("जिला ब्यूरो")));
  assert.ok(REPORTER_BEAT_CATEGORIES.some((b) => b.includes("तहसील रिपोर्टर")));
  assert.ok(REPORTER_BEAT_CATEGORIES.some((b) => b.includes("ज़ोनल हेड")));
  assert.ok(REPORTER_BEAT_CATEGORIES.some((b) => b.includes("क्राइम रिपोर्टर")));

  // editor cannot manage users or settings, nor epaper per ROLE_PERMISSIONS
  const editor = makeActor("editor");
  assert.equal(canAccessAdminPath(editor, "/admin/news"), true);
  assert.equal(canAccessAdminPath(editor, "/admin/categories"), true);
  assert.equal(canAccessAdminPath(editor, "/admin/activity"), true);
  assert.equal(canAccessAdminPath(editor, "/admin/users"), false);
  assert.equal(canAccessAdminPath(editor, "/admin/settings"), false);
  assert.equal(canAccessAdminPath(editor, "/admin/epaper"), false);

  // sub_editor cannot access categories, users, activity, or settings
  const subEditor = makeActor("sub_editor");
  assert.equal(canAccessAdminPath(subEditor, "/admin/news"), true);
  assert.equal(canAccessAdminPath(subEditor, "/admin/breaking-news"), true);
  assert.equal(canAccessAdminPath(subEditor, "/admin/categories"), false);
  assert.equal(canAccessAdminPath(subEditor, "/admin/users"), false);

  // reporter is scoped strictly to /reporter & /profile (blocked from /admin/* UI); content_writer has limited news access
  const reporterWriter = makeActor("reporter");
  assert.equal(canAccessAdminPath(reporterWriter, "/admin/dashboard"), false);
  assert.equal(canAccessAdminPath(reporterWriter, "/admin/news"), false);
  assert.equal(canAccessAdminPath(reporterWriter, "/admin/users"), false);
  assert.equal(canAccessAdminPath(reporterWriter, "/admin/settings"), false);
  assert.equal(canAccessAdminPath(reporterWriter, "/admin/breaking-news"), false);
  assert.equal(canAccessAdminPath(reporterWriter, "/admin/epaper"), false);
  assert.equal(canAccessAdminPath(reporterWriter, "/admin/ai-newsroom"), false);

  const endUser = makeActor("end_user");
  assert.equal(canAccessAdminPath(endUser, "/admin/dashboard"), false);
  assert.equal(canAccessAdminPath(endUser, "/admin/news"), false);
  assert.equal(canAccessAdminPath(endUser, "/admin/users"), false);

  const contentWriter = makeActor("content_writer");
  assert.equal(canAccessAdminPath(contentWriter, "/admin/news"), true);
  assert.equal(canAccessAdminPath(contentWriter, "/admin/news/create"), true);
  assert.equal(canAccessAdminPath(contentWriter, "/admin/media"), true);
  assert.equal(canAccessAdminPath(contentWriter, "/admin/breaking-news"), false);
  assert.equal(canAccessAdminPath(contentWriter, "/admin/epaper"), false);

  // Admin Reporter Desk & AI Newsroom route enforcement
  assert.equal(canAccessAdminPath(editor, "/admin/reporter-desk"), true);
  assert.equal(canAccessAdminPath(subEditor, "/admin/reporter-desk"), true);
  assert.equal(canAccessAdminPath(contentWriter, "/admin/reporter-desk"), false);

  // Post-login destinations match DB role hierarchy
  assert.equal(resolvePostLoginDestination(makeActor("super_admin"), "/"), "/admin/dashboard");
  assert.equal(resolvePostLoginDestination(makeActor("administrator"), "/"), "/admin/dashboard");
  assert.equal(resolvePostLoginDestination(reporterWriter, "/"), "/reporter");
  assert.equal(resolvePostLoginDestination(endUser, "/"), "/profile");
  assert.equal(resolvePostLoginDestination(endUser, "/admin/dashboard"), "/profile");
  assert.equal(resolvePostLoginDestination(reporterWriter, "/admin/users"), "/reporter");

  // epaper_manager accesses dashboard, epaper, and media only
  const epaperMgr = makeActor("epaper_manager");
  assert.equal(canAccessAdminPath(epaperMgr, "/admin/dashboard"), true);
  assert.equal(canAccessAdminPath(epaperMgr, "/admin/epaper"), true);
  assert.equal(canAccessAdminPath(epaperMgr, "/admin/media"), true);
  assert.equal(canAccessAdminPath(epaperMgr, "/admin/news"), false);
  assert.equal(canAccessAdminPath(epaperMgr, "/admin/users"), false);

  assert.throws(
    () => requirePermission(epaperMgr, "news:publish"),
    (err: unknown) => err instanceof AuthorizationError && err.httpStatus === 403,
  );
});

test("ownership, workflow transition, and privilege escalation guards work on server", () => {
  const reporter = makeActor("reporter", "rep-1");
  const editor = makeActor("editor", "ed-1");
  const admin = makeActor("administrator", "adm-1");
  const superAdmin = makeActor("super_admin", "sa-1");

  // Reporter edits own draft, blocked on another reporter's draft and own published piece
  assert.doesNotThrow(() =>
    assertArticleEditAccess(reporter, { createdBy: "rep-1", status: "draft" }),
  );
  assert.throws(
    () => assertArticleEditAccess(reporter, { createdBy: "rep-2", status: "draft" }),
    AuthorizationError,
  );
  assert.throws(
    () => assertArticleEditAccess(reporter, { createdBy: "rep-1", status: "published" }),
    AuthorizationError,
  );

  // Editor edits any
  assert.doesNotThrow(() =>
    assertArticleEditAccess(editor, { createdBy: "rep-2", status: "submitted" }),
  );

  // Workflow: reporter cannot publish; rejection requires reason
  assert.throws(
    () => assertWorkflowTransitionAccess(reporter, "draft", "published"),
    AuthorizationError,
  );
  assert.throws(
    () => assertWorkflowTransitionAccess(editor, "in_review", "rejected", ""),
    AuthorizationError,
  );
  assert.doesNotThrow(() =>
    assertWorkflowTransitionAccess(editor, "in_review", "rejected", "तथ्यात्मक स्रोत अपूर्ण है"),
  );

  // Privilege escalation: administrator cannot alter super_admin, sibling admin, or external reporter
  assert.throws(
    () => assertCanManageUserAccount(admin, "sa-1", "super_admin", "editor", true),
    AuthorizationError,
  );
  assert.throws(
    () => assertCanManageUserAccount(admin, "adm-1", "administrator", "administrator", false),
    AuthorizationError,
  );
  assert.throws(
    () =>
      assertCanManageUserAccount(admin, "rep-ext", "reporter", "reporter", true, {
        targetCurrentAssignedAdminId: "other-admin-id",
        targetNextAssignedAdminId: "other-admin-id",
      }),
    AuthorizationError,
  );
  assert.doesNotThrow(() =>
    assertCanManageUserAccount(admin, "rep-sub", "reporter", "end_user", true, {
      targetCurrentAssignedAdminId: "adm-1",
      targetNextAssignedAdminId: "adm-1",
    }),
  );
  assert.doesNotThrow(() =>
    assertCanManageUserAccount(superAdmin, "adm-1", "administrator", "editor", true),
  );
});

test("route gate blocks unauthenticated admin routes while keeping public routes and login open", () => {
  const publicPaths = [
    "/",
    "/news",
    "/news/national-highway-rail-corridor-boost",
    "/category/desh",
    "/epaper",
    "/epaper/2026-12-03",
    "/videos",
    "/photos",
    "/search",
    "/info/about",
    "/sitemap.xml",
    "/robots.txt",
    "/manifest.webmanifest",
  ];

  for (const path of publicPaths) {
    const decision = evaluateAdminRouteGate(path, "", undefined);
    assert.equal(decision.action, "allow");
    assert.equal(decision.isAdminRoute, false);
  }

  // Login route open without session cookie
  const loginDecision = evaluateAdminRouteGate("/admin/login", "", undefined);
  assert.equal(loginDecision.action, "allow");

  // Unauthenticated protected admin routes redirect to /admin/login
  const dashDecision = evaluateAdminRouteGate("/admin/dashboard", "", undefined);
  assert.equal(dashDecision.action, "redirect_login");

  const newsDecision = evaluateAdminRouteGate("/admin/news/create", "", "invalid");
  assert.equal(newsDecision.action, "redirect_login");
  if (newsDecision.action === "redirect_login") {
    assert.match(newsDecision.redirectTo, /^\/admin\/login\?next=/);
  }

  // Plausible cookie token passes edge proxy pre-check (real DB verify still runs in Server Gate)
  const validToken = generateSessionToken();
  const allowedEdge = evaluateAdminRouteGate("/admin/dashboard", "", validToken);
  assert.equal(allowedEdge.action, "allow");

  // Unauthenticated /reporter and /profile are also protected
  const repUnauth = evaluateAdminRouteGate("/reporter", "", undefined);
  assert.equal(repUnauth.action, "redirect_login");
  const profileUnauth = evaluateAdminRouteGate("/profile", "", undefined);
  assert.equal(profileUnauth.action, "redirect_login");
});
