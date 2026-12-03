# Anmol Sandesh — REST API Architecture & Endpoint Contracts

**Status:** Phase 5 Design Specification (Next.js App Router Route Handlers under `src/app/api/**`; intentionally NOT implemented as partial/unauthenticated route stubs in Phase 5.)

---

## 1. API Conventions, Envelopes & Error Contract

### 1.1 Standard JSON Envelope
All endpoints return UTF-8 `application/json` with consistent envelope structures:

**Success (Single Resource / Action):**
```json
{
  "ok": true,
  "data": { "...": "..." },
  "meta": {
    "requestId": "req_01J...",
    "timestamp": "2026-12-03T13:00:00.000Z"
  }
}
```

**Success (Paginated Collection):**
```json
{
  "ok": true,
  "data": [],
  "pagination": {
    "page": 1,
    "limit": 20,
    "totalItems": 142,
    "totalPages": 8,
    "hasNextPage": true,
    "hasPrevPage": false
  },
  "meta": { "requestId": "req_01J..." }
}
```

**Error Envelope:**
```json
{
  "ok": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "शीर्षक कम से कम 8 अक्षरों का होना चाहिए।",
    "details": [{ "field": "title", "issue": "too_small" }]
  },
  "meta": { "requestId": "req_01J..." }
}
```

### 1.2 Standard HTTP Status & Error Codes
| HTTP | `error.code` | Meaning |
|---|---|---|
| `400` | `INVALID_JSON` / `BAD_REQUEST` | Malformed request body or query params |
| `401` | `UNAUTHENTICATED` / `SESSION_EXPIRED` | Missing, expired, or revoked HTTP-only session cookie |
| `403` | `FORBIDDEN` / `CSRF_ORIGIN_MISMATCH` / `ACCOUNT_INACTIVE` | Insufficient role permission, failed ownership check, or invalid `Origin` |
| `404` | `NOT_FOUND` | Entity does not exist or is soft-deleted (`deleted_at IS NOT NULL`) |
| `409` | `DUPLICATE_SLUG` / `INVALID_WORKFLOW_TRANSITION` / `RESOURCE_IN_USE` | Uniqueness conflict or blocked state transition |
| `422` | `VALIDATION_ERROR` / `EPAPER_INCOMPLETE` | Schema validation failed or business prerequisite unmet |
| `423` | `ACCOUNT_LOCKED` | Temporary brute-force cooldown active (`locked_until > NOW()`) |
| `429` | `RATE_LIMITED` | IP/route throttling threshold exceeded (`Retry-After` header set) |
| `500` | `INTERNAL_ERROR` | Unexpected failure (stack traces never exposed in response JSON) |

### 1.3 Cross-Cutting Request Guards
1. **CSRF & Origin Guard:** Every `POST`, `PATCH`, `PUT`, `DELETE` handler verifies `Origin` (or fallback `Referer`) against `APP_ORIGIN` + requires JSON content type (except `multipart/form-data` on `/api/media/upload`).
2. **Cache Control:** Auth and admin/CMS endpoints set `Cache-Control: no-store, private`.
3. **Cache Tag Invalidation:** Public-facing mutations trigger `revalidateTag(...)` (`articles`, `homepage`, `category:<slug>`, `epaper`, `breaking-news`, `categories`).

---

## 2. Authentication Endpoints (`/api/auth/*`)

### `POST /api/auth/login` *(Implemented in Phase 6B)*
- **Access:** Public (CSRF `Origin` + `Content-Type: application/json`, IP rate limit: 20 req / 15 min)
- **Request Body:** `{ "email": "string (email, max 191)", "password": "string (min 1, max 256)" }`
- **Behavior:** Constant-time dummy `scrypt` verify when email not found or inactive; tracks `failed_login_attempts`; locks at 5 attempts for 15 min (`423`); verifies `is_active === true`; issues 256-bit HTTP-only `__Host-anmol_session` cookie (fails closed with `503 AUTH_STORAGE_UNAVAILABLE` if MySQL / `DATA_SOURCE_MODE=mysql` is not configured).
- **Response (`200`):** `{ "ok": true, "data": { "user": { "id", "name", "email", "designation", "role", "roleLabel", "roleHindiLabel", "permissions": [], "lastLoginAt" }, "expiresAt": "ISO-8601" } }`
- **Errors:** `400`, `401 (INVALID_CREDENTIALS / ACCOUNT_INACTIVE generic message)`, `403 (CSRF_ORIGIN_MISMATCH)`, `422`, `423`, `429`, `503`.

