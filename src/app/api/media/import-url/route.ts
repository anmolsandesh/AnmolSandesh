import {
  assertCsrfOrigin,
  getProtectedBackend,
  parseJsonBody,
  requireAuthenticatedCmsActor,
} from "@/lib/api/context";
import { getNextCmsDeps } from "@/lib/api/next-deps";
import { ApiDomainError, apiOk, handleApiFailure } from "@/lib/api/response";
import { requirePermission } from "@/lib/auth/rbac";
import { mirrorRemoteImageToLocalStorage } from "@/lib/storage/mirror-image";

export async function POST(request: Request) {
  try {
    assertCsrfOrigin(request);
    const deps = await getNextCmsDeps();
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "media:manage");

    const rawBody = await parseJsonBody(request);
    const body =
      rawBody && typeof rawBody === "object"
        ? (rawBody as { url?: unknown; altText?: unknown })
        : {};
    const remoteUrl = typeof body.url === "string" ? body.url.trim() : "";
    const altText =
      typeof body.altText === "string" && body.altText.trim()
        ? body.altText.trim()
        : "अनमोल संदेश समाचार चित्र";

    if (!remoteUrl) {
      throw new ApiDomainError(400, "VALIDATION_ERROR", "चित्र का URL आवश्यक है।");
    }

    const mirrored = await mirrorRemoteImageToLocalStorage({
      remoteUrl,
      altText,
      actor,
      cmsBackend: getProtectedBackend(deps),
    });

    if (!mirrored) {
      throw new ApiDomainError(
        422,
        "MIRROR_FAILED",
        "बाहरी चित्र अनमोल संदेश सर्वर पर डाउनलोड नहीं हो सका। कृपया स्थानीय डिवाइस से थंबनेल अपलोड करें।",
      );
    }

    return apiOk(mirrored, 201);
  } catch (error) {
    return handleApiFailure(error);
  }
}
