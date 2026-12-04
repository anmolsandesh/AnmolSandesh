import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { ROLE_PERMISSIONS } from "../../src/lib/admin/permissions";
import {
  handleUserItemPatch,
  handleUsersGet,
  handleUsersPost,
  type UsersApiDeps,
} from "../../src/lib/api/handlers/users";
import { handleSessionGet } from "../../src/lib/auth/handlers";
import {
  createInMemoryTestAuthRepository,
  type AuthUserRecord,
} from "../../src/lib/auth/repository";
import { generateSessionToken, hashSessionToken } from "../../src/lib/auth/tokens";
import { createInMemoryUserManagementRepository } from "../../src/lib/auth/users-repository";
import type { AuditEntryInput } from "../../src/lib/repositories/cms-backend";

const ORIGIN = "https://anmolsandesh.org";

const MA_ID = "11111111-1111-4111-8111-111111111111";
const ADM_A_ID = "22222222-2222-4222-8222-222222222222";
const ADM_B_ID = "33333333-3333-4333-8333-333333333333";
const REP_SUB_ID = "44444444-4444-4444-8444-444444444444";

test("User Management API enforces Master Admin / Admin hierarchy, prevents duplicate emails, revokes sessions, and audits every mutation", async () => {
  const initialUsers: AuthUserRecord[] = [
    {
      id: MA_ID,
      name: "Master Admin",
      email: "digital.anmolsandesh@gmail.com",
      passwordHash: "!OAUTH_NO_PASSWORD!",
      designation: "Master Admin",
      role: "super_admin",
      permissions: [...ROLE_PERMISSIONS.super_admin],
      isActive: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
      deletedAt: null,
    },
    {
      id: ADM_A_ID,
      name: "Admin Alpha",
      email: "admin.alpha@gmail.com",
      passwordHash: "!OAUTH_NO_PASSWORD!",
      designation: "Admin",
      role: "administrator",
      permissions: [...ROLE_PERMISSIONS.administrator],
      isActive: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
      deletedAt: null,
    },
    {
      id: ADM_B_ID,
      name: "Admin Beta",
      email: "admin.beta@gmail.com",
      passwordHash: "!OAUTH_NO_PASSWORD!",
      designation: "Admin",
      role: "administrator",
      permissions: [...ROLE_PERMISSIONS.administrator],
      isActive: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
      deletedAt: null,
    },
    {
      id: REP_SUB_ID,
      name: "Pre-assigned Reporter",
      email: "sub.reporter@gmail.com",
      passwordHash: "!OAUTH_NO_PASSWORD!",
      assignedAdminId: ADM_A_ID,
      designation: "Reporter",
      role: "reporter",
      permissions: [...ROLE_PERMISSIONS.reporter],
      isActive: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
      deletedAt: null,
    },
  ];

  const authRepo = createInMemoryTestAuthRepository(initialUsers);
  const auditTrail: AuditEntryInput[] = [];
  const usersRepo = createInMemoryUserManagementRepository(initialUsers, {
    onRevokeSessions: async (userId, revokedAt) => {
      await authRepo.revokeAllUserSessions(userId, revokedAt);
    },
    onAudit: async (entry) => {
      auditTrail.push(entry);
    },
  });

  const makeToken = async (userId: string) => {
    const raw = generateSessionToken();
    await authRepo.createSession({
      userId,
      tokenHash: hashSessionToken(raw),
      ipAddress: "127.0.0.1",
      userAgent: "HierarchyTest",
      expiresAt: new Date(Date.now() + 3600_000),
    });
    return raw;
  };

  const maToken = await makeToken(MA_ID);
  const admAToken = await makeToken(ADM_A_ID);
  const admBToken = await makeToken(ADM_B_ID);

  const depsFor = (token: string): UsersApiDeps => ({
    getAuthRepo: () => authRepo,
    getUsersRepo: () => usersRepo,
    explicitSessionToken: token,
  });

  // 1. Master Admin creates a Reporter assigned under Admin Alpha
  const createRepRes = await handleUsersPost(
    new Request(`${ORIGIN}/api/users`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: ORIGIN },
      body: JSON.stringify({
        name: "Bhopal Reporter",
        email: "bhopal.reporter@gmail.com",
        role: "reporter",
        assignedAdminId: ADM_A_ID,
      }),
    }),
    depsFor(maToken),
  );
  assert.equal(createRepRes.status, 201);
  const createdRep = ((await createRepRes.json()) as { data: { id: string; assignedAdminId: string } }).data;
  assert.equal(createdRep.assignedAdminId, ADM_A_ID);

  const repToken = await makeToken(REP_SUB_ID);

  // 2. Duplicate verified/registered Google email rejected (409)
  const dupEmailRes = await handleUsersPost(
    new Request(`${ORIGIN}/api/users`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: ORIGIN },
      body: JSON.stringify({
        name: "Dup Reporter",
        email: "BHOPAL.REPORTER@GMAIL.COM",
        role: "end_user",
      }),
    }),
    depsFor(maToken),
  );
  assert.equal(dupEmailRes.status, 409);

  // 3. Admin Alpha CANNOT create an Admin or Master Admin (403)
  const escalateCreate = await handleUsersPost(
    new Request(`${ORIGIN}/api/users`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: ORIGIN },
      body: JSON.stringify({
        name: "Rogue Admin",
        email: "rogue@gmail.com",
        role: "administrator",
      }),
    }),
    depsFor(admAToken),
  );
  assert.equal(escalateCreate.status, 403);

  // 4. Admin Alpha can create subordinate End User (automatically scoped to adm-a)
  const subEndUserRes = await handleUsersPost(
    new Request(`${ORIGIN}/api/users`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: ORIGIN },
      body: JSON.stringify({
        name: "Alpha End User",
        email: "alpha.reader@gmail.com",
        role: "end_user",
      }),
    }),
    depsFor(admAToken),
  );
  assert.equal(subEndUserRes.status, 201);

  // 5. Admin Beta CANNOT see or modify Admin Alpha's subordinate Reporter
  const betaListRes = await handleUsersGet(
    new Request(`${ORIGIN}/api/users`),
    depsFor(admBToken),
  );
  assert.equal(betaListRes.status, 200);
  const betaList = ((await betaListRes.json()) as { data: { users: Array<{ id: string }> } }).data.users;
  assert.equal(betaList.length, 0);

  const betaPatchRes = await handleUserItemPatch(
    new Request(`${ORIGIN}/api/users/${createdRep.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Origin: ORIGIN },
      body: JSON.stringify({ role: "end_user" }),
    }),
    createdRep.id,
    depsFor(admBToken),
  );
  assert.equal(betaPatchRes.status, 403);

  // 6. Reporter's session is initially valid
  const repSessBefore = await handleSessionGet(
    new Request(`${ORIGIN}/api/auth/session`),
    { getRepo: () => authRepo },
    repToken,
  );
  assert.equal(repSessBefore.status, 200);

  // 7. Admin Alpha suspends subordinate Reporter -> session is immediately revoked -> 401
  const suspendRes = await handleUserItemPatch(
    new Request(`${ORIGIN}/api/users/${REP_SUB_ID}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Origin: ORIGIN },
      body: JSON.stringify({ isActive: false }),
    }),
    REP_SUB_ID,
    depsFor(admAToken),
  );
  assert.equal(suspendRes.status, 200);

  const repSessAfter = await handleSessionGet(
    new Request(`${ORIGIN}/api/auth/session`),
    { getRepo: () => authRepo },
    repToken,
  );
  assert.equal(repSessAfter.status, 401);

  // Verify audit trail recorded mutations
  const actions = auditTrail.map((a) => a.action);
  assert.ok(actions.includes("user.created"));
  assert.ok(actions.includes("user.suspended"));
});

test("Only AdminServerAuthGate renders AdminShell (no duplicate nested AdminShell on /admin/ai-newsroom or any /admin route)", () => {
  const adminDir = path.join(process.cwd(), "src", "app", "admin");
  const files: string[] = [];

  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
        files.push(full);
      }
    }
  }

  walk(adminDir);
  assert.ok(files.length > 0);
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(
      content.includes("AdminShell"),
      false,
      `Duplicate AdminShell reference found inside ${file}`,
    );
  }
});