### `POST /api/auth/logout` *(Implemented in Phase 6B)*
- **Access:** Authenticated or session-cookie holder (CSRF `Origin` + JSON content-type)
- **Request Body:** Empty (`{}`)
- **Behavior:** Sets `sessions.revoked_at = NOW()` for current session token hash and expires `__Host-anmol_session` (`Max-Age=0`).
- **Response (`200`):** `{ "ok": true, "data": { "loggedOut": true, "revoked": true } }`

### `GET /api/auth/session` *(Implemented in Phase 6B; supersedes `/api/auth/me`)*
- **Access:** Authenticated session (`await cookies()` reading `__Host-anmol_session`)
- **Behavior:** Verifies SHA-256 `token_hash` in `sessions`, enforces `revoked_at IS NULL`, `expires_at > NOW()`, 7-day absolute max cap, `users.is_active === true`, resolves `roles` + `role_permissions`, triggers sliding expiry renewal when `< 6h` remains.
- **Response (`200`):** `{ "ok": true, "data": { "authenticated": true, "expiresAt": "ISO-8601", "user": { "id", "name", "email", "designation", "role", "roleLabel", "roleHindiLabel", "permissions": [], "lastLoginAt" } } }`
- **Errors:** `401 (UNAUTHENTICATED)`, `503 (AUTH_STORAGE_UNAVAILABLE)`.

### `POST /api/auth/forgot-password`
- **Access:** Public (IP + email limit: 3 req / 60 min)
- **Request Body:** `{ "email": "string (email)" }`
- **Behavior:** Always returns `200 OK` without revealing account existence; if active user matches, writes SHA-256 hash to `password_reset_tokens` (30-min TTL) and emails single-use link.
- **Response (`200`):** `{ "ok": true, "data": { "message": "यदि ईमेल पंजीकृत है, तो रीसेट निर्देश भेजे गए हैं।" } }`

### `POST /api/auth/reset-password`
- **Access:** Public (token-authenticated)
- **Request Body:** `{ "token": "string (min 32)", "newPassword": "string (min 12, max 128)" }`
- **Behavior:** Atomic transaction: validates unused unexpired hash, enforces password policy, updates `password_hash` & `password_changed_at`, resets lockout counters, marks token `used_at`, **revokes all active user sessions**, logs `auth.password.reset`.
- **Response (`200`):** `{ "ok": true, "data": { "reset": true } }`
- **Errors:** `400 (INVALID_OR_EXPIRED_TOKEN)`, `422`.

---

## 3. News Content & Workflow Endpoints (`/api/news/*`)

### `GET /api/news`
- **Access:**
  - **CMS Mode (`scope=cms`):** Requires authenticated session with `news:view`; `content_writer` restricted to own articles; `reporter` restricted to own articles + published articles.
  - **Public Feed Mode (default or unauthenticated):** Returns **strictly** `workflow_status = 'published' AND deleted_at IS NULL` (omits internal notes/author emails).
- **Query Params:** `page` (default `1`), `limit` (`1..50`, default `20`), `status`, `category` (slug), `district`, `q` (search string, max 100 chars), `featured` (`true`/`false`), `breaking` (`true`/`false`), `sort` (`published_at_desc` | `updated_at_desc` | `views_desc`).
- **Response (`200`):** Paginated list of article summary DTOs.

### `POST /api/news`
- **Permission:** `news:create`
- **Request Body:**
  ```json
  {
    "title": "string (min 8, max 255)",
    "shortTitle": "string (max 180, optional)",
    "slug": "string (optional lowercase kebab-case; auto-generated & collision-checked if omitted)",
    "summary": "string (min 20, max 1000)",
    "content": ["string (min 1 paragraph, each min 1 char)"],
    "categorySlug": "string",
    "secondaryCategorySlugs": ["string"],
    "subcategorySlug": "string (optional)",
    "district": "string (optional)",
    "featuredMediaId": "uuid (optional)",
    "tags": ["string (max 10 tags)"],
    "sourceType": "original | editorial | news_agency | curated",
    "sourceName": "string (optional)",
    "location": "string (optional)",
    "seoTitle": "string (max 180, optional)",
    "seoDescription": "string (max 320, optional)"
  }
  ```
