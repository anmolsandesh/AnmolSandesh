import { requirePermission, userHasPermission } from "@/lib/auth/rbac";
import { validateUploadedBinary, type AllowedUploadKind } from "@/lib/storage/validation";
import { parsePaginationParams } from "@/lib/validation/cms";
import {
  assertCsrfOrigin,
  getProtectedBackend,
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
} from "../response";

export async function handleMediaGet(request: Request, deps: CmsApiDeps = {}) {
  try {
    const { user } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "media:view");

    const url = new URL(request.url);
    const { page, limit } = parsePaginationParams(url.searchParams);
    const q = url.searchParams.get("q")?.trim().slice(0, 100) ?? "";
    const kindRaw = url.searchParams.get("kind");
    const kind =
      kindRaw === "image" || kindRaw === "graphic" || kindRaw === "pdf"
        ? kindRaw
        : undefined;

    const backend = getProtectedBackend(deps);
    const result = await backend.queryMedia({ page, limit, q: q || undefined, kind });
    return apiPaginated(result.items, buildPaginationMeta(page, limit, result.totalItems));
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleMediaPost(request: Request, deps: CmsApiDeps = {}) {
  try {
    assertCsrfOrigin(request, true);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "media:manage");

    const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
    if (!contentType.includes("multipart/form-data")) {
      throw new ApiDomainError(
        400,
        "MULTIPART_REQUIRED",
        "मीडिया अपलोड के लिए multipart/form-data आवश्यक है।",
      );
    }

    const storage = getStorageProvider(deps);
    if (!storage.isConfigured()) {
      throw new ApiDomainError(
        503,
        "STORAGE_NOT_CONFIGURED",
        "स्थायी मीडिया स्टोरेज (MEDIA_STORAGE_ROOT) अभी कॉन्फ़िगर नहीं है।",
      );
    }

    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader) {
      const declaredBytes = Number.parseInt(contentLengthHeader, 10);
      if (Number.isFinite(declaredBytes) && declaredBytes > 55 * 1024 * 1024) {
        throw new ApiDomainError(
          413,
          "PAYLOAD_TOO_LARGE",
          "अपलोड फ़ाइल का आकार अनुमत सीमा (50 MB) से अधिक है।",
        );
      }
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      throw new ApiDomainError(
        413,
        "PAYLOAD_TOO_LARGE",
        "अपलोड अनुरोध पढ़ा नहीं जा सका या आकार सीमा से अधिक है।",
      );
    }
    const fileEntry = formData.get("file");
    if (!(fileEntry instanceof File)) {
      throw new ApiDomainError(422, "MISSING_FILE", "अपलोड करने के लिए फ़ाइल संलग्न करें।");
    }

    const expectedKindRaw = formData.get("kind");
    const expectedKind: AllowedUploadKind =
      expectedKindRaw === "pdf"
        ? "pdf"
        : expectedKindRaw === "epaper_page"
          ? "epaper_page"
          : "image";

    const bytes = new Uint8Array(await fileEntry.arrayBuffer());
    const check = validateUploadedBinary(
      bytes,
      fileEntry.name,
      fileEntry.type,
      expectedKind,
    );

    if (!check.ok) {
      throw new ApiDomainError(check.httpStatus, check.code, check.message);
    }

    const now = new Date();
    const yyyy = now.getUTCFullYear();
    const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
    const storageKey = `${expectedKind === "pdf" ? "epaper" : "news"}/${yyyy}/${mm}/${check.uuidFilename}`;

    const receipt = await storage.putObject(storageKey, bytes);

    const altTextRaw = formData.get("altText");
    const captionRaw = formData.get("caption");
    const creditRaw = formData.get("attribution");
    const altText =
      typeof altTextRaw === "string" && altTextRaw.trim()
        ? altTextRaw.trim()
        : fileEntry.name;

    const backend = getProtectedBackend(deps);
    const saved = await backend.createMedia(
      {
        filename: check.uuidFilename,
        publicUrl: receipt.publicUrl,
        storageKey: receipt.storageKey,
        assetKind: check.assetKind,
        mimeType: check.detectedMime,
        sizeBytes: check.sizeBytes,
        width: check.width,
        height: check.height,
        checksumSha256: check.checksumSha256,
        altText,
        caption: typeof captionRaw === "string" ? captionRaw.trim() : "",
        attribution: typeof creditRaw === "string" ? creditRaw.trim() : "",
        isSample: false,
      },
      actor,
    );

    return apiOk(
      {
        ...saved,
        persistedToDisk: receipt.persistedToDisk,
      },
      201,
    );
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleMediaItemGet(
  request: Request,
  id: string,
  deps: CmsApiDeps = {},
) {
  try {
    const { user } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "media:view");
    const backend = getProtectedBackend(deps);
    const item = await backend.getMediaById(id);
    if (!item) throw new ApiDomainError(404, "NOT_FOUND", "मीडिया फ़ाइल नहीं मिली।");
    return apiOk(item);
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleMediaItemPatch(
  request: Request,
  id: string,
  deps: CmsApiDeps = {},
) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "media:manage");

    const backend = getProtectedBackend(deps);
    const existing = await backend.getMediaById(id);
    if (!existing) throw new ApiDomainError(404, "NOT_FOUND", "मीडिया फ़ाइल नहीं मिली।");

    const canManageAny = userHasPermission(user, "news:edit_any");
    if (!canManageAny && existing.uploadedBy && existing.uploadedBy !== user.id) {
      throw new ApiDomainError(
        403,
        "OWNERSHIP_REQUIRED",
        "आप केवल अपनी अपलोड की गई मीडिया फ़ाइल का मेटाडेटा बदल सकते हैं।",
      );
    }

    const body = await parseJsonBody(request);
    const b = (typeof body === "object" && body !== null ? body : {}) as Record<
      string,
      unknown
    >;

    const updated = await backend.updateMedia(
      id,
      {
        altText: typeof b.altText === "string" ? b.altText.trim().slice(0, 255) : undefined,
        caption: typeof b.caption === "string" ? b.caption.trim().slice(0, 500) : undefined,
        attribution:
          typeof b.attribution === "string" ? b.attribution.trim().slice(0, 160) : undefined,
      },
      actor,
    );
    return apiOk(updated);
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleMediaItemDelete(
  request: Request,
  id: string,
  deps: CmsApiDeps = {},
) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "media:manage");

    const backend = getProtectedBackend(deps);
    const existing = await backend.getMediaById(id);
    if (!existing) throw new ApiDomainError(404, "NOT_FOUND", "मीडिया फ़ाइल नहीं मिली।");

    const canManageAny = userHasPermission(user, "news:edit_any");
    if (!canManageAny && existing.uploadedBy && existing.uploadedBy !== user.id) {
      throw new ApiDomainError(
        403,
        "OWNERSHIP_REQUIRED",
        "आप केवल अपनी अपलोड की गई मीडिया फ़ाइल हटा सकते हैं।",
      );
    }

    await backend.deleteMedia(id, actor);
    if (existing.storageKey) {
      const storage = getStorageProvider(deps);
      if (storage.isConfigured()) {
        await storage.deleteObject(existing.storageKey);
      }
    }
    return apiOk({ id, deleted: true });
  } catch (error) {
    return handleApiFailure(error);
  }
}
