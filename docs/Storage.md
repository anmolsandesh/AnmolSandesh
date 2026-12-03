# Anmol Sandesh — Media & E-Paper File Storage Architecture

**Status:** Phase 5 Design Specification (Sample assets in `public/images/*` and `public/epaper/*` remain unchanged; no permanent upload handlers active in Phase 5.)

---

## 1. Storage Strategy Evaluation (Task 8)

### 1.1 Hostinger Persistent Filesystem vs Cloud Object Storage (Cloudflare R2 / AWS S3)

| Criterion | Phase A: Hostinger Persistent Disk (`MEDIA_STORAGE_ROOT`) | Phase B: Cloudflare R2 / S3 + CDN (`media.anmolsandesh.org`) |
|---|---|---|
| **Cost** | **\$0 extra** inside existing Hostinger Business Web Hosting quota | Free tier up to 10 GB on Cloudflare R2 (`\$0` egress) or AWS S3 paid storage + egress |
| **Deployment Safety** | **Must live OUTSIDE `.next` / repo deploy folder** (e.g., `/home/u812583413/domains/anmolsandesh.org/media-storage`), otherwise Hostinger git/build redeploys wipe uploads | Completely decoupled from app server deploys & ephemeral build directories |
| **Performance & CDN** | Served via Next.js streaming Route Handler (or Apache/LiteSpeed static alias with `X-Content-Type-Options: nosniff`) from Mumbai node | Global edge CDN caching with instant byte-range support for large E-Paper PDFs |
| **Storage Quota Scaling** | Shares hosting disk quota with logs, Node builds, and emails (daily E-Paper PDFs + images grow steadily over years) | Virtually unlimited elastic storage |
| **Migration Readiness** | `media_assets.storage_driver` (`'local_disk'` vs `'r2'` / `'s3'`) + `storage_key` abstracts both cleanly behind a single `StorageProvider` interface | Changing driver affects only `StorageProvider`; DB references (`media_assets.id`, `public_url`) transition seamlessly |

### 1.2 Recommended Phased Decision
1. **Production Launch (Phase 6A — Hostinger Persistent Disk behind `StorageProvider`):** Store uploads in an explicit persistent host directory (`MEDIA_STORAGE_ROOT`, strictly outside the repo/Next.js `.next` directory) paired with LiteSpeed/static cache headers or authenticated streaming Route Handler. Zero extra vendor setup or billing required at launch.
2. **Scale Upgrade (Phase 6B — Cloudflare R2 when archive > 10–20 GB):** Implement `R2StorageProvider` using the exact same `StorageProvider` interface (`storage_driver = 'r2'`) with custom domain `https://media.anmolsandesh.org`, zero egress fees, and global caching for high-traffic breaking news spikes.

> **Why `next.config.ts` keeps `images: { unoptimized: true }`:** Hostinger Business Web Hosting Node.js memory limits can be stressed by Next.js runtime `_next/image` on-demand Sharp transcoding during traffic surges. Pre-generating responsive WebP variants once **at upload time** keeps serving ultra-fast without runtime CPU spikes.

---

## 2. Upload Validation, MIME Magic Bytes & Limits

### 2.1 Allowed Formats & Hard Size Limits

| Asset Kind | Allowed Extensions | Exact MIME Types | Magic Bytes (File Header Signature) | Max File Size |
|---|---|---|---|---|
| **Editorial Image** | `.jpg`, `.jpeg`, `.png`, `.webp`, `.avif` | `image/jpeg`, `image/png`, `image/webp`, `image/avif` | JPEG: `FF D8 FF`; PNG: `89 50 4E 47 0D 0A 1A 0A`; WebP: `RIFF....WEBP`; AVIF: `....ftypavif` | **10 MB** |
| **E-Paper Page Image** | `.jpg`, `.jpeg`, `.png`, `.webp` | `image/jpeg`, `image/png`, `image/webp` | Same as Editorial Image | **15 MB / page** |
| **E-Paper Full PDF** | `.pdf` | `application/pdf` | `%PDF-` (`25 50 44 46 2D`) at offset `0` | **50 MB** |
| **SVG Vector Uploads** | *Blocked for CMS upload* | `image/svg+xml` | — | **Disallowed** (SVG can embed `<script>` XSS payloads; sample SVGs remain dev-only static assets) |