- **Behavior:** Forces `workflow_status = 'draft'`, `created_by = session.user.id`; writes `articles`, `article_authors`, `article_categories`, `article_tags`, `article_revisions` (rev #1), `article_status_history`, and `activity_logs` in one transaction.
- **Response (`201`):** Created article DTO.
- **Errors:** `401`, `403`, `409 (DUPLICATE_SLUG)`, `422`.

### `GET /api/news/[id]`
- **Params:** `id` (UUID)
- **Access:** Requires `news:view` (plus author-ownership scope for `content_writer`, or unpublished restriction for `reporter`).
- **Response (`200`):** Full CMS article object including `revisions` metadata, `statusHistory`, and internal `editorialComments` (only if `news:edit_any` or article owner).

### `PATCH /api/news/[id]`
- **Permission:** `news:edit_any` OR (`news:edit_own` + `created_by === user.id` + status in `['draft', 'revision_requested']`)
- **Request Body:** Partial update of `POST /api/news` fields + optional `changeNote` (explicitly **ignores/rejects** direct `workflowStatus` mutation—must use workflow endpoints!).
- **Behavior:** Increments `article_revisions.revision_number`, updates relations, writes `activity_logs`, revalidates public tag if already `published`.
- **Response (`200`):** Updated article DTO.

### `DELETE /api/news/[id]`
- **Permission:** `news:archive` (or `news:edit_own` ONLY if status is still `'draft'` and never published)
- **Behavior:** Soft delete only (`deleted_at = NOW()`, `workflow_status = 'archived'`), logs `news.deleted`, revalidates cache.
- **Response (`200`):** `{ "ok": true, "data": { "id": "...", "deleted": true } }`

### Editorial Workflow Action Endpoints (`POST /api/news/[id]/<action>`)

| Endpoint | Target Status | Required Permission | Validation & Body Rules | Side Effects |
|---|---|---|---|---|
| `POST /api/news/[id]/submit` | `submitted` | `news:submit` (+ ownership unless `edit_any`) | Optional `{ "note" }`; verifies non-empty title, summary, content, category | Inserts `article_status_history` + `activity_logs` |
| `POST /api/news/[id]/review` | `in_review` or `revision_requested` | `news:review` | `{ "decision": "in_review" \| "revision_requested", "reason": "string (required min 10 if revision_requested)" }` | Inserts `editorial_reviews` + `editorial_comments` + `article_status_history` |
| `POST /api/news/[id]/approve` | `approved` | `news:approve` | Optional `{ "note" }` | Inserts `editorial_reviews` (`approved`) + `article_status_history` |
| `POST /api/news/[id]/publish` | `published` or `scheduled` | `news:publish` | `{ "mode": "now" \| "schedule", "scheduledFor"?: "ISO-8601 future UTC", "isFeatured"?: boolean, "isBreaking"?: boolean }` | If `now`: sets `published_at`, `published_by`, invalidates cache/sitemap tags. If `schedule`: writes `scheduled_publications` |
| `POST /api/news/[id]/reject` | `rejected` | `news:reject` | `{ "reason": "string (min 10, max 500)" }` (required) | Inserts `editorial_reviews` (`rejected`) + `article_status_history` |
| `POST /api/news/[id]/archive` | `archived` | `news:archive` | Optional `{ "reason" }` | Sets `archived`, cancels pending schedule, removes from public cache tags |

All 6 workflow endpoints lock the `articles` row with `FOR UPDATE`, validate valid `(fromStatus -> toStatus)` edge in `docs/Permissions.md`, and return `409 INVALID_WORKFLOW_TRANSITION` on invalid state jumps.

---

## 4. Categories Endpoints (`/api/categories/*`)

### `GET /api/categories`
- **Access:** Public (active/enabled categories + districts) or CMS authenticated (`includeDisabled=true` returns disabled categories too).
- **Query Params:** `includeDisabled` (`boolean`), `includeSubcategories` (`boolean`).
- **Response (`200`):** List of categories ordered by `nav_order ASC`.

### `POST /api/categories`
- **Permission:** `categories:manage`
- **Request Body:** `{ "slug": "kebab-case", "nameHi": "string", "nameEn": "string", "description": "string", "navOrder": "int >= 0", "showInNav": "boolean", "isEnabled": "boolean" }`
- **Response (`201`):** Created category (`409` on duplicate slug).

### `PATCH /api/categories/[id]`
- **Permission:** `categories:manage`
- **Request Body:** Partial fields above (slug change carefully blocked if system home/epaper route).
- **Behavior:** Updates `categories`, writes `activity_logs`, triggers `revalidateTag('categories')`.
- **Response (`200`):** Updated category.

### `DELETE /api/categories/[id]`
- **Permission:** `categories:manage`
- **Behavior:** Checks if any non-deleted articles reference `primary_category_id` or `article_categories`. If referenced, refuses deletion with `409 CATEGORY_IN_USE` (directing admin to disable `is_enabled = 0` instead). Otherwise soft-deletes.
- **Response (`200`):** `{ "ok": true, "data": { "id": "...", "deleted": true } }`

---

## 5. Media Endpoints (`/api/media/*`)

### `GET /api/media`
- **Permission:** `media:view`
- **Query Params:** `page`, `limit`, `kind` (`image` | `pdf` | `video` | `document`), `folderId`, `q`.
- **Response (`200`):** Paginated `media_assets` joined with `media_metadata`.

### `POST /api/media/upload`
- **Permission:** `media:manage`
- **Request (`multipart/form-data`):** `file` (binary), `title` (string, required), `altText` (string, required for images), `caption` (optional), `credit` (optional), `folderId` (optional UUID).
- **Validation Rules (see `docs/Storage.md`):**
  - Magic-byte signature verification (JPEG, PNG, WebP, AVIF, PDF only; **reject raw SVGs** on user upload unless explicitly sanitized/restricted to super-admin static assets!).
  - Max size: `10 MB` images, `50 MB` E-Paper PDFs.
  - Sanitized UUID storage key + SHA-256 deduplication check.
- **Response (`201`):** Stored `MediaItem` DTO (`id`, `publicUrl`, `mimeType`, `width`, `height`, `sizeBytes`, `variants`).

### `PATCH /api/media/[id]`
- **Permission:** `media:manage` (ownership enforced for `reporter` / `epaper_manager`)
- **Request Body:** `{ "title"?: "string", "altText"?: "string", "caption"?: "string", "credit"?: "string", "folderId"?: "uuid | null" }` (cannot swap binary file via PATCH).
- **Response (`200`):** Updated media asset.

### `DELETE /api/media/[id]`
- **Permission:** `media:manage` (ownership enforced for `reporter` / `epaper_manager`)
- **Behavior:** Checks references across `articles.featured_media_id`, `article_images`, `epaper_editions`, `epaper_pages`, `advertisements`. If referenced -> `409 MEDIA_IN_USE`. Otherwise marks `deleted_at = NOW()` and schedules physical file purge after retention grace period.
- **Response (`200`):** `{ "ok": true, "data": { "id": "...", "deleted": true } }`

---

## 6. E-Paper Endpoints (`/api/epaper/*`)

### `GET /api/epaper`
- **Access:**
  - Public default: Returns only `status = 'published' AND deleted_at IS NULL` sorted by `publication_date DESC`.
  - CMS (`scope=cms`): Requires `epaper:view`; returns `draft`, `published`, `archived` editions.
- **Query Params:** `page`, `limit`, `city`, `date` (`YYYY-MM-DD`), `status`.
- **Response (`200`):** Paginated E-Paper edition list (summary + `pages` count).

### `POST /api/epaper`
- **Permission:** `epaper:manage`
- **Request Body:**
  ```json
  {
    "publicationDate": "YYYY-MM-DD",
    "cityEdition": "string (default भोपाल)",
    "editionName": "string",
    "editionNumber": "string (optional)",
    "coverMediaId": "uuid (optional)",
    "pdfMediaId": "uuid (optional)",
    "allowDownload": true,
    "highlights": ["string"],
    "pages": [
      { "pageNumber": 1, "title": "string", "sectionLabel": "string", "imageMediaId": "uuid", "thumbnailMediaId": "uuid" }
    ]
  }
  ```
- **Behavior:** Enforces unique `(publication_date, city_edition)`; creates edition in `draft` status, inserts `epaper_pages`, updates `page_count`, appends `epaper_publication_history`.
- **Response (`201`):** Created E-Paper edition DTO.

### `GET /api/epaper/[id]`
- **Access:** Public if `published`; otherwise requires `epaper:view`.
- **Response (`200`):** Full `EPaperEdition` including ordered `pages` array (`pageNumber ASC`).

### `PATCH /api/epaper/[id]`
- **Permission:** `epaper:manage`
- **Request Body:** Partial metadata (`editionName`, `editionNumber`, `cityEdition`, `allowDownload`, `coverMediaId`, `pdfMediaId`, `highlights`, or upsert `pages`).
- **Response (`200`):** Updated E-Paper edition DTO + cache revalidation if `published`.

### `POST /api/epaper/[id]/publish`
- **Permission:** `epaper:manage`
- **Request Body:** `{ "status": "published" | "draft" | "archived" }`
- **Validation:** Transitioning to `published` requires `page_count >= 1`, contiguous page numbers `1..N`, and valid cover/page URLs (`422 EPAPER_INCOMPLETE`).
- **Side Effects:** Writes `epaper_publication_history`, `activity_logs`, invalidates `epaper` & `epaper:<publicationDate>` cache tags and `sitemap`.
- **Response (`200`):** Updated edition DTO.

### `POST /api/epaper/[id]/pages/reorder`
- **Permission:** `epaper:manage`
- **Request Body:** `{ "orderedPageIds": ["uuid", "..."] }`
- **Validation:** `orderedPageIds` must be an exact permutation of all existing `epaper_pages.id` rows for that `edition_id` (`422 INVALID_PAGE_SET`).
- **Behavior:** Updates `page_number = 1..N` atomically inside a transaction (using temporary offset or two-pass update to satisfy `uq_epaper_page_order`), updates `cover_url` to Page 1 thumbnail if needed, writes `epaper_publication_history` (`pages_reordered`).
- **Response (`200`):** Reordered `EPaperPage[]`.

---

## 7. Breaking News Ticker Endpoints (`/api/breaking-news/*`)

### `GET /api/breaking-news`
- **Access:**
  - Public: Returns active, scheduled-in-window (`starts_at <= NOW() <= ends_at` or unscheduled) items sorted by `priority ASC`.
  - CMS (`scope=cms`): Requires `breaking:manage` or `news:view`; returns all non-deleted ticker entries + schedule windows.
- **Response (`200`):** List of `BreakingNewsItem` with optional `schedule` metadata.

### `POST /api/breaking-news`
- **Permission:** `breaking:manage`
- **Request Body:**
  ```json
  {
    "headline": "string (min 8, max 280)",
    "href": "string (internal /path or https URL)",
    "linkedArticleId": "uuid (optional)",
    "categoryLabel": "string (optional)",
    "priority": 1,
    "isActive": true,
    "schedule": { "startsAt": "ISO-8601", "endsAt": "ISO-8601", "autoExpire": true }
  }
  ```
- **Validation:** If `schedule` present, `endsAt > startsAt`.
- **Response (`201`):** Created ticker item + invalidates `breaking-news` tag.

### `PATCH /api/breaking-news/[id]`
- **Permission:** `breaking:manage`
- **Request Body:** Partial fields above (including quick `isActive` toggle and `priority`).
- **Response (`200`):** Updated ticker item + cache revalidation.

### `DELETE /api/breaking-news/[id]`
- **Permission:** `breaking:manage`
- **Behavior:** Soft delete (`deleted_at = NOW(), is_active = 0`), writes `activity_logs`, revalidates `breaking-news` tag.
- **Response (`200`):** `{ "ok": true, "data": { "id": "...", "deleted": true } }`

---

## 8. Companion Governance Endpoints (Future Admin Module Parity)
To complete 1:1 backend parity with `UserAdminRepository`, `ActivityRepository`, and `SettingsRepository` in `src/types/admin.ts`:
- `GET/POST/PATCH /api/admin/users` (`users:manage`)
- `GET /api/admin/activity` (`activity:view`, paginated filterable audit log, read-only)
- `GET/PATCH /api/admin/settings` (`settings:manage`)


---

## 9. Phase 6C Implemented Endpoints, Status & Verification Matrix

Implemented Next.js App Router API routes (`src/app/api/`) delegating to modular server handlers (`src/lib/api/handlers/`):

| Route | Methods | Auth / Permission Required | Notes |
|---|---|---|---|
| `/api/news` | `GET`, `POST` | Public (`published` only) or `news:view` (`scope=cms`); `POST` requires `news:create` | Paginated (`limit <= 50`), filterable (`q`, `category`, `subcategory`, `status`, `author`, `createdBy`, `dateFrom`, `dateTo`), allowlisted `sort` |
| `/api/news/[id]` | `GET`, `PATCH`, `DELETE` | Public (`published`) or `news:view`; `PATCH` enforces ownership; `DELETE` `news:archive` or own draft | Direct `status` mutation blocked on `PATCH`; soft delete only |
| `/api/news/[id]/[action]` | `POST` | Maps `submit`, `review`, `approve`, `publish`, `unpublish`, `reject`, `archive` to RBAC & `canTransitionArticleStatus` | Enforces reasons on `reject`/`revision_requested`, future ISO dates on `schedule`, writes `article_status_history` + `activity_logs` |
| `/api/categories` | `GET`, `POST` | Public (enabled) or `news:view`; `POST` requires `categories:manage` | Duplicate slug check (`409`), optional `imageUrl` & `displayOrder` |
| `/api/categories/[id]` | `GET`, `PATCH`, `DELETE` | Public/CMS; mutations require `categories:manage` | `DELETE` blocked (`409 CATEGORY_IN_USE`) if articles exist |
| `/api/categories/[id]/subcategories` | `GET`, `POST` | Public/CMS; `POST` requires `categories:manage` | District/topic/beat kinds supported |
| `/api/categories/[id]/subcategories/[subId]` | `PATCH`, `DELETE` | `categories:manage` | Blocks deletion if linked articles exist |
| `/api/media` | `GET`, `POST` | `media:view` (`GET`), `media:manage` (`POST`) | `multipart/form-data` with binary magic-byte inspection, SVG ban, size limits, UUID filenames; returns `503` if `MEDIA_STORAGE_ROOT` unconfigured |
| `/api/media/[id]` | `GET`, `PATCH`, `DELETE` | `media:view`, `media:manage` (uploader ownership for `reporter`/`epaper_manager`) | Blocks deleting in-use media (`409`) |
| `/api/epaper` | `GET`, `POST` | Public (`published`) or `epaper:view`; `POST` requires `epaper:manage` | Unique `(publicationDate, cityEdition)` enforced (`409`) |
| `/api/epaper/[id]` | `GET`, `PATCH`, `DELETE` | Public (`published`) or `epaper:view`; mutations `epaper:manage` | Archival soft delete |
| `/api/epaper/[id]/pages` | `POST`, `PATCH` | `epaper:manage` | Add (JSON or multipart magic-byte upload) or update page title/section/URL |
| `/api/epaper/[id]/pages/reorder` | `POST` | `epaper:manage` | Two-pass atomic reordering preserving unique `(editionId, pageNumber)` |
| `/api/epaper/[id]/pages/[pageId]` | `DELETE` | `epaper:manage` | Renumbers remaining pages `1..N`; blocks removing final page of `published` edition |
| `/api/epaper/[id]/pdf` | `POST` | `epaper:manage` | Attaches PDF URL or validated `.pdf` (`%PDF-`) multipart upload + `allowDownload` flag |
| `/api/epaper/[id]/publish` | `POST` | `epaper:manage` | Enforces completeness (`coverUrl` + contiguous `1..N` pages -> `422 EPAPER_INCOMPLETE`) |
| `/api/breaking-news` | `GET`, `POST` | Public (active + in-window only) or `breaking:manage`/`news:view`; `POST` `breaking:manage` | Automatically filters expired `endsAt` & paused items from public output |
| `/api/breaking-news/[id]` | `PATCH`, `DELETE` | `breaking:manage` | Schedule validation (`endsAt > startsAt`), soft delete |
| `/api/settings` | `GET`, `PATCH` | Public returns safe branding/SEO subset only; `scope=cms` & `PATCH` require `settings:manage` | Strict `SiteSettingsDraft` field allowlist |
| `/api/activity` | `GET` | `activity:view` | Read-only recent audit stream (`<= 200` items), omits secrets/tokens |

**Tests:** Run `npm run test:auth` and `npm run test:cms` (`tsx --test tests/cms/*.test.ts`, isolated in-memory repositories & test storage provider). Production DB integration requires live MySQL (`DATA_SOURCE_MODE=mysql`).
