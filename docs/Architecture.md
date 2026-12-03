# Anmol Sandesh — Backend Architecture Audit & Technical Decision

**Project:** Anmol Sandesh (`https://anmolsandesh.org`)  
**Repository:** `D:\AnmolSandesh-main` (`main` branch)  
**Runtime Baseline:** Next.js `16.5.0` (App Router, `cacheComponents: true`, `partialPrefetching: true`), React `19.3.1`, TypeScript `^5`, Tailwind CSS `4.3.3`, Hostinger `Business Web Hosting` (Node.js 22, Mumbai datacenter)

---

## 1. Existing Architecture Audit (Task 1)

### 1.1 Public Digital Newspaper (`src/app/(public)/*`)
The public site uses Next.js App Router route groups (`src/app/(public)/layout.tsx`) wrapped by root `src/app/layout.tsx` (`lang="hi"`, `Inter`, `Noto_Sans_Devanagari`, `Noto_Serif_Devanagari`, `metadataBase: https://anmolsandesh.org`, PWA `/manifest.webmanifest`):

- **Public Routes:**
  - `/` (`src/app/(public)/page.tsx`) — Lead hero, regional Madhya Pradesh focus, breaking news ticker, category blocks, trending topics, videos, photos, and E-Paper widget.
  - `/news` (`src/app/(public)/news/page.tsx`) & `/news/[slug]` (`src/app/(public)/news/[slug]/page.tsx`) — News feed and full article reader with `ArticleActions` and related stories.
  - `/category/[slug]` (`src/app/(public)/category/[slug]/page.tsx`) — Category listing with `DistrictFilterStrip` (Madhya Pradesh districts) and `PaginatedArticleGrid`.
  - `/epaper` (`src/app/(public)/epaper/page.tsx`) & `/epaper/[date]` (`src/app/(public)/epaper/[date]/page.tsx`) — Interactive Hindi Digital E-Paper landing page and multi-page reader (`EPaperReader`, `EPaperDateSelector`) with cover/page previews (`/images/epaper/...`) and downloadable PDFs (`/epaper/*.pdf`).
  - `/videos`, `/photos`, `/search`, `/info/[slug]` — Specialized media/utility/editorial policy pages.
  - Root metadata & crawler endpoints: `src/app/manifest.ts`, `src/app/robots.ts`, `src/app/sitemap.ts`.
- **Shared Public Chrome:** `SiteHeader`, `TopUtilityDate`, `BreakingNewsBar`, `SiteFooter`, `MobileBottomNav`, `AdSlot`, `SectionHeader`, `NewsCard`.

### 1.2 Admin CMS & Editorial Dashboard (`src/app/admin/*`)
Isolated under `src/app/admin/layout.tsx` (`robots: { index: false, follow: false }`) so public chrome never leaks into CMS views and admin routes stay de-indexed:

- **Admin Routes:** `/admin`, `/admin/login`, `/admin/dashboard`, `/admin/news`, `/admin/news/create`, `/admin/news/[id]/edit`, `/admin/categories`, `/admin/media`, `/admin/epaper`, `/admin/epaper/create`, `/admin/epaper/[id]/edit`, `/admin/breaking-news`, `/admin/users`, `/admin/activity`, `/admin/settings`.
- **UI Components:** `src/components/admin/AdminShell.tsx`, `ArticleEditorForm.tsx`, `EpaperEditorForm.tsx`, `ConfirmDialog.tsx`, `StatusBadge.tsx`.
- **State Container:** `src/lib/admin/admin-context.tsx` (`AdminProvider`) initializes React state from `src/data/admin-mock.ts` and supports client-side state updates and simulated activity event logging for demonstration purposes only.

