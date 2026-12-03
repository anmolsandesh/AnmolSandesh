import { requirePermission } from "@/lib/auth/rbac";
import {
  validateCategoryPayload,
  validateSubcategoryPayload,
} from "@/lib/validation/cms";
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

export async function handleCategoriesGet(request: Request, deps: CmsApiDeps = {}) {
  try {
    const url = new URL(request.url);
    const includeDisabled = url.searchParams.get("includeDisabled") === "true";

    if (includeDisabled || url.searchParams.get("scope") === "cms") {
      const { user } = await requireAuthenticatedCmsActor(request, deps);
      requirePermission(user, "news:view");
      const backend = getProtectedBackend(deps);
      return apiOk(await backend.listCategories(true));
    }

    const backend = getPublicBackend(deps);
    return apiOk(await backend.listCategories(false), 200, {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    });
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleCategoriesPost(request: Request, deps: CmsApiDeps = {}) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "categories:manage");

    const body = await parseJsonBody(request);
    const validation = validateCategoryPayload(body, false);
    if (!validation.ok) {
      throw new ApiDomainError(422, "VALIDATION_ERROR", validation.message, validation.details);
    }

    const backend = getProtectedBackend(deps);
    const created = await backend.createCategory(
      {
        slug: validation.data.slug!,
        name: validation.data.name!,
        description:
          validation.data.description ?? `${validation.data.name!} समाचार श्रेणी`,
        imageUrl: validation.data.imageUrl,
        displayOrder: validation.data.displayOrder ?? 10,
        isEnabled: validation.data.isEnabled ?? true,
      },
      actor,
    );

    await safeRevalidateTags(["categories"]);
    return apiOk(created, 201);
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleCategoryItemGet(
  request: Request,
  idOrSlug: string,
  deps: CmsApiDeps = {},
) {
  try {
    const url = new URL(request.url);
    const isCms = url.searchParams.get("scope") === "cms";
    const backend = isCms
      ? ((await requireAuthenticatedCmsActor(request, deps)),
        getProtectedBackend(deps))
      : getPublicBackend(deps);

    const cat = await backend.getCategoryByIdOrSlug(idOrSlug);
    if (!cat || (!isCms && cat.isEnabled === false)) {
      throw new ApiDomainError(404, "NOT_FOUND", "श्रेणी नहीं मिली।");
    }
    return apiOk(cat);
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleCategoryItemPatch(
  request: Request,
  idOrSlug: string,
  deps: CmsApiDeps = {},
) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "categories:manage");

    const body = await parseJsonBody(request);
    const validation = validateCategoryPayload(body, true);
    if (!validation.ok) {
      throw new ApiDomainError(422, "VALIDATION_ERROR", validation.message, validation.details);
    }

    const backend = getProtectedBackend(deps);
    const updated = await backend.updateCategory(idOrSlug, validation.data, actor);
    await safeRevalidateTags(["categories", `category:${updated.slug}`]);
    return apiOk(updated);
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleCategoryItemDelete(
  request: Request,
  idOrSlug: string,
  deps: CmsApiDeps = {},
) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "categories:manage");

    const backend = getProtectedBackend(deps);
    await backend.deleteCategory(idOrSlug, actor);
    await safeRevalidateTags(["categories"]);
    return apiOk({ idOrSlug, deleted: true });
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleSubcategoriesGet(
  request: Request,
  categoryIdOrSlug: string,
  deps: CmsApiDeps = {},
) {
  try {
    const url = new URL(request.url);
    const isCms = url.searchParams.get("scope") === "cms";
    const backend = isCms
      ? ((await requireAuthenticatedCmsActor(request, deps)), getProtectedBackend(deps))
      : getPublicBackend(deps);

    const list = await backend.listSubcategories(categoryIdOrSlug);
    return apiOk(isCms ? list : list.filter((s) => s.isEnabled));
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleSubcategoriesPost(
  request: Request,
  categoryIdOrSlug: string,
  deps: CmsApiDeps = {},
) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "categories:manage");

    const body = await parseJsonBody(request);
    const validation = validateSubcategoryPayload(body, false);
    if (!validation.ok) {
      throw new ApiDomainError(422, "VALIDATION_ERROR", validation.message, validation.details);
    }

    const backend = getProtectedBackend(deps);
    const created = await backend.createSubcategory(
      categoryIdOrSlug,
      {
        slug: validation.data.slug!,
        name: validation.data.name!,
        kind: validation.data.kind ?? "topic",
        sortOrder: validation.data.sortOrder ?? 0,
        isEnabled: validation.data.isEnabled ?? true,
      },
      actor,
    );
    await safeRevalidateTags(["categories"]);
    return apiOk(created, 201);
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleSubcategoryPatch(
  request: Request,
  categoryIdOrSlug: string,
  subId: string,
  deps: CmsApiDeps = {},
) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "categories:manage");

    const body = await parseJsonBody(request);
    const validation = validateSubcategoryPayload(body, true);
    if (!validation.ok) {
      throw new ApiDomainError(422, "VALIDATION_ERROR", validation.message, validation.details);
    }

    const backend = getProtectedBackend(deps);
    const updated = await backend.updateSubcategory(
      categoryIdOrSlug,
      subId,
      validation.data,
      actor,
    );
    await safeRevalidateTags(["categories"]);
    return apiOk(updated);
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleSubcategoryDelete(
  request: Request,
  categoryIdOrSlug: string,
  subId: string,
  deps: CmsApiDeps = {},
) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "categories:manage");

    const backend = getProtectedBackend(deps);
    await backend.deleteSubcategory(categoryIdOrSlug, subId, actor);
    await safeRevalidateTags(["categories"]);
    return apiOk({ id: subId, deleted: true });
  } catch (error) {
    return handleApiFailure(error);
  }
}
