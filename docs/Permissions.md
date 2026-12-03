# Anmol Sandesh — Server-Side Authorization & RBAC Architecture

**Source Alignment:** `src/types/admin.ts` (`AdminRole`, `AdminPermission`) and `src/lib/admin/permissions.ts` (`ROLE_PERMISSIONS`, `hasPermission`, `canTransitionArticleStatus`).  
**Security Rule:** UI button hiding in `AdminShell` and CMS pages is strictly UX convenience. **Every API Route Handler and Server Action MUST execute server-side authentication, permission verification, ownership validation, and state-transition checks against the database.**

---

## 1. Roles Overview (7 System Roles)

| Role (`roles.slug`) | Editorial Responsibility | Scope Highlights |
|---|---|---|
| `super_admin` | Platform & security owner | All 20 permissions; user/role governance; site settings; override archive |
| `administrator` | Operations & systems admin | All 20 permissions; cannot demote/disable `super_admin` accounts |
| `editor` | Senior editorial decision-maker | Full newsroom lifecycle (`publish`, `approve`, `reject`, `archive`), categories, breaking ticker, activity logs; no user/settings management |
| `sub_editor` | Desk copy-editor & reviewer | Edit any story (`news:edit_any`), review/request revision (`news:review`), breaking ticker & media; cannot publish, reject permanently, or archive |
| `reporter` | Field journalist / bureau writer | Create/edit/submit **own** drafts (`news:edit_own`, `news:submit`), upload/manage media; cannot edit others' articles or publish |
| `content_writer` | Junior contributor / draft writer | Create & edit **own** drafts (`news:edit_own`), view media; cannot submit directly to desk or edit others' stories |
| `epaper_manager` | Digital E-Paper production operator | Create, upload PDFs/pages, reorder pages, publish/archive E-Paper (`epaper:view`, `epaper:manage`) and media (`media:view`, `media:manage`); no access to news, breaking ticker, users, or settings |

---

## 2. Granular Role-to-Permission Matrix (20 Permissions)

| Permission (`permissions.code`) | `super_admin` | `administrator` | `editor` | `sub_editor` | `reporter` | `content_writer` | `epaper_manager` |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| `dashboard:view` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `news:view` | ✅ | ✅ | ✅ | ✅ | ✅ (scoped) | ✅ (own) | ❌ |
| `news:create` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| `news:edit_own` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| `news:edit_any` | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `news:submit` | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| `news:review` | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `news:approve` | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| `news:reject` | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| `news:publish` | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| `news:archive` | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| `categories:manage` | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| `media:view` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `media:manage` | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ✅ |
| `epaper:view` | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ |
| `epaper:manage` | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ |
| `breaking:manage` | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `users:manage` | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `activity:view` | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| `settings:manage` | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |

> **Database Synchronization:** `role_permissions` is seeded directly from `ROLE_PERMISSIONS` in `src/lib/admin/permissions.ts` and cached in memory/request-session lookup. Runtime queries resolve effective permissions from DB `user_roles` -> `role_permissions` -> `permissions` (supporting future per-user or multi-role expansion while matching the 7-role baseline 1:1).

---

## 3. Ownership & Resource Scoping Rules

1. **Article Read Scope (`GET /api/news` & `GET /api/news/[id]`):**
   - `super_admin`, `administrator`, `editor`, `sub_editor`: Can view all non-deleted articles across all workflow states.
   - `reporter`: Can view articles where `articles.created_by = session.user.id` OR `workflow_status = 'published'`.
   - `content_writer`: Can view **only** articles where `articles.created_by = session.user.id`.
   - `epaper_manager`: Denied (`403 Forbidden`).

2. **Article Edit Ownership (`PATCH /api/news/[id]`):**
   - **Rule A (`news:edit_any`):** Required to edit articles created by another user.
   - **Rule B (`news:edit_own` without `news:edit_any`):**
     - `articles.created_by` MUST equal `session.user.id` **AND** `workflow_status` MUST be in `['draft', 'revision_requested']`.
     - Once submitted (`submitted`, `in_review`, `approved`, `scheduled`, `published`), a `reporter` or `content_writer` cannot silently alter live or under-review copy; only `sub_editor`+ can edit or return to `revision_requested`.
   - **Rule C (Self-Approval Lock):** A user cannot publish or approve their own submission if separation-of-duties mode (`site_settings.extra_config_json.enforceDualEditorialSignoff`) is enabled (bypassed only by `super_admin` if explicitly configured).