### 1.3 Domain Contracts & Service Layer
| Module | Exports & Responsibilities | Reuse Assessment |
|---|---|---|
| `src/types/news.ts` | `NewsSourceType`, `ArticleWorkflowStatus` (9 workflow states), `NewsArticle`, `CategoryConfig`, `BreakingNewsItem`, `TrendingTopic`, `VideoNewsItem`, `PhotoGalleryItem`, `EPaperStatus`, `EPaperPage`, `EPaperEdition`, `EPaperPageInput`, `EPaperEditionCreateInput`, `EPaperPageReorderInput`, `EPaperAdminRepository` | **Directly reusable.** Forms the domain contract between UI, API serialization, and repository adapters. |
| `src/types/admin.ts` | `AdminRole` (7 roles), `AdminPermission` (20 permissions), `AdminUser`, `MediaItem`, `AdminActivityEvent`, `SiteSettingsDraft`, and 8 CMS repository interfaces (`NewsCmsRepository`, `CategoryAdminRepository`, `MediaRepository`, `BreakingNewsRepository`, `UserAdminRepository`, `ActivityRepository`, `SettingsRepository`, `EpaperCmsRepository`) | **Directly reusable with async context extension.** Repository method signatures already return `Promise<...>`; backend implementations only need actor/session context injected cleanly via dependency or request-scoped service factory. |
| `src/lib/admin/permissions.ts` | `ROLE_METADATA`, `ALL_ADMIN_ROLES`, `ROLE_PERMISSIONS`, `hasPermission`, `hasAnyPermission`, `canTransitionArticleStatus`, `WORKFLOW_STATUS_LABELS` | **Directly reusable.** Pure TypeScript RBAC matrix and state-machine helper that can be imported identically on server (Route Handlers / Server Actions) and client (UI gating). |
| `src/lib/news-service.ts` | `getAllArticles`, `getHomepageData`, `getArticlesByCategory`, `getLatestArticles`, `getArticleBySlug`, `getRelatedArticles`, `searchArticles`, `getCategoryMeta` | **Reusable API shape, requires async conversion.** Must evolve from synchronous array filters over `SAMPLE_ARTICLES` into `async` database-backed queries wrapped in Next.js cache tags. |
| `src/lib/epaper-service.ts` | `isValidIsoDate`, `formatEditionDateHindi`, `getPublishedEditions`, `getLatestPublishedEdition`, `getEditionByDate`, `getAdjacentEditions` | **Reusable helpers & signatures.** `isValidIsoDate` and `formatEditionDateHindi` stay synchronous pure utilities; query functions become `async` DB queries. |
| `src/lib/seo.ts` | `buildCanonicalUrl` and SEO metadata builders | **Directly reusable.** |

### 1.4 Reusable Interfaces Inventory
All 9 repository interfaces already defined in `src/types/news.ts` and `src/types/admin.ts` provide a clean hexagonal port boundary:
- `EPaperAdminRepository` (`createEdition`, `updateEditionStatus`, `attachPdf`, `reorderPages`)
- `EpaperCmsRepository` (`listEditions`, `saveEdition`, `updateStatus`)
- `NewsCmsRepository` (`listArticles`, `saveArticle`, `transitionStatus`)
- `CategoryAdminRepository` (`listCategories`, `upsertCategory`, `toggleCategory`)
- `MediaRepository` (`listMedia`, `saveMediaMetadata`)
- `BreakingNewsRepository` (`listItems`, `upsertItem`)
- `UserAdminRepository` (`listUsers`, `upsertUser`)
- `ActivityRepository` (`listEvents`, `logEvent`)
- `SettingsRepository` (`getSettings`, `saveSettings`)

### 1.5 Current Limitations & Migration Risks

1. **Public/Admin State Split:** Public routes read immutable static exports (`src/data/mock-news.ts`, `src/data/epaper-editions.ts`), whereas `/admin/*` edits live strictly inside client-side `AdminProvider` memory (`admin-mock.ts`). Refreshing the browser resets admin edits, and public pages never reflect admin actions.
2. **Synchronous Service Layer vs Async I/O:** `news-service.ts`, `epaper-service.ts`, and `src/app/sitemap.ts` rely on synchronous calls. Converting them to `Promise`-returning functions requires updating every calling Server Component (`async/await`) and separating `"use cache"` / `cacheTag` boundaries cleanly.
3. **Next.js 16 `cacheComponents: true` Constraints:** In Next.js `16.5.0` with `cacheComponents: true` enabled in `next.config.ts`, uncached dynamic data (`cookies()`, `headers()`, request-time DB reads) inside Server Components must sit inside `<Suspense>` boundaries or explicit Route Handlers, whereas `generateStaticParams` must handle empty or unavailable DB states cleanly during CI/Hostinger builds.
4. **Demo Authentication vs Real Security:** `/admin/login` and the `AdminShell` role switcher simulate roles (`activeRole`) without server-verified sessions, passwords, CSRF protection, or server-side authorization checks. Client-side UI hiding does **not** enforce security.
5. **Dual Role Model vs Granular Multi-Role Readiness:** Current `AdminUser` assigns a single `role: AdminRole`. While the UI expects a primary role, production security benefits from normalized `user_roles` + `role_permissions` tables so individual overrides or future multi-desk assignments require zero schema rewrite.
6. **Public `NewsArticle` vs Editorial Workflow Depth:** `NewsArticle` stores flat strings for `author`, `category`, and `image` (`src/types/news.ts`). Moving to production requires normalized relations (`article_authors`, `article_categories`, `media_assets`, `article_revisions`, `editorial_reviews`, `scheduled_publications`) while projecting a backward-compatible DTO so existing `NewsCard` and `/news/[slug]` components continue working unchanged.
7. **Build-Time Database Availability on Hostinger:** During `npm run build`, the Next.js build step on shared/managed hosting may not always have live MySQL socket access or seeded rows. Public static/cached entry points and `sitemap.ts` must gracefully handle empty tables or skip DB queries cleanly when `SKIP_BUILD_DB_QUERIES=true` or use runtime caching (`revalidateTag` / `cacheLife`).
8. **Media & PDF Binary Storage:** Sample assets live inside `public/images/...` and `public/epaper/...` committed in Git. Production uploads must never overwrite versioned deployment folders inside `.next` or volatile build artifacts on Hostinger Node.js deployments.