### 2.2 Server-Side Validation Pipeline
1. **Authentication & RBAC:** Verify `media:manage` before buffering stream; enforce `Content-Length` pre-check to abort oversized streams early (`413 Payload Too Large`).
2. **Magic-Byte Inspection:** Never trust `file.name` or `Content-Type` header from client. Read the first 32–64 bytes on server to verify actual binary signature; reject mismatches with `422 INVALID_FILE_SIGNATURE`.
3. **Polyglot / Malformed Image Rejection:** Decode & re-encode raster images through `sharp` (or validate PDF header + `%EOF` marker and strip risky annotations/JS actions if present). Re-encoding raster images neutralizes embedded EXIF payloads and strips GPS coordinates.
4. **Checksum Deduplication:** Compute `sha256` of raw upload; store in `media_assets.checksum_sha256` to warn or deduplicate identical uploads.

---

## 3. Sanitized Naming, Directory Structure & Access Control

### 3.1 UUID Naming & Directory Layout
Client filenames are stored only as metadata (`media_assets.title` / normalized display label), **never** used directly on disk (prevents path traversal `../../`, spaces, and Devanagari encoding quirks on URLs).

```text
<MEDIA_STORAGE_ROOT>/
├── news/
│   └── 2026/
│       └── 12/
│           ├── 01J..._orig.webp        (max 1600px width)
│           ├── 01J..._card.webp        (800x450 / 16:9 NewsCard)
│           └── 01J..._thumb.webp       (320x180)
├── epaper/
│   └── 2026-12-03/
│       └── bhopal/
│           ├── edition-01J....pdf
│           └── pages/
│               ├── p01-01J..._full.webp (max 1800px width)
│               └── p01-01J..._thumb.webp (400px width)
└── ads/
    └── 2026/
        └── 12/
            └── 01J..._creative.webp
```

### 3.2 Access Control & Response Headers
- **Public Images & Published E-Paper Pages:** Served with `Cache-Control: public, max-age=31536000, immutable` (safe because UUID storage keys are immutable; updates create a new asset key!), `X-Content-Type-Options: nosniff`, and strict `Content-Type` matched from DB.
- **Unpublished Draft Media Protection (Recommended):** Files associated only with `draft` / `rejected` articles or `draft` E-Paper editions are served via authenticated route check or obscured unguessable UUID paths; E-Paper PDF downloads obey `epaper_editions.allow_download` (`Content-Disposition: attachment; filename="anmol-sandesh-2026-12-03.pdf"` only when `allow_download = 1`, else `403`).
- **Anti-Directory-Traversal Rule:** Storage resolver canonicalizes `path.resolve(MEDIA_STORAGE_ROOT, key)` and asserts `.startsWith(path.resolve(MEDIA_STORAGE_ROOT) + path.sep)` before reading.

---

## 4. Image Processing & E-Paper PDF Strategy

### 4.1 Image Optimization Pipeline
At upload time (async or bounded request worker):
1. Strip EXIF metadata (`rotate()` auto-orient first so mobile camera orientation stays right, then strip GPS/camera serial tags).
2. Generate responsive **WebP** derivatives:
   - `hero`: max width `1600px`, quality `82`
   - `card`: max width `800px`, quality `80`
   - `thumb`: max width `360px`, quality `76`
3. Record natural `width`, `height`, and variant paths in `media_assets` + `media_metadata.variants_json`.

