import { getDatabaseRuntimeConfig } from "@/db/config";
import { requirePermission } from "@/lib/auth/rbac";
import { validateUploadedBinary } from "@/lib/storage/validation";
import {
  isValidIsoDateYmd,
  isValidSafeUrlOrPath,
  parsePaginationParams,
  validateEpaperPayload,
} from "@/lib/validation/cms";
import type { EPaperStatus } from "@/types/news";
import {
  assertCsrfOrigin,
  getProtectedBackend,
  getPublicBackend,
  getStorageProvider,
  parseJsonBody,
  requireAuthenticatedCmsActor,
  type CmsApiDeps,
} from "../context";
import {
  ApiDomainError,
  apiOk,
  apiPaginated,
  buildPaginationMeta,
  handleApiFailure,
  safeRevalidateTags,
} from "../response";

export async function handleEpaperGet(request: Request, deps: CmsApiDeps = {}) {
  try {
    const url = new URL(request.url);
    const { page, limit } = parsePaginationParams(url.searchParams);
    const scope = url.searchParams.get("scope") === "cms" ? "cms" : "public";
    const city = url.searchParams.get("city")?.trim() ?? undefined;
    const dateRaw = url.searchParams.get("date")?.trim();
    const date = dateRaw && isValidIsoDateYmd(dateRaw) ? dateRaw : undefined;
    const statusRaw = url.searchParams.get("status")?.trim();
    const status: EPaperStatus | undefined =
      statusRaw === "published" || statusRaw === "draft" || statusRaw === "archived"
        ? statusRaw
        : undefined;

    if (scope === "cms") {
      const { user } = await requireAuthenticatedCmsActor(request, deps);
      requirePermission(user, "epaper:view");
      const backend = getProtectedBackend(deps);
      const res = await backend.queryEpaperEditions({
        page,
        limit,
        city,
        date,
        status,
        publicOnly: false,
        includeSample: true,
      });
      return apiPaginated(res.items, buildPaginationMeta(page, limit, res.totalItems));
    }

    const includeSample = getDatabaseRuntimeConfig().includeSampleContent;
    const backend = getPublicBackend(deps);
    const res = await backend.queryEpaperEditions({
      page,
      limit,
      city,
      date,
      publicOnly: true,
      includeSample,
    });
    return apiPaginated(
      res.items,
      buildPaginationMeta(page, limit, res.totalItems),
      { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600" },
    );
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleEpaperPost(request: Request, deps: CmsApiDeps = {}) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "epaper:manage");

    const body = await parseJsonBody(request);
    const validation = validateEpaperPayload(body, false);
    if (!validation.ok) {
      throw new ApiDomainError(422, "VALIDATION_ERROR", validation.message, validation.details);
    }

    const rawPages = Array.isArray((body as { pages?: unknown }).pages)
      ? ((body as { pages: Array<Record<string, unknown>> }).pages ?? [])
      : [];

    const pages = rawPages
      .filter((p) => typeof p === "object" && p !== null && isValidSafeUrlOrPath(p.imageUrl))
      .map((p, idx) => ({
        pageNumber: idx + 1,
        title:
          typeof p.title === "string" && p.title.trim()
            ? p.title.trim()
            : `पृष्ठ ${idx + 1}`,
        sectionLabel:
          typeof p.sectionLabel === "string" && p.sectionLabel.trim()
            ? p.sectionLabel.trim()
            : "समाचार",
        imageUrl: String(p.imageUrl).trim(),
        thumbnailUrl: isValidSafeUrlOrPath(p.thumbnailUrl)
          ? String(p.thumbnailUrl).trim()
          : String(p.imageUrl).trim(),
        width: typeof p.width === "number" && p.width > 0 ? Math.round(p.width) : 600,
        height: typeof p.height === "number" && p.height > 0 ? Math.round(p.height) : 800,
      }));

    const d = validation.data;
    const backend = getProtectedBackend(deps);
    const created = await backend.createEpaperEdition(
      {
        publicationDate: d.publicationDate!,
        editionName: d.editionName!,
        editionNumber: d.editionNumber,
        cityEdition: d.cityEdition ?? "भोपाल",
        coverUrl: d.coverUrl!,
        pdfUrl: d.pdfUrl,
        allowDownload: d.allowDownload ?? true,
        status: d.status ?? "draft",
        highlights: d.highlights ?? [],
        editionsAvailable: d.editionsAvailable ?? [d.cityEdition ?? "भोपाल"],
        pages,
      },
      actor,
    );

    await safeRevalidateTags(["epaper"]);
    return apiOk(created, 201);
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleEpaperItemGet(
  request: Request,
  idOrDate: string,
  deps: CmsApiDeps = {},
) {
  try {
    const url = new URL(request.url);
    const isCms = url.searchParams.get("scope") === "cms";
    const includeSample = getDatabaseRuntimeConfig().includeSampleContent;

    if (isCms) {
      const { user } = await requireAuthenticatedCmsActor(request, deps);
      requirePermission(user, "epaper:view");
      const backend = getProtectedBackend(deps);
      const ed = await backend.getEpaperByIdOrDate(idOrDate);
      if (!ed) throw new ApiDomainError(404, "NOT_FOUND", "ई-पेपर संस्करण नहीं मिला।");
      return apiOk(ed);
    }

    const backend = getPublicBackend(deps);
    const ed = await backend.getEpaperByIdOrDate(idOrDate);
    if (!ed || ed.status !== "published" || (!includeSample && ed.isSample)) {
      throw new ApiDomainError(404, "NOT_FOUND", "ई-पेपर संस्करण उपलब्ध नहीं है।");
    }
    return apiOk(ed, 200, {
      "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
    });
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleEpaperItemPatch(
  request: Request,
  id: string,
  deps: CmsApiDeps = {},
) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "epaper:manage");

    const body = await parseJsonBody(request);
    const validation = validateEpaperPayload(body, true);
    if (!validation.ok) {
      throw new ApiDomainError(422, "VALIDATION_ERROR", validation.message, validation.details);
    }

    const backend = getProtectedBackend(deps);
    const updated = await backend.updateEpaperEdition(id, validation.data, actor);
    await safeRevalidateTags(["epaper", `epaper:${updated.publicationDate}`]);
    return apiOk(updated);
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleEpaperItemDelete(
  request: Request,
  id: string,
  deps: CmsApiDeps = {},
) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "epaper:manage");

    const backend = getProtectedBackend(deps);
    await backend.deleteEpaperEdition(id, actor);
    await safeRevalidateTags(["epaper"]);
    return apiOk({ id, deleted: true });
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleEpaperPagesPost(
  request: Request,
  editionId: string,
  deps: CmsApiDeps = {},
) {
  try {
    const ct = request.headers.get("content-type")?.toLowerCase() ?? "";
    assertCsrfOrigin(request, ct.includes("multipart/form-data"));
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "epaper:manage");

    const backend = getProtectedBackend(deps);
    let imageUrl = "";
    let thumbnailUrl = "";
    let title = "";
    let sectionLabel = "समाचार";
    let width = 600;
    let height = 800;

    if (ct.includes("multipart/form-data")) {
      const storage = getStorageProvider(deps);
      if (!storage.isConfigured()) {
        throw new ApiDomainError(
          503,
          "STORAGE_NOT_CONFIGURED",
          "स्थायी मीडिया स्टोरेज (MEDIA_STORAGE_ROOT) कॉन्फ़िगर नहीं है।",
        );
      }
      const fd = await request.formData();
      const fileEntry = fd.get("file");
      if (!(fileEntry instanceof File)) {
        throw new ApiDomainError(422, "MISSING_FILE", "पृष्ठ चित्र फ़ाइल आवश्यक है।");
      }
      const bytes = new Uint8Array(await fileEntry.arrayBuffer());
      const check = validateUploadedBinary(
        bytes,
        fileEntry.name,
        fileEntry.type,
        "epaper_page",
      );
      if (!check.ok) {
        throw new ApiDomainError(check.httpStatus, check.code, check.message);
      }

      const receipt = await storage.putObject(
        `epaper/pages/${editionId}/${check.uuidFilename}`,
        bytes,
      );
      imageUrl = receipt.publicUrl;
      thumbnailUrl = receipt.publicUrl;
      width = check.width ?? 600;
      height = check.height ?? 800;
      title =
        typeof fd.get("title") === "string" && String(fd.get("title")).trim()
          ? String(fd.get("title")).trim()
          : "ई-पेपर पृष्ठ";
      sectionLabel =
        typeof fd.get("sectionLabel") === "string" && String(fd.get("sectionLabel")).trim()
          ? String(fd.get("sectionLabel")).trim()
          : "समाचार";
    } else {
      const body = (await parseJsonBody(request)) as Record<string, unknown>;
      if (!isValidSafeUrlOrPath(body?.imageUrl)) {
        throw new ApiDomainError(422, "VALIDATION_ERROR", "पृष्ठ चित्र URL आवश्यक है।");
      }
      imageUrl = String(body.imageUrl).trim();
      thumbnailUrl = isValidSafeUrlOrPath(body.thumbnailUrl)
        ? String(body.thumbnailUrl).trim()
        : imageUrl;
      title =
        typeof body.title === "string" && body.title.trim()
          ? body.title.trim()
          : "ई-पेपर पृष्ठ";
      sectionLabel =
        typeof body.sectionLabel === "string" && body.sectionLabel.trim()
          ? body.sectionLabel.trim()
          : "समाचार";
      if (typeof body.width === "number" && body.width > 0) width = Math.round(body.width);
      if (typeof body.height === "number" && body.height > 0) height = Math.round(body.height);
    }

    const updated = await backend.addEpaperPage(
      editionId,
      { title, sectionLabel, imageUrl, thumbnailUrl, width, height },
      actor,
    );
    await safeRevalidateTags(["epaper", `epaper:${updated.publicationDate}`]);
    return apiOk(updated, 201);
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleEpaperPagesPatch(
  request: Request,
  editionId: string,
  deps: CmsApiDeps = {},
) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "epaper:manage");

    const body = (await parseJsonBody(request)) as Record<string, unknown>;
    const pageId = typeof body?.pageId === "string" ? body.pageId.trim() : "";
    if (!pageId) {
      throw new ApiDomainError(422, "VALIDATION_ERROR", "pageId आवश्यक है।");
    }

    const backend = getProtectedBackend(deps);
    const updated = await backend.updateEpaperPage(
      editionId,
      pageId,
      {
        title: typeof body.title === "string" ? body.title.trim() : undefined,
        sectionLabel:
          typeof body.sectionLabel === "string" ? body.sectionLabel.trim() : undefined,
        imageUrl: isValidSafeUrlOrPath(body.imageUrl) ? String(body.imageUrl).trim() : undefined,
        thumbnailUrl: isValidSafeUrlOrPath(body.thumbnailUrl)
          ? String(body.thumbnailUrl).trim()
          : undefined,
      },
      actor,
    );
    await safeRevalidateTags(["epaper", `epaper:${updated.publicationDate}`]);
    return apiOk(updated);
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleEpaperPageDelete(
  request: Request,
  editionId: string,
  pageId: string,
  deps: CmsApiDeps = {},
) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "epaper:manage");

    const backend = getProtectedBackend(deps);
    const updated = await backend.deleteEpaperPage(editionId, pageId, actor);
    await safeRevalidateTags(["epaper", `epaper:${updated.publicationDate}`]);
    return apiOk(updated);
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleEpaperPagesReorder(
  request: Request,
  editionId: string,
  deps: CmsApiDeps = {},
) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "epaper:manage");

    const body = (await parseJsonBody(request)) as { orderedPageIds?: unknown };
    if (
      !Array.isArray(body?.orderedPageIds) ||
      !body.orderedPageIds.every((id) => typeof id === "string" && id.trim().length > 0)
    ) {
      throw new ApiDomainError(422, "VALIDATION_ERROR", "orderedPageIds सूची आवश्यक है।");
    }

    const backend = getProtectedBackend(deps);
    const pages = await backend.reorderEpaperPages(
      editionId,
      body.orderedPageIds as string[],
      actor,
    );
    await safeRevalidateTags(["epaper"]);
    return apiOk({ editionId, pages });
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleEpaperPdfAttach(
  request: Request,
  editionId: string,
  deps: CmsApiDeps = {},
) {
  try {
    const ct = request.headers.get("content-type")?.toLowerCase() ?? "";
    assertCsrfOrigin(request, ct.includes("multipart/form-data"));
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "epaper:manage");

    let pdfUrl = "";
    let allowDownload = true;

    if (ct.includes("multipart/form-data")) {
      const storage = getStorageProvider(deps);
      if (!storage.isConfigured()) {
        throw new ApiDomainError(
          503,
          "STORAGE_NOT_CONFIGURED",
          "स्थायी मीडिया स्टोरेज कॉन्फ़िगर नहीं है।",
        );
      }
      const fd = await request.formData();
      const fileEntry = fd.get("file");
      if (!(fileEntry instanceof File)) {
        throw new ApiDomainError(422, "MISSING_FILE", "PDF फ़ाइल आवश्यक है।");
      }
      const bytes = new Uint8Array(await fileEntry.arrayBuffer());
      const check = validateUploadedBinary(bytes, fileEntry.name, fileEntry.type, "pdf");
      if (!check.ok) {
        throw new ApiDomainError(check.httpStatus, check.code, check.message);
      }
      const receipt = await storage.putObject(
        `epaper/pdfs/${editionId}/${check.uuidFilename}`,
        bytes,
      );
      pdfUrl = receipt.publicUrl;
      allowDownload = fd.get("allowDownload") !== "false";
    } else {
      const body = (await parseJsonBody(request)) as {
        pdfUrl?: unknown;
        allowDownload?: unknown;
      };
      if (!isValidSafeUrlOrPath(body?.pdfUrl)) {
        throw new ApiDomainError(422, "VALIDATION_ERROR", "मान्य PDF URL आवश्यक है।");
      }
      pdfUrl = String(body.pdfUrl).trim();
      allowDownload = typeof body.allowDownload === "boolean" ? body.allowDownload : true;
    }

    const backend = getProtectedBackend(deps);
    const updated = await backend.attachEpaperPdf(
      editionId,
      pdfUrl,
      allowDownload,
      actor,
    );
    await safeRevalidateTags(["epaper", `epaper:${updated.publicationDate}`]);
    return apiOk(updated);
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleEpaperPublish(
  request: Request,
  editionId: string,
  deps: CmsApiDeps = {},
) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "epaper:manage");

    const body = (await parseJsonBody(request)) as { status?: unknown };
    const status = body?.status;
    if (status !== "published" && status !== "draft" && status !== "archived") {
      throw new ApiDomainError(
        422,
        "VALIDATION_ERROR",
        "स्थिति published, draft या archived होनी चाहिए।",
      );
    }

    const backend = getProtectedBackend(deps);
    const updated = await backend.publishEpaperEdition(editionId, status, actor);
    await safeRevalidateTags(["epaper", `epaper:${updated.publicationDate}`]);
    return apiOk(updated);
  } catch (error) {
    return handleApiFailure(error);
  }
}