---

## 2. Hostinger Node.js 22 & Next.js 16 Compatibility Notes

- **Hosting Tier:** Hostinger `Business Web Hosting` (`hostinger_business_v3`, Mumbai datacenter) running managed Node.js 22.
- **Database Hosting Constraint:** Hostinger Business Web Hosting provisions native **MySQL / MariaDB** instances directly on the hosting node/internal network (`localhost` / internal socket), whereas PostgreSQL is **not** natively managed inside Business Web Hosting hPanel.
- **Connection Pooling in Node.js 22:** Next.js App Router on Node.js executes route handlers and server renders inside a long-lived worker process (not ephemeral edge isolates when deployed on Hostinger Node.js), making a singleton `mysql2/promise` pool (cached on `globalThis` in development to prevent HMR pool leaks, capped at `connectionLimit: 10` for shared hosting limits) predictable and fast.
- **Bundle & Native Binary Limits:** Shared/Business Web Hosting environments have stricter disk, RAM, and native binary constraints than dedicated VPS containers. Choosing pure-JS/minimal-native packages (`drizzle-orm` + `mysql2`, Node built-in `crypto.scrypt` or prebuilt `argon2` verified on Linux x64, `zod` for validation) minimizes deployment friction compared to large Prisma Query Engine binaries.

---

## 3. Implementation Decision (Task 10)

### 3.1 Completed in Phase 5 (Current Milestone)
- Audited the entire Phase 1–4 codebase, routes, repository contracts, RBAC matrix, and Hostinger constraints.
- Produced complete, production-ready technical specifications across seven modular architecture documents in `docs/`:
  - `docs/Architecture.md`
  - `docs/Database.md` (evaluation, 34-table normalized schema, Mermaid ER diagram)
  - `docs/Authentication.md`
  - `docs/Permissions.md`
  - `docs/API.md`
  - `docs/Storage.md`
  - `docs/Migrations.md`
- **Intentionally Deferred (Per Phase 5 Rules):**
  - Zero runtime/database/auth packages added to `package.json`.
  - Zero incomplete/unauthenticated `/api/*` endpoints created.
  - Zero permanent upload handlers or external buckets provisioned.
  - Zero hardcoded production users or fake session bypasses added.

### 3.2 Readiness Split for Phase 6 (Backend Implementation)
| Category | Tasks Safe Locally (Once Approved) | Tasks Requiring Environment Credentials / Infra |
|---|---|---|
| **Database & ORM** | Add `drizzle-orm`, `mysql2`, `drizzle-kit` schema definitions matching `docs/Database.md`; build `mysql` adapters implementing `src/types/admin.ts` interfaces | Provision Hostinger MySQL DB & user; configure `DATABASE_URL` in Hostinger environment variables |
| **Authentication** | Implement `src/lib/auth/` (`scrypt`/Argon2id, session token hashing, HTTP-only cookie helpers, CSRF origin validator, rate-limiter) | Configure `AUTH_SECRET`, `CSRF_ALLOWED_ORIGINS`, SMTP credentials for password reset emails |
| **API & RBAC** | Implement Next.js Route Handlers (`/api/auth/*`, `/api/news/*`, `/api/categories/*`, `/api/media/*`, `/api/epaper/*`, `/api/breaking-news/*`) with `zod` validation and server RBAC middleware | Connect integration tests against staging MySQL DB; bootstrap initial `super_admin` via secure one-time CLI/setup flow |
| **Storage & Migration** | Implement MIME magic-byte validator, Sharp WebP pipeline wrapper, and idempotent mock importer (`is_sample = 1`) | Confirm Hostinger persistent writable media path (`~/domains/anmolsandesh.org/media-storage` or S3/R2 bucket keys) & automated backup cron |
| **Public Cache Integration** | Convert `news-service.ts` and `epaper-service.ts` to async DB + `"use cache"` / `revalidateTag` while maintaining mock fallback when DB isn't attached locally | End-to-end staging smoke test on Hostinger Node.js 22 with `build` + live DB traffic |