### 4.2 E-Paper PDF & Page Rendering Strategy (Shared Hosting Safe)
Rendering a 16-page 300-DPI print newspaper PDF inside a single Node.js request on Hostinger Business Web Hosting can exceed worker RAM or request timeout limits. Therefore:
1. **Primary CMS Workflow (Recommended):** Newsroom print software exports both the **consolidated PDF** (for `pdfUrl` download) AND **pre-rendered page images** (`.webp` / `.jpg` / `.png` batch upload). Server validates dimensions, re-encodes WebP page + thumbnail (`400px`), and registers `epaper_pages`.
2. **Optional Batch PDF Splitting (Future Enhancement):** If single-PDF auto-splitting is enabled later, process pages sequentially (`1` page at a time via streaming `poppler`/`pdftoppm` CLI if installed or external worker queue) with memory bounds—never loading all 16 high-DPI bitmaps into Node heap concurrently.

---

## 5. Backup & Retention Strategy

1. **Daily Database + Media Synchronization:**
   - Schedule automated daily MySQL dumps (`mysqldump --single-transaction --routines --triggers`) alongside incremental `rsync` / R2 bucket replication of `<MEDIA_STORAGE_ROOT>`.
2. **Retention Policy:**
   - Keep `7` daily, `4` weekly, and `6` monthly off-server snapshots (e.g., encrypted S3/R2 cold storage or Hostinger automated snapshot + downloadable archive).
   - Keep **editorial E-Paper PDFs indefinitely** (compressed archival tier after 180 days if disk approaches 70%).
3. **Soft-Delete Garbage Collection:** Files marked `media_assets.deleted_at` sit in a 30-day quarantine before physical deletion by a cron cleanup script, enabling instant recovery from accidental CMS deletion.


---

## 6. Phase 6C Storage Implementation Notes & Current Limitations

- **Validation & Security Module ([src/lib/storage/validation.ts](file:///d:/AnmolSandesh-main/src/lib/storage/validation.ts)):** Inspects binary magic-byte signatures (`JPEG`, `PNG`, `WebP`, `AVIF`, `%PDF-`), extracts PNG/JPEG dimensions cleanly without native binaries, explicitly rejects SVG uploads (`422 SVG_UPLOADS_DISABLED`), computes SHA-256 checksums, enforces upload size bounds (`10 MB` images, `15 MB` E-Paper pages, `50 MB` PDFs), and mints UUID filenames.
- **Storage Provider ([src/lib/storage/provider.ts](file:///d:/AnmolSandesh-main/src/lib/storage/provider.ts)):**
  - `resolveConfinedStoragePath` strips path traversal (`../`) and asserts root confinement.
  - `createLocalDiskStorageProvider()` requires `MEDIA_STORAGE_ROOT` to be explicitly set; if unset, uploads return `503 STORAGE_NOT_CONFIGURED` instead of pretending temporary container paths are persistent.
  - Current limitation: WebP re-encoding/compression derivatives (`sharp`) and public `/uploads/*` static mount / Cloudflare R2 driver remain scheduled for production media hosting configuration.


### 6.1 Confined Media Retrieval Route (`/uploads/[...key]`)
- Implemented [src/lib/storage/serve.ts](file:///d:/AnmolSandesh-main/src/lib/storage/serve.ts) and [src/app/uploads/[...key]/route.ts](file:///d:/AnmolSandesh-main/src/app/uploads/[...key]/route.ts) to stream uploaded assets stored inside `MEDIA_STORAGE_ROOT`.
- Confines paths with `resolveConfinedStoragePath()`, blocks `.svg` extensions (`403`), re-checks magic bytes before streaming, sets `X-Content-Type-Options: nosniff`, and returns `404` without revealing filesystem paths when `MEDIA_STORAGE_ROOT` is unset or a file does not exist.
- Verified in `tests/storage/local-storage.test.ts` against an isolated temporary directory (`put -> serve -> traversal block -> SVG rejection -> oversized block -> PDF -> delete -> 404`).
