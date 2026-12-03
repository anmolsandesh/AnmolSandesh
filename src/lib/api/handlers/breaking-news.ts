import { getDatabaseRuntimeConfig } from "@/db/config";
import { requirePermission, userHasAnyPermission } from "@/lib/auth/rbac";
import { validateBreakingNewsPayload } from "@/lib/validation/cms";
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

export async function handleBreakingNewsGet(request: Request, deps: CmsApiDeps = {}) {
  try {
    const url = new URL(request.url);
    const isCms = url.searchParams.get("scope") === "cms";

    if (isCms) {
      const { user } = await requireAuthenticatedCmsActor(request, deps);
      if (!userHasAnyPermission(user, ["breaking:manage", "news:view"])) {
        throw new ApiDomainError(403, "FORBIDDEN", "ब्रेकिंग न्यूज़ सूची देखने की अनुमति नहीं है।");
      }
      const backend = getProtectedBackend(deps);
      return apiOk(
        await backend.queryBreakingNews({ publicOnly: false, includeSample: true }),
      );
    }

    const includeSample = getDatabaseRuntimeConfig().includeSampleContent;
    const backend = getPublicBackend(deps);
    const activeItems = await backend.queryBreakingNews({
      publicOnly: true,
      includeSample,
    });
    return apiOk(activeItems, 200, {
      "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
    });
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleBreakingNewsPost(request: Request, deps: CmsApiDeps = {}) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "breaking:manage");

    const body = await parseJsonBody(request);
    const validation = validateBreakingNewsPayload(body, false);
    if (!validation.ok) {
      throw new ApiDomainError(422, "VALIDATION_ERROR", validation.message, validation.details);
    }

    const d = validation.data;
    const backend = getProtectedBackend(deps);
    const created = await backend.createBreakingNews(
      {
        headline: d.headline!,
        href: d.href ?? "/news",
        categoryLabel: d.categoryLabel ?? "देश",
        priority: d.priority ?? "normal",
        sortOrder: d.sortOrder ?? 1,
        isActive: d.isActive ?? true,
        startsAt: d.startsAt,
        endsAt: d.endsAt,
      },
      actor,
    );

    await safeRevalidateTags(["breaking-news"]);
    return apiOk(created, 201);
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleBreakingNewsPatch(
  request: Request,
  id: string,
  deps: CmsApiDeps = {},
) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "breaking:manage");

    const body = await parseJsonBody(request);
    const validation = validateBreakingNewsPayload(body, true);
    if (!validation.ok) {
      throw new ApiDomainError(422, "VALIDATION_ERROR", validation.message, validation.details);
    }

    const backend = getProtectedBackend(deps);
    const updated = await backend.updateBreakingNews(id, validation.data, actor);
    await safeRevalidateTags(["breaking-news"]);
    return apiOk(updated);
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleBreakingNewsDelete(
  request: Request,
  id: string,
  deps: CmsApiDeps = {},
) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "breaking:manage");

    const backend = getProtectedBackend(deps);
    await backend.deleteBreakingNews(id, actor);
    await safeRevalidateTags(["breaking-news"]);
    return apiOk({ id, deleted: true });
  } catch (error) {
    return handleApiFailure(error);
  }
}