---

## 4. Phase 6A Database & Repository Adapter Integration Status

### 4.1 Feature-Switch Architecture ([src/lib/repositories/index.ts](file:///d:/AnmolSandesh-main/src/lib/repositories/index.ts))
The CMS repository layer now supports controlled coexistence between Phase 4 mock state and MySQL/Drizzle persistence via `getCmsRepositories(actorUserId?)`:
- When `DATA_SOURCE_MODE="mysql"` **and** `DATABASE_URL` is valid, `getCmsRepositories()` returns Drizzle MySQL repositories.
- Otherwise (including default local UI dev and offline CI/Hostinger builds without DB config), `getActiveDataSourceMode()` stays `"mock"` and returns mock adapters ([mock-adapters.ts](file:///d:/AnmolSandesh-main/src/lib/repositories/mock-adapters.ts)), keeping existing public pages (`news-service.ts`, `epaper-service.ts`) and `/admin/*` demo UI (`admin-context.tsx`) 100% functional.

### 4.2 Repository Integration Matrix

| Repository Interface (`src/types/*`) | Drizzle MySQL Adapter (`src/lib/repositories/drizzle/*`) | Mock Fallback (`mock-adapters.ts`) | Status |
|---|---|---|---|
| `NewsCmsRepository` | [news-repository.ts](file:///d:/AnmolSandesh-main/src/lib/repositories/drizzle/news-repository.ts) | Yes | **MySQL Adapter Ready** |
| `CategoryAdminRepository` | [category-repository.ts](file:///d:/AnmolSandesh-main/src/lib/repositories/drizzle/category-repository.ts) | Yes | **MySQL Adapter Ready** |
| `MediaRepository` | [media-repository.ts](file:///d:/AnmolSandesh-main/src/lib/repositories/drizzle/media-repository.ts) | Yes | **MySQL Adapter Ready** |
| `EpaperCmsRepository` & `EPaperAdminRepository` | [epaper-repository.ts](file:///d:/AnmolSandesh-main/src/lib/repositories/drizzle/epaper-repository.ts) | Yes | **MySQL Adapter Ready** |
| `BreakingNewsRepository` | [breaking-repository.ts](file:///d:/AnmolSandesh-main/src/lib/repositories/drizzle/breaking-repository.ts) | Yes | **MySQL Adapter Ready** |
| `SettingsRepository` | [settings-repository.ts](file:///d:/AnmolSandesh-main/src/lib/repositories/drizzle/settings-repository.ts) | Yes | **MySQL Adapter Ready** |
| `ActivityRepository` | [settings-repository.ts](file:///d:/AnmolSandesh-main/src/lib/repositories/drizzle/settings-repository.ts) | Yes | **MySQL Adapter Ready** |
| `UserAdminRepository` | *Deferred to Phase 6B* | Yes | **Mock-Only** (awaits Phase 6B Auth & Password Hashing) |
| Public `news-service.ts` & `epaper-service.ts` | *Mock-backed in Phase 6A* | Yes | Preserved synchronous mock reads until async API/cache switch in Phase 6B/6C |


---

## 5. Phase 6B Authentication & Server-Side RBAC Status

- **Server Auth Core & Session Security:** Implemented in `src/lib/auth/` (`scrypt` PHC password hashing, CSPRNG opaque tokens + SHA-256 DB session storage, `__Host-anmol_session` HTTP-only cookies, sliding renewal, lockout, IP rate limiting, CSRF origin verification).
- **Auth Endpoints Active:** `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/session` (fail closed with `503 AUTH_STORAGE_UNAVAILABLE` until MySQL + `DATA_SOURCE_MODE=mysql` are active).
- **Admin UI & Protection:** `src/proxy.ts` + `AdminServerAuthGate` (`src/app/admin/layout.tsx`) protect all `/admin/*` routes except `/admin/login`, enforcing 7-role RBAC server-side without affecting public pages. Client demo role switcher removed from `AdminShell`.
- **Automated Auth/RBAC Suite:** `npm run test:auth` covers isolated unit/API handler verification (`tests/auth/*.test.ts`); live MySQL auth verification remains pending local/staging MySQL setup.


---

## 6. Phase 6C CMS Backend & UI Integration Status

- **Unified Repository Contract ([src/lib/repositories/cms-backend.ts](file:///d:/AnmolSandesh-main/src/lib/repositories/cms-backend.ts)):** Implemented transaction-backed Drizzle MySQL backend ([cms-backend-mysql.ts](file:///d:/AnmolSandesh-main/src/lib/repositories/drizzle/cms-backend-mysql.ts)) alongside isolated test/dev backend ([test-cms-backend.ts](file:///d:/AnmolSandesh-main/src/lib/repositories/test-cms-backend.ts)) behind fail-closed resolver ([cms-resolver.ts](file:///d:/AnmolSandesh-main/src/lib/repositories/cms-resolver.ts)).
- **Public Content Readiness ([src/lib/public-content-service.ts](file:///d:/AnmolSandesh-main/src/lib/public-content-service.ts)):** Provides async repository-backed feed/edition/breaking helpers gated on `DATA_SOURCE_MODE=mysql`, while preserving mock `news-service.ts` and `epaper-service.ts` until DB migration and content import are executed.
- **Admin UI Connected:** `/admin/news`, `/admin/news/create`, `/admin/news/[id]/edit`, `/admin/categories`, `/admin/media`, `/admin/epaper`, `/admin/epaper/create`, `/admin/epaper/[id]/edit`, `/admin/breaking-news`, and `/admin/settings` now hydrate/mutate via `src/lib/admin/cms-api.ts` and `AdminProvider` (`src/lib/admin/admin-context.tsx`) with loading, error, success, and confirmation states.


---

## 7. Runtime Modes & Public vs API Behavior Separation (Phase 6D)

| Runtime Mode | Environment Settings | Public Pages (`src/app/(public)/*`) | Public & CMS REST APIs (`/api/*`) |
|---|---|---|---|
| **1. Local Demo Mode** (Current Workstation Default) | `NODE_ENV="development"`, `DATA_SOURCE_MODE="mock"` (or DB unset) | Renders full sample Hindi news, breaking ticker, and E-Paper via `news-service.ts` & `epaper-service.ts` | Public read APIs use `createInMemoryCmsBackend` dev mock; CMS mutations & `/api/auth/*` **fail closed** (`503`) to prevent fake admin persistence |
| **2. Local MySQL Dev Mode** | `NODE_ENV="development"`, `DATA_SOURCE_MODE="mysql"`, local `DATABASE_URL` + `MEDIA_STORAGE_ROOT` | Preserves sample/mock pages unless `public-content-service.ts` switch is activated after `db:migrate` + `db:seed` | All public GETs, auth login/sessions, CMS CRUD, uploads, and `activity_logs` run live against local MySQL + local disk storage |
| **3. Production MySQL Mode** (Hostinger) | `NODE_ENV="production"`, `DATA_SOURCE_MODE="mysql"`, Hostinger `DATABASE_URL`, `APP_ORIGIN="https://anmolsandesh.org"`, `INCLUDE_SAMPLE_CONTENT="false"` | Public pages serve verified published MySQL stories (`is_sample = 0`) once migrated & verified | Strictly MySQL-backed. If `DATA_SOURCE_MODE !== "mysql"` or DB is unreachable, API routes return **`503 SERVICE_UNAVAILABLE`** intentionally — never silently serving mock journalism in production |

> **Why `GET /api/news` returns `503` during local `next start` testing:** `next start` sets `NODE_ENV="production"`. Without `DATA_SOURCE_MODE="mysql"` and a live MySQL URL, `resolveCmsBackendForPublicRead()` deliberately fails closed (`503`) on `/api/news` and `/api/settings` while the SSR public website (`/`, `/news`, `/category/*`, `/epaper*`) continues serving its pre-rendered sample content cleanly with HTTP `200`.
