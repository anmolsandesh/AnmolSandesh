import { requirePermission } from "@/lib/auth/rbac";
import { isValidSafeUrlOrPath } from "@/lib/validation/cms";
import type { SiteSettingsDraft } from "@/types/admin";
import {
  assertCsrfOrigin,
  getProtectedBackend,
  getPublicBackend,
  parseJsonBody,
  requireAuthenticatedCmsActor,
  type CmsApiDeps,
} from "../context";
import {
  ApiDomainError,
  apiOk,
  handleApiFailure,
  safeRevalidateTags,
} from "../response";

export async function handleSettingsGet(request: Request, deps: CmsApiDeps = {}) {
  try {
    const url = new URL(request.url);
    const isCms = url.searchParams.get("scope") === "cms";

    if (isCms) {
      const { user } = await requireAuthenticatedCmsActor(request, deps);
      requirePermission(user, "settings:manage");
      const backend = getProtectedBackend(deps);
      return apiOk(await backend.getSettings());
    }

    // Public settings endpoint exposes strictly safe public brand & SEO fields
    const backend = getPublicBackend(deps);
    const full = await backend.getSettings();
    return apiOk(
      {
        siteName: full.siteName,
        englishName: full.englishName,
        tagline: full.tagline,
        logoLabel: full.logoLabel,
        description: full.description,
        defaultSeoTitle: full.defaultSeoTitle,
        defaultSeoDescription: full.defaultSeoDescription,
        socialLinks: full.socialLinks,
      },
      200,
      { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" },
    );
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleSettingsPatch(request: Request, deps: CmsApiDeps = {}) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "settings:manage");

    const body = (await parseJsonBody(request)) as Record<string, unknown>;
    if (typeof body !== "object" || body === null) {
      throw new ApiDomainError(422, "VALIDATION_ERROR", "अमान्य सेटिंग्स डेटा।");
    }

    // Strict allowlist matching SiteSettingsDraft only
    const patch: Partial<SiteSettingsDraft> = {};
    if (typeof body.siteName === "string" && body.siteName.trim()) {
      patch.siteName = body.siteName.trim().slice(0, 160);
    }
    if (typeof body.englishName === "string" && body.englishName.trim()) {
      patch.englishName = body.englishName.trim().slice(0, 160);
    }
    if (typeof body.tagline === "string" && body.tagline.trim()) {
      patch.tagline = body.tagline.trim().slice(0, 255);
    }
    if (typeof body.logoLabel === "string" && body.logoLabel.trim()) {
      patch.logoLabel = body.logoLabel.trim().slice(0, 16);
    }
    if (typeof body.description === "string" && body.description.trim()) {
      patch.description = body.description.trim().slice(0, 500);
    }
    if (typeof body.contactEmail === "string" && body.contactEmail.includes("@")) {
      patch.contactEmail = body.contactEmail.trim().slice(0, 191);
    }
    if (typeof body.contactPhone === "string" && body.contactPhone.trim()) {
      patch.contactPhone = body.contactPhone.trim().slice(0, 60);
    }
    if (typeof body.officeAddress === "string" && body.officeAddress.trim()) {
      patch.officeAddress = body.officeAddress.trim().slice(0, 300);
    }
    if (typeof body.defaultSeoTitle === "string" && body.defaultSeoTitle.trim()) {
      patch.defaultSeoTitle = body.defaultSeoTitle.trim().slice(0, 180);
    }
    if (typeof body.defaultSeoDescription === "string" && body.defaultSeoDescription.trim()) {
      patch.defaultSeoDescription = body.defaultSeoDescription.trim().slice(0, 320);
    }
    if (typeof body.editorialDeskName === "string" && body.editorialDeskName.trim()) {
      patch.editorialDeskName = body.editorialDeskName.trim().slice(0, 160);
    }
    if (typeof body.editorialEmail === "string" && body.editorialEmail.includes("@")) {
      patch.editorialEmail = body.editorialEmail.trim().slice(0, 191);
    }

    if (typeof body.socialLinks === "object" && body.socialLinks !== null) {
      const s = body.socialLinks as Record<string, unknown>;
      const partialSocial: Partial<SiteSettingsDraft["socialLinks"]> = {};
      for (const k of ["youtube", "twitter", "facebook", "instagram", "whatsapp"] as const) {
        if (isValidSafeUrlOrPath(s[k])) {
          partialSocial[k] = String(s[k]).trim();
        }
      }
      if (Object.keys(partialSocial).length > 0) {
        const backend = getProtectedBackend(deps);
        const cur = await backend.getSettings();
        patch.socialLinks = { ...cur.socialLinks, ...partialSocial };
      }
    }

    const backend = getProtectedBackend(deps);
    const updated = await backend.updateSettings(patch, actor);
    await safeRevalidateTags(["settings"]);
    return apiOk(updated);
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleActivityGet(request: Request, deps: CmsApiDeps = {}) {
  try {
    const { user } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "activity:view");

    const url = new URL(request.url);
    const rawLimit = Number.parseInt(url.searchParams.get("limit") ?? "100", 10);
    const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(rawLimit, 200) : 100;

    const backend = getProtectedBackend(deps);
    return apiOk(await backend.listActivityLogs(limit));
  } catch (error) {
    return handleApiFailure(error);
  }
}