3. **Media Delete / Edit Scoping (`PATCH/DELETE /api/media/[id]`):**
   - `reporter` and `epaper_manager` (`media:manage` without `news:edit_any`): Can update/soft-delete only media uploaded by themselves (`uploaded_by = session.user.id`) that is **not** attached to any `published` article or `published` E-Paper edition.
   - `sub_editor`, `editor`, `administrator`, `super_admin`: Can edit metadata of any media item; soft-delete requires `entity_usage_count === 0` or force confirmation.

---

## 4. Editorial Workflow State Machine (`article_status_history`)

Beyond `canTransitionArticleStatus(role, from, to)` role checks, the backend enforces valid `(fromStatus -> toStatus)` edges inside a database transaction (`SELECT ... FOR UPDATE`):

| `from_status` | Allowed `to_status` | Required Permission(s) | Mandatory Server Conditions |
|---|---|---|---|
| `draft` | `submitted` | `news:submit` | Owner (`news:edit_own`) or `news:edit_any`; required fields (`title`, `summary`, `content`, `primary_category_id`) valid |
| `draft` | `published` / `scheduled` | `news:publish` | Direct desk publish allowed only for `editor`, `administrator`, `super_admin` |
| `submitted` | `in_review`, `revision_requested` | `news:review` | `revision_requested` requires non-empty `reason` / review comment |
| `in_review` | `revision_requested` | `news:review` | Requires non-empty `reason` |
| `in_review` | `approved` | `news:approve` | Writes row to `editorial_reviews` (`decision = 'approved'`) |
| `in_review` | `rejected` | `news:reject` | Requires non-empty `reason`; writes `editorial_reviews` |
| `revision_requested` | `submitted` | `news:submit` | Author/desk re-submits after edits |
| `approved` | `published` | `news:publish` | Sets `published_at = NOW()` (or preserves initial `published_at` on republish), `published_by = session.user.id`, invalidates public cache tags |
| `approved` | `scheduled` | `news:publish` | Requires `scheduledFor > NOW()`; inserts/updates `scheduled_publications` |
| `scheduled` | `published` | `news:publish` (or cron system actor) | Marks `scheduled_publications.job_status = 'published'` |
| `scheduled` | `approved`, `draft` | `news:publish` | Cancels `scheduled_publications` row |
| `published` | `archived` | `news:archive` | Removes from live feeds, triggers SEO/cache revalidation |
| `archived` / `rejected` | `draft` | `news:edit_any` | Re-opens item into editable `draft` |

Any edge outside this table returns `409 Conflict` (`INVALID_WORKFLOW_TRANSITION`).

---

## 5. E-Paper & User Management Restrictions

### 5.1 E-Paper Protections (`/api/epaper/*`)
- Accessible **only** to `epaper_manager`, `administrator`, and `super_admin` (`epaper:view` / `epaper:manage`). Note that `editor`, `sub_editor`, `reporter`, and `content_writer` are intentionally **excluded** from E-Paper endpoints per `ROLE_PERMISSIONS`.
- Publishing an E-Paper (`status -> 'published'`) fails with `422 Unprocessable Entity` unless:
  1. At least `1` page exists in `epaper_pages`, ordered sequentially `1..N` with zero gaps.
  2. `publication_date` matches `YYYY-MM-DD` and `(publication_date, city_edition)` is unique among non-deleted published editions.
  3. Every page has a verified `image_url` + `thumbnail_url` + positive `width`/`height`.

### 5.2 User & Role Governance (`/api/users/*` — Future Phase 6 Admin API)
- Strictly gated to `users:manage` (`super_admin` and `administrator`).
- **Privilege Escalation Prevention:**
  - `administrator` **cannot** create, edit, deactivate, or assign the `super_admin` role. Only an existing `super_admin` can manage `super_admin` accounts.
  - **Self-Lockout Guard:** Any admin cannot deactivate (`is_active = 0`) or demote their own active account via API.
  - **Last Super Admin Guard:** Database transaction blocks deactivating or demoting the final remaining active `super_admin`.
