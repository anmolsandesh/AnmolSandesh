import { toSafeSlug } from "@/db/utils";
import { getDatabaseRuntimeConfig } from "@/db/config";
import {
  assertArticleEditAccess,
  assertWorkflowTransitionAccess,
  requirePermission,
  userHasPermission,
} from "@/lib/auth/rbac";
import {
  parseNewsListQuery,
  validateNewsCreatePayload,
  validateNewsPatchPayload,
} from "@/lib/validation/cms";
import type { ArticleWorkflowStatus } from "@/types/news";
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
  apiPaginated,
  buildPaginationMeta,
  handleApiFailure,
  safeRevalidateTags,
} from "../response";

export type NewsWorkflowAction =
  | "submit"
  | "review"
  | "approve"
  | "publish"
  | "unpublish"
  | "reject"
  | "archive"
  | "assign";

const WORKFLOW_ACTIONS = new Set<NewsWorkflowAction>([
  "submit",
  "review",
  "approve",
  "publish",
  "unpublish",
  "reject",
  "archive",
  "assign",
]);

export async function handleNewsGet(request: Request, deps: CmsApiDeps = {}) {
  try {
    const url = new URL(request.url);
    const query = parseNewsListQuery(url.searchParams);
    const includeSample = getDatabaseRuntimeConfig().includeSampleContent;

    if (query.scope === "cms") {
      const { user } = await requireAuthenticatedCmsActor(request, deps);
      requirePermission(user, "news:view");

      const backend = getProtectedBackend(deps);
      const canSeeAll = userHasPermission(user, "news:edit_any");
      const mineOnly = url.searchParams.get("mine") === "1";
      const canSeePublished = !mineOnly && user.role === "reporter";

      const result = await backend.queryNews({
        page: query.page,
        limit: query.limit,
        q: query.q || undefined,
        categorySlug: query.category || undefined,
        subcategory: query.subcategory || undefined,
        status: query.status,
        author: query.author || undefined,
        createdBy: mineOnly ? user.id : query.createdBy || undefined,
        dateFrom: query.dateFrom,
        dateTo: query.dateTo,
        sort: query.sort,
        publicOnly: false,
        includeSample: true,
        restrictToCreatorId: canSeeAll ? undefined : user.id,
        includePublishedForReporter: canSeePublished,
      });

      return apiPaginated(
        result.items,
        buildPaginationMeta(query.page, query.limit, result.totalItems),
      );
    }

    const backend = getPublicBackend(deps);
    const result = await backend.queryNews({
      page: query.page,
      limit: query.limit,
      q: query.q || undefined,
      categorySlug: query.category || undefined,
      subcategory: query.subcategory || undefined,
      author: query.author || undefined,
      dateFrom: query.dateFrom,
      dateTo: query.dateTo,
      sort: query.sort === "views_desc" ? "views_desc" : query.sort,
      publicOnly: true,
      includeSample,
    });

    return apiPaginated(
      result.items,
      buildPaginationMeta(query.page, query.limit, result.totalItems),
      { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" },
    );
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleNewsPost(request: Request, deps: CmsApiDeps = {}) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "news:create");

    const body = await parseJsonBody(request);
    const validation = validateNewsCreatePayload(body);
    if (!validation.ok) {
      throw new ApiDomainError(422, "VALIDATION_ERROR", validation.message, validation.details);
    }

    const data = validation.data;
    const canSetPlacementFlags = userHasPermission(user, "news:publish");
    const resolvedSlug = data.slug ?? toSafeSlug(data.title, "news");
    const backend = getProtectedBackend(deps);

    const created = await backend.createNews(
      {
        ...data,
        isLead: canSetPlacementFlags ? data.isLead : false,
        isTopStory: canSetPlacementFlags ? data.isTopStory : false,
        isBreaking: canSetPlacementFlags ? data.isBreaking : false,
        isTrending: canSetPlacementFlags ? data.isTrending : false,
        slug: resolvedSlug,
        author: data.author ?? user.name,
        readTimeMinutes:
          data.readTimeMinutes ?? Math.max(1, Math.ceil(data.content.join(" ").split(/\s+/).length / 180)),
      },
      actor,
    );

    return apiOk(created, 201);
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleNewsItemGet(
  request: Request,
  idOrSlug: string,
  deps: CmsApiDeps = {},
) {
  try {
    const url = new URL(request.url);
    const isCms = url.searchParams.get("scope") === "cms";
    const includeSample = getDatabaseRuntimeConfig().includeSampleContent;

    if (isCms) {
      const { user } = await requireAuthenticatedCmsActor(request, deps);
      requirePermission(user, "news:view");
      const backend = getProtectedBackend(deps);
      const article = await backend.getNewsByIdOrSlug(idOrSlug);
      if (!article) {
        throw new ApiDomainError(404, "NOT_FOUND", "समाचार लेख नहीं मिला।");
      }
      const canSeeAny = userHasPermission(user, "news:edit_any");
      if (!canSeeAny && article.createdBy !== user.id && article.status !== "published") {
        throw new ApiDomainError(403, "FORBIDDEN", "आपको इस ड्राफ्ट को देखने का अधिकार नहीं है।");
      }
      if (user.role === "content_writer" && article.createdBy !== user.id) {
        throw new ApiDomainError(403, "FORBIDDEN", "केवल स्वयं के लेख देख सकते हैं।");
      }
      return apiOk(article);
    }

    const backend = getPublicBackend(deps);
    const article = await backend.getNewsByIdOrSlug(idOrSlug);
    if (
      !article ||
      (article.status ?? "published") !== "published" ||
      (!includeSample && article.isSample)
    ) {
      throw new ApiDomainError(404, "NOT_FOUND", "समाचार लेख उपलब्ध नहीं है।");
    }

    return apiOk(article, 200, {
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
    });
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleNewsItemPatch(
  request: Request,
  id: string,
  deps: CmsApiDeps = {},
) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    const backend = getProtectedBackend(deps);

    const existing = await backend.getNewsByIdOrSlug(id);
    if (!existing) {
      throw new ApiDomainError(404, "NOT_FOUND", "समाचार लेख नहीं मिला।");
    }

    assertArticleEditAccess(user, {
      createdBy: existing.createdBy ?? "",
      status: existing.status ?? "draft",
    });

    const body = await parseJsonBody(request);
    const validation = validateNewsPatchPayload(body);
    if (!validation.ok) {
      throw new ApiDomainError(422, "VALIDATION_ERROR", validation.message, validation.details);
    }

    const patchData = { ...validation.data };
    if (!userHasPermission(user, "news:publish")) {
      delete patchData.isLead;
      delete patchData.isTopStory;
      delete patchData.isBreaking;
      delete patchData.isTrending;
    }

    const updated = await backend.updateNews(existing.id, patchData, actor);
    await safeRevalidateTags(["news", `category:${updated.categorySlug}`]);
    return apiOk(updated);
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleNewsItemDelete(
  request: Request,
  id: string,
  deps: CmsApiDeps = {},
) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    const backend = getProtectedBackend(deps);

    const existing = await backend.getNewsByIdOrSlug(id);
    if (!existing) {
      throw new ApiDomainError(404, "NOT_FOUND", "समाचार लेख नहीं मिला।");
    }

    const canArchiveAny = userHasPermission(user, "news:archive");
    const canDeleteOwnDraft =
      userHasPermission(user, "news:edit_own") &&
      existing.createdBy === user.id &&
      (existing.status ?? "draft") === "draft";

    if (!canArchiveAny && !canDeleteOwnDraft) {
      throw new ApiDomainError(
        403,
        "FORBIDDEN",
        "आपको इस लेख को हटाने या संग्रहीत करने का अधिकार नहीं है।",
      );
    }

    await backend.softDeleteNews(existing.id, actor);
    await safeRevalidateTags(["news", `category:${existing.categorySlug}`]);
    return apiOk({ id: existing.id, deleted: true });
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleNewsWorkflowAction(
  request: Request,
  id: string,
  action: string,
  deps: CmsApiDeps = {},
) {
  try {
    assertCsrfOrigin(request);
    if (!WORKFLOW_ACTIONS.has(action as NewsWorkflowAction)) {
      throw new ApiDomainError(404, "UNKNOWN_WORKFLOW_ACTION", "अमान्य संपादकीय कार्य।");
    }

    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    const backend = getProtectedBackend(deps);

    const existing = await backend.getNewsByIdOrSlug(id);
    if (!existing) {
      throw new ApiDomainError(404, "NOT_FOUND", "समाचार लेख नहीं मिला।");
    }

    const rawBody = await request.json().catch(() => ({}));
    const b = (typeof rawBody === "object" && rawBody !== null ? rawBody : {}) as Record<
      string,
      unknown
    >;
    const reason = typeof b.reason === "string" ? b.reason.trim() : undefined;
    const scheduledFor =
      typeof b.scheduledFor === "string" ? b.scheduledFor.trim() : undefined;
    const currentStatus: ArticleWorkflowStatus = existing.status ?? "draft";

    let targetStatus: ArticleWorkflowStatus;
    switch (action as NewsWorkflowAction) {
      case "submit":
        if (
          !userHasPermission(user, "news:edit_any") &&
          existing.createdBy !== user.id
        ) {
          throw new ApiDomainError(
            403,
            "OWNERSHIP_REQUIRED",
            "आप केवल अपने स्वयं के लेख अनुमोदन हेतु भेज सकते हैं।",
          );
        }
        if (currentStatus !== "draft" && currentStatus !== "revision_requested") {
          throw new ApiDomainError(
            409,
            "INVALID_WORKFLOW_TRANSITION",
            "केवल Draft या Revision Requested लेख ही प्रस्तुत किए जा सकते हैं।",
          );
        }
        targetStatus = "submitted";
        break;
      case "review":
        targetStatus =
          b.decision === "revision_requested" ? "revision_requested" : "in_review";
        break;
      case "approve":
        targetStatus = "approved";
        break;
      case "publish":
        if (b.mode === "schedule" || scheduledFor) {
          if (!scheduledFor || Number.isNaN(new Date(scheduledFor).getTime())) {
            throw new ApiDomainError(
              422,
              "VALIDATION_ERROR",
              "शेड्यूल प्रकाशन के लिए मान्य भविष्य की तिथि आवश्यक है।",
            );
          }
          if (new Date(scheduledFor).getTime() <= Date.now()) {
            throw new ApiDomainError(
              422,
              "VALIDATION_ERROR",
              "शेड्यूल समय वर्तमान समय के बाद का होना चाहिए।",
            );
          }
          targetStatus = "scheduled";
        } else {
          targetStatus = "published";
        }
        break;
      case "unpublish":
        requirePermission(user, "news:publish");
        if (currentStatus !== "published" && currentStatus !== "scheduled") {
          throw new ApiDomainError(
            409,
            "INVALID_WORKFLOW_TRANSITION",
            "केवल प्रकाशित या शेड्यूल्ड लेख ही अप्रकाशित किए जा सकते हैं।",
          );
        }
        targetStatus = b.targetStatus === "approved" ? "approved" : "draft";
        break;
      case "reject":
        targetStatus = "rejected";
        break;
      case "archive":
        targetStatus = "archived";
        break;
      case "assign": {
        requirePermission(user, "news:review");
        const reviewerId =
          typeof b.reviewerId === "string" && b.reviewerId.trim()
            ? b.reviewerId.trim()
            : null;
        if (backend.assignNewsReviewer) {
          const reassigned = await backend.assignNewsReviewer(
            existing.id,
            reviewerId,
            reason,
            actor,
          );
          return apiOk(reassigned);
        }
        return apiOk(existing);
      }
    }

    assertWorkflowTransitionAccess(user, currentStatus, targetStatus, reason);

    const updated = await backend.transitionNewsStatus(
      existing.id,
      targetStatus,
      { reason, scheduledFor },
      actor,
    );
    await safeRevalidateTags(["news", `category:${updated.categorySlug}`]);
    return apiOk(updated);
  } catch (error) {
    return handleApiFailure(error);
  }
}