- **Mandatory Session Kill:** Changing a user's `primary_role_id`, `user_roles`, or `is_active = 0` immediately sets `sessions.revoked_at = NOW()` for that user.

---

## 6. Mandatory Audit Logging Enforcement

Every authorized **and** denied (`403`) privileged mutation emits an immutable `activity_logs` entry:
- **Authorized mutations:** Inserted inside the **same MySQL transaction** as the domain mutation (e.g., creating article, transitioning workflow, publishing E-Paper, changing breaking ticker, toggling category, updating user role). If audit insert fails, the transaction rolls back.
- **Authorization denials (`403`) & lockouts (`423`):** Recorded asynchronously via non-blocking logger with `actor_user_id`, `ip_address`, `route`, and `attempted_action` so security incidents are observable on `/admin/activity`.


---

## 7. Phase 6B Server-Side RBAC & Route Protection Implementation

Implemented enforcement modules:
1. **Edge Route Pre-Filter ([src/proxy.ts](file:///d:/AnmolSandesh-main/src/proxy.ts) & [src/lib/auth/route-guard.ts](file:///d:/AnmolSandesh-main/src/lib/auth/route-guard.ts)):** Matches `/admin` and `/admin/:path*`, excludes `/admin/login`, redirects missing/malformed `__Host-anmol_session` cookies to `/admin/login?next=...`, and leaves public news, category, E-Paper, search, info, sitemap, robots, and PWA manifest routes 100% open.
2. **Server Session & Permission Gate ([src/components/admin/AdminServerAuthGate.tsx](file:///d:/AnmolSandesh-main/src/components/admin/AdminServerAuthGate.tsx) inside [src/app/admin/layout.tsx](file:///d:/AnmolSandesh-main/src/app/admin/layout.tsx)):** Inside `<Suspense>` (`cacheComponents: true` compatible), verifies live session via `getServerSession()`, redirects invalid/expired/revoked sessions to `/admin/login`, validates path-level access using `canAccessAdminPath(session.user, pathname)`, and renders [AdminForbiddenView.tsx](file:///d:/AnmolSandesh-main/src/components/admin/AdminForbiddenView.tsx) (`403`) on insufficient permissions.
3. **Server RBAC Helpers ([src/lib/auth/rbac.ts](file:///d:/AnmolSandesh-main/src/lib/auth/rbac.ts)):** Provides `requirePermission`, `assertArticleEditAccess`, `assertWorkflowTransitionAccess`, and `assertCanManageUserAccount` for Route Handlers & Server Actions.
4. **UI Integration ([src/lib/admin/admin-context.tsx](file:///d:/AnmolSandesh-main/src/lib/admin/admin-context.tsx) & [src/components/admin/AdminShell.tsx](file:///d:/AnmolSandesh-main/src/components/admin/AdminShell.tsx)):** Client-side demo role switching has been removed; `activeUser` and `activeRole` come strictly from the verified server session DTO with a least-privilege unauthenticated fallback.


---

## 8. Phase 6C Protected Mutation Pipeline Summary

Every protected CMS Route Handler under `src/lib/api/handlers/` enforces the 7-step server verification chain:
1. Validate CSRF `Origin`/`Referer` and content type (`assertCsrfOrigin`).
2. Verify server session via `__Host-anmol_session` cookie -> SHA-256 `sessions.token_hash` -> `is_active === true` (`requireAuthenticatedCmsActor`).
3. Resolve server-verified `AuthenticatedUserDTO` (never reading `userId`, `role`, or `permissions` from request body).
4. Check granular permission (`requirePermission` / `userHasAnyPermission`).
5. Enforce ownership (`assertArticleEditAccess`, `news:submit` ownership, media `uploadedBy === user.id`).
6. Validate state transition (`assertWorkflowTransitionAccess`) & completeness rules (E-Paper `1..N` contiguous pages).
7. Execute inside DB transaction (`createDrizzleCmsBackend`) + append sanitized audit row in `activity_logs` + trigger `safeRevalidateTags`.
