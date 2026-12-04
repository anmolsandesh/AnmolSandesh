import crypto from "node:crypto";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  like,
  lte,
  notLike,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import type { AppDatabase } from "@/db";
import {
  activityLogs,
  articleAuthors,
  articleCategories,
  articleImages,
  articleRevisions,
  articleSources,
  articles,
  articleStatusHistory,
  articleTags,
  breakingNews,
  breakingNewsSchedule,
  categories,
  editorialReviews,
  epaperEditions,
  epaperPages,
  epaperPublicationHistory,
  mediaAssets,
  scheduledPublications,
  siteSettings,
  subcategories,
  tags,
  users,
} from "@/db/schema";
import { formatHindiRelativeOrDate, stableUuid, toSafeSlug } from "@/db/utils";
import { INITIAL_SITE_SETTINGS } from "@/data/admin-mock";
import { ApiDomainError } from "@/lib/api/response";
import { formatEditionDateHindi } from "@/lib/epaper-service";
import type { AdminActivityEvent, SiteSettingsDraft } from "@/types/admin";
import type {
  ArticleWorkflowStatus,
  BreakingNewsItem,
  CategoryConfig,
  EPaperEdition,
  EPaperPage,
  NewsArticle,
  SocialEmbedItem,
  SocialEmbedPlatform,
} from "@/types/news";
import type {
  ActorContext,
  AuditEntryInput,
  BreakingQueryOptions,
  CmsBackend,
  EpaperQueryOptions,
  ExtendedMediaItem,
  MediaCreateParams,
  MediaQueryOptions,
  NewsCreateParams,
  NewsQueryOptions,
  PaginatedResult,
  SubcategoryDTO,
} from "../cms-backend";

function formatBytesLabel(bytes: number): string {
  if (bytes <= 0) return "स्थानीय संपत्ति";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function mapMediaRow(row: typeof mediaAssets.$inferSelect): ExtendedMediaItem {
  const assetKind: "image" | "graphic" | "pdf" =
    row.assetKind === "pdf"
      ? "pdf"
      : row.assetKind === "graphic"
        ? "graphic"
        : "image";
  return {
    id: row.id,
    filename: row.fileName,
    url: row.publicUrl,
    mediaType: assetKind,
    assetKind,
    storageKey: row.storageKey,
    checksumSha256: row.checksumSha256,
    sizeBytes: row.sizeBytes,
    mimeType: row.mimeType,
    width: row.width ?? undefined,
    height: row.height ?? undefined,
    dimensions:
      row.width && row.height
        ? `${row.width} × ${row.height}`
        : assetKind === "pdf"
          ? "PDF दस्तावेज़"
          : "अपलोडेड मीडिया",
    sizeLabel: formatBytesLabel(row.sizeBytes),
    altText: row.altText,
    caption: row.caption ?? "",
    attribution: row.credit ?? "",
    uploadedBy: row.uploadedBy,
    uploadedAtLabel: formatHindiRelativeOrDate(row.createdAt),
    isLocalPreviewOnly: row.isSample,
  };
}

export function createDrizzleCmsBackend(db: AppDatabase): CmsBackend {
  async function writeAuditTx(
    tx: Pick<AppDatabase, "insert">,
    entry: AuditEntryInput,
  ): Promise<void> {
    await tx.insert(activityLogs).values({
      id: crypto.randomUUID(),
      actorUserId: entry.actor.userId,
      actorName: entry.actor.name.slice(0, 120),
      actorRoleSlug: entry.actor.role,
      action: entry.action.slice(0, 120),
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      entityLabel: entry.entityLabel.slice(0, 255),
      status: entry.status,
      details: entry.details ? entry.details.slice(0, 500) : null,
      ipAddress: entry.actor.ipAddress ? entry.actor.ipAddress.slice(0, 45) : null,
      userAgent: entry.actor.userAgent ? entry.actor.userAgent.slice(0, 255) : null,
      createdAt: sql`CURRENT_TIMESTAMP(3)`,
    });
  }

  async function hydrateArticles(
    rows: Array<typeof articles.$inferSelect>,
  ): Promise<NewsArticle[]> {
    if (rows.length === 0) return [];
    const articleIds = rows.map((r) => r.id);
    const catIds = Array.from(new Set(rows.map((r) => r.primaryCategoryId)));
    const subIds = Array.from(
      new Set(rows.map((r) => r.primarySubcategoryId).filter((id): id is string => Boolean(id))),
    );
    const userIds = Array.from(
      new Set(
        rows
          .flatMap((r) => [r.createdBy, r.assignedReviewerId])
          .filter((id): id is string => Boolean(id)),
      ),
    );

    const [catRows, subRows, authorRows, tagJoinRows, sourceRows, imageRows, userRows] = await Promise.all([
      db.select().from(categories).where(inArray(categories.id, catIds)),
      subIds.length > 0
        ? db.select().from(subcategories).where(inArray(subcategories.id, subIds))
        : Promise.resolve([]),
      db.select().from(articleAuthors).where(inArray(articleAuthors.articleId, articleIds)),
      db
        .select({ articleId: articleTags.articleId, tagName: tags.name })
        .from(articleTags)
        .innerJoin(tags, eq(articleTags.tagId, tags.id))
        .where(inArray(articleTags.articleId, articleIds)),
      db.select().from(articleSources).where(inArray(articleSources.articleId, articleIds)),
      db
        .select()
        .from(articleImages)
        .where(
          and(
            inArray(articleImages.articleId, articleIds),
            eq(articleImages.usageType, "gallery"),
          ),
        )
        .orderBy(asc(articleImages.sortOrder)),
      userIds.length > 0
        ? db
            .select({ id: users.id, name: users.name, email: users.email })
            .from(users)
            .where(inArray(users.id, userIds))
        : Promise.resolve([]),
    ]);

    const catById = new Map(catRows.map((c) => [c.id, c]));
    const subById = new Map(subRows.map((s) => [s.id, s]));
    const sourceByArticleId = new Map<string, (typeof sourceRows)[number]>();
    const socialEmbedsByArticleId = new Map<string, SocialEmbedItem[]>();
    for (const s of sourceRows) {
      if (s.sourceName.startsWith("social_embed:") && s.sourceUrl) {
        const platform = s.sourceName.slice("social_embed:".length) as SocialEmbedPlatform;
        const list = socialEmbedsByArticleId.get(s.articleId) ?? [];
        list.push({
          platform: platform || "other",
          url: s.sourceUrl,
          caption: s.attributionText ?? undefined,
        });
        socialEmbedsByArticleId.set(s.articleId, list);
      } else if (!s.sourceName.startsWith("imported_ref:") && !sourceByArticleId.has(s.articleId)) {
        sourceByArticleId.set(s.articleId, s);
      }
    }
    const userById = new Map(userRows.map((u) => [u.id, u]));
    const authorByArticleId = new Map<string, string>();
    for (const a of authorRows) {
      if (!authorByArticleId.has(a.articleId) || a.sortOrder === 0) {
        authorByArticleId.set(a.articleId, a.bylineName);
      }
    }
    const tagsByArticleId = new Map<string, string[]>();
    for (const tj of tagJoinRows) {
      const list = tagsByArticleId.get(tj.articleId) ?? [];
      list.push(tj.tagName);
      tagsByArticleId.set(tj.articleId, list);
    }
    const galleryByArticleId = new Map<string, string[]>();
    for (const img of imageRows) {
      const list = galleryByArticleId.get(img.articleId) ?? [];
      list.push(img.imageUrl);
      galleryByArticleId.set(img.articleId, list);
    }

    return rows.map((row): NewsArticle => {
      const cat = catById.get(row.primaryCategoryId);
      const sub = row.primarySubcategoryId ? subById.get(row.primarySubcategoryId) : undefined;
      const src = sourceByArticleId.get(row.id);
      const creator = userById.get(row.createdBy);
      const reviewer = row.assignedReviewerId ? userById.get(row.assignedReviewerId) : undefined;
      const pubDate = row.publishedAt ?? row.createdAt;
      const sourceType: NewsArticle["sourceType"] =
        row.sourceType === "sample" ||
        row.sourceType === "editorial" ||
        row.sourceType === "rss" ||
        row.sourceType === "ai"
          ? row.sourceType
          : "editorial";

      return {
        id: row.id,
        slug: row.slug,
        title: row.title,
        subheadline: row.subheadline ?? undefined,
        summary: row.summary,
        content: row.contentBlocksJson,
        categorySlug: cat?.slug ?? "desh",
        categoryName: cat?.nameHi ?? "देश",
        subcategory: sub?.nameHi ?? undefined,
        district: row.district ?? undefined,
        location: row.location ?? undefined,
        imageUrl: row.featuredImageUrl ?? "/images/news/lead-digital-india.svg",
        imageAlt: row.featuredImageAlt ?? row.title,
        imageCaption: row.featuredImageCaption ?? undefined,
        imageAttribution: row.featuredImageAttribution ?? undefined,
        additionalImages: galleryByArticleId.get(row.id),
        socialEmbeds: socialEmbedsByArticleId.get(row.id),
        publishedAt: pubDate.toISOString(),
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        publishedTimeLabel: formatHindiRelativeOrDate(pubDate),
        author: authorByArticleId.get(row.id) ?? creator?.name ?? "अनमोल संदेश डेस्क",
        authorEmail: creator?.email,
        createdBy: row.createdBy,
        sourceAttribution: src?.attributionText ?? undefined,
        sourceUrl: src?.sourceUrl ?? undefined,
        supportingNotes: row.supportingNotes ?? undefined,
        assignedReviewerId: row.assignedReviewerId ?? undefined,
        assignedReviewerName: reviewer?.name,
        seoTitle: row.seoTitle ?? undefined,
        seoDescription: row.seoDescription ?? undefined,
        status: row.workflowStatus,
        editorialFeedback: row.editorialFeedback ?? undefined,
        readTimeMinutes: row.readTimeMinutes,
        isLead: row.isLead,
        isTopStory: row.isTopStory,
        isBreaking: row.isBreaking,
        isTrending: row.isTrending,
        isSample: row.isSample,
        sourceType,
        tags: tagsByArticleId.get(row.id) ?? [],
      };
    });
  }

  async function hydrateEditions(
    edRows: Array<typeof epaperEditions.$inferSelect>,
  ): Promise<EPaperEdition[]> {
    if (edRows.length === 0) return [];
    const edIds = edRows.map((e) => e.id);
    const pageRows = await db
      .select()
      .from(epaperPages)
      .where(inArray(epaperPages.editionId, edIds))
      .orderBy(asc(epaperPages.pageNumber));

    const pagesByEdition = new Map<string, EPaperPage[]>();
    for (const p of pageRows) {
      const list = pagesByEdition.get(p.editionId) ?? [];
      list.push({
        id: p.id,
        pageNumber: p.pageNumber,
        title: p.title,
        sectionLabel: p.sectionLabel,
        imageUrl: p.imageUrl,
        thumbnailUrl: p.thumbnailUrl,
        width: p.width,
        height: p.height,
      });
      pagesByEdition.set(p.editionId, list);
    }

    return edRows.map((row) => {
      const pages = pagesByEdition.get(row.id) ?? [];
      return {
        id: row.id,
        publicationDate: row.publicationDate,
        editionName: row.editionName,
        editionNumber: row.editionNumber ?? undefined,
        cityEdition: row.cityEdition,
        dateLabel: row.dateLabel,
        pageCount: pages.length,
        coverUrl: row.coverUrl,
        pdfUrl: row.pdfUrl ?? undefined,
        allowDownload: row.allowDownload,
        status: row.status,
        pages,
        highlights: row.highlightsJson,
        editionsAvailable: row.editionsAvailableJson,
        isSample: row.isSample,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
    });
  }

  async function findCategoryRow(idOrSlug: string) {
    const [row] = await db
      .select()
      .from(categories)
      .where(
        and(
          or(eq(categories.id, idOrSlug), eq(categories.slug, idOrSlug)),
          isNull(categories.deletedAt),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  return {
    // -------------------------------------------------------------------------
    // A. NEWS MANAGEMENT
    // -------------------------------------------------------------------------
    async queryNews(options: NewsQueryOptions): Promise<PaginatedResult<NewsArticle>> {
      const conditions: SQL[] = [isNull(articles.deletedAt)];

      if (options.publicOnly) {
        conditions.push(eq(articles.workflowStatus, "published"));
        conditions.push(lte(articles.publishedAt, new Date()));
        if (!options.includeSample) {
          conditions.push(eq(articles.isSample, false));
        }
      } else {
        if (options.status) {
          conditions.push(eq(articles.workflowStatus, options.status));
        }
        if (options.restrictToCreatorId) {
          if (options.includePublishedForReporter) {
            conditions.push(
              or(
                eq(articles.createdBy, options.restrictToCreatorId),
                eq(articles.workflowStatus, "published"),
              )!,
            );
          } else {
            conditions.push(eq(articles.createdBy, options.restrictToCreatorId));
          }
        }
      }

      if (options.createdBy) {
        conditions.push(eq(articles.createdBy, options.createdBy));
      }
      if (options.categorySlug && options.categorySlug !== "all") {
        const cat = await findCategoryRow(options.categorySlug);
        if (!cat) return { items: [], totalItems: 0 };
        conditions.push(eq(articles.primaryCategoryId, cat.id));
      }
      if (options.subcategory) {
        const [subRow] = await db
          .select()
          .from(subcategories)
          .where(
            and(
              or(
                eq(subcategories.slug, options.subcategory),
                eq(subcategories.nameHi, options.subcategory),
              ),
              isNull(subcategories.deletedAt),
            ),
          )
          .limit(1);
        if (!subRow) return { items: [], totalItems: 0 };
        conditions.push(eq(articles.primarySubcategoryId, subRow.id));
      }
      if (options.q) {
        const pattern = `%${options.q}%`;
        conditions.push(
          or(like(articles.title, pattern), like(articles.summary, pattern))!,
        );
      }
      if (options.dateFrom) {
        conditions.push(gte(articles.publishedAt, new Date(`${options.dateFrom}T00:00:00.000Z`)));
      }
      if (options.dateTo) {
        conditions.push(lte(articles.publishedAt, new Date(`${options.dateTo}T23:59:59.999Z`)));
      }
      if (options.author) {
        const authorMatches = await db
          .select({ articleId: articleAuthors.articleId })
          .from(articleAuthors)
          .where(like(articleAuthors.bylineName, `%${options.author}%`));
        if (authorMatches.length === 0) return { items: [], totalItems: 0 };
        conditions.push(inArray(articles.id, authorMatches.map((m) => m.articleId)));
      }

      const whereClause = and(...conditions);
      const [{ total }] = await db
        .select({ total: count() })
        .from(articles)
        .where(whereClause);

      const orderExpr =
        options.sort === "published_at_asc"
          ? asc(articles.publishedAt)
          : options.sort === "updated_at_desc"
            ? desc(articles.updatedAt)
            : options.sort === "views_desc"
              ? desc(articles.viewCount)
              : desc(articles.publishedAt);

      const offset = (options.page - 1) * options.limit;
      const rows = await db
        .select()
        .from(articles)
        .where(whereClause)
        .orderBy(orderExpr, desc(articles.createdAt))
        .limit(options.limit)
        .offset(offset);

      return {
        items: await hydrateArticles(rows),
        totalItems: Number(total),
      };
    },

    async getNewsByIdOrSlug(idOrSlug: string): Promise<NewsArticle | null> {
      const [row] = await db
        .select()
        .from(articles)
        .where(
          and(
            or(eq(articles.id, idOrSlug), eq(articles.slug, idOrSlug)),
            isNull(articles.deletedAt),
          ),
        )
        .limit(1);
      if (!row) return null;
      const [hydrated] = await hydrateArticles([row]);
      return hydrated;
    },

    async createNews(input: NewsCreateParams, actor: ActorContext): Promise<NewsArticle> {
      const cat = await findCategoryRow(input.categorySlug);
      if (!cat) {
        throw new ApiDomainError(
          422,
          "INVALID_CATEGORY",
          `श्रेणी "${input.categorySlug}" उपलब्ध नहीं है।`,
        );
      }

      const [existingSlug] = await db
        .select({ id: articles.id })
        .from(articles)
        .where(eq(articles.slug, input.slug))
        .limit(1);
      if (existingSlug) {
        throw new ApiDomainError(409, "DUPLICATE_SLUG", "यह समाचार स्लग पहले से उपयोग में है।");
      }

      const subRow = input.subcategory
        ? (
            await db
              .select()
              .from(subcategories)
              .where(
                and(
                  eq(subcategories.categoryId, cat.id),
                  or(
                    eq(subcategories.slug, input.subcategory),
                    eq(subcategories.nameHi, input.subcategory),
                  ),
                  isNull(subcategories.deletedAt),
                ),
              )
              .limit(1)
          )[0]
        : undefined;

      const articleId = crypto.randomUUID();
      await db.transaction(async (tx) => {
        await tx.insert(articles).values({
          id: articleId,
          slug: input.slug,
          title: input.title,
          subheadline: input.subheadline ?? null,
          summary: input.summary,
          contentBlocksJson: input.content,
          contentText: input.content.join("\n\n"),
          primaryCategoryId: cat.id,
          primarySubcategoryId: subRow?.id ?? null,
          district: input.district ?? null,
          location: input.location ?? null,
          featuredImageUrl: input.imageUrl,
          featuredImageAlt: input.imageAlt,
          featuredImageCaption: input.imageCaption ?? null,
          featuredImageAttribution: input.imageAttribution ?? null,
          supportingNotes: input.supportingNotes ?? null,
          workflowStatus: "draft",
          sourceType: input.sourceType,
          readTimeMinutes: input.readTimeMinutes,
          isLead: Boolean(input.isLead),
          isTopStory: Boolean(input.isTopStory),
          isBreaking: Boolean(input.isBreaking),
          isTrending: Boolean(input.isTrending),
          isSample: false,
          seoTitle: input.seoTitle ?? input.title,
          seoDescription: input.seoDescription ?? input.summary,
          createdBy: actor.userId,
          updatedBy: actor.userId,
        });

        await tx.insert(articleCategories).values({
          articleId,
          categoryId: cat.id,
          subcategoryId: subRow?.id ?? null,
          isPrimary: true,
        });

        await tx.insert(articleAuthors).values({
          id: crypto.randomUUID(),
          articleId,
          userId: actor.userId,
          bylineName: input.author || actor.name,
          authorRole: "primary_author",
          sortOrder: 0,
        });

        if (input.sourceUrl || input.sourceAttribution) {
          await tx.insert(articleSources).values({
            id: crypto.randomUUID(),
            articleId,
            sourceName: input.sourceAttribution || "संवाददाता स्रोत संदर्भ",
            sourceType: input.sourceType,
            sourceUrl: input.sourceUrl ?? null,
            attributionText: input.sourceAttribution ?? null,
          });
        }

        await tx.insert(articleRevisions).values({
          id: crypto.randomUUID(),
          articleId,
          revisionNumber: 1,
          title: input.title,
          summary: input.summary,
          contentBlocksJson: input.content,
          seoTitle: input.seoTitle ?? input.title,
          seoDescription: input.seoDescription ?? input.summary,
          changeNote: "Initial draft created",
          editedBy: actor.userId,
        });

        await tx.insert(articleStatusHistory).values({
          id: crypto.randomUUID(),
          articleId,
          fromStatus: "new",
          toStatus: "draft",
          changedBy: actor.userId,
        });

        for (const tagLabel of input.tags) {
          const trimmedTag = tagLabel.trim().replace(/^#+/, "").slice(0, 120);
          if (!trimmedTag) continue;
          const slug = toSafeSlug(trimmedTag, "tag");
          const [existingTag] = await tx
            .select({ id: tags.id })
            .from(tags)
            .where(eq(tags.slug, slug))
            .limit(1);
          const tagId = existingTag?.id ?? stableUuid(`tag:${slug}`);
          if (!existingTag) {
            await tx.insert(tags).values({ id: tagId, slug, name: trimmedTag });
          }
          await tx
            .insert(articleTags)
            .values({ articleId, tagId })
            .onDuplicateKeyUpdate({ set: { tagId: sql`VALUES(tag_id)` } });
        }

        if (input.additionalImages && input.additionalImages.length > 0) {
          for (let idx = 0; idx < input.additionalImages.length; idx += 1) {
            await tx.insert(articleImages).values({
              id: crypto.randomUUID(),
              articleId,
              imageUrl: input.additionalImages[idx],
              usageType: "gallery",
              sortOrder: idx,
            });
          }
        }

        if (input.socialEmbeds && input.socialEmbeds.length > 0) {
          for (const emb of input.socialEmbeds) {
            await tx.insert(articleSources).values({
              id: crypto.randomUUID(),
              articleId,
              sourceName: `social_embed:${emb.platform}`.slice(0, 160),
              sourceType: input.sourceType,
              sourceUrl: emb.url.slice(0, 500),
              attributionText: emb.caption ? emb.caption.slice(0, 255) : null,
            });
          }
        }

        await writeAuditTx(tx, {
          actor,
          action: "news.created",
          entityType: "news",
          entityId: articleId,
          entityLabel: input.title,
          status: "success",
        });
      });

      const created = await this.getNewsByIdOrSlug(articleId);
      if (!created) throw new Error("Failed to reload created article.");
      return created;
    },

    async updateNews(
      id: string,
      patch: Partial<NewsCreateParams>,
      actor: ActorContext,
    ): Promise<NewsArticle> {
      const [existing] = await db
        .select()
        .from(articles)
        .where(and(eq(articles.id, id), isNull(articles.deletedAt)))
        .limit(1);
      if (!existing) {
        throw new ApiDomainError(404, "NOT_FOUND", "समाचार लेख नहीं मिला।");
      }

      let nextCategoryId = existing.primaryCategoryId;
      if (patch.categorySlug) {
        const cat = await findCategoryRow(patch.categorySlug);
        if (!cat) {
          throw new ApiDomainError(422, "INVALID_CATEGORY", "अमान्य श्रेणी स्लग।");
        }
        nextCategoryId = cat.id;
      }

      if (patch.slug && patch.slug !== existing.slug) {
        const [dup] = await db
          .select({ id: articles.id })
          .from(articles)
          .where(eq(articles.slug, patch.slug))
          .limit(1);
        if (dup) {
          throw new ApiDomainError(409, "DUPLICATE_SLUG", "यह स्लग पहले से उपयोग में है।");
        }
      }

      await db.transaction(async (tx) => {
        const nextTitle = patch.title ?? existing.title;
        const nextSummary = patch.summary ?? existing.summary;
        const nextContent = patch.content ?? existing.contentBlocksJson;

        await tx
          .update(articles)
          .set({
            slug: patch.slug ?? existing.slug,
            title: nextTitle,
            subheadline:
              patch.subheadline !== undefined ? patch.subheadline : existing.subheadline,
            summary: nextSummary,
            contentBlocksJson: nextContent,
            contentText: nextContent.join("\n\n"),
            primaryCategoryId: nextCategoryId,
            district: patch.district !== undefined ? patch.district : existing.district,
            location: patch.location !== undefined ? patch.location : existing.location,
            supportingNotes:
              patch.supportingNotes !== undefined
                ? patch.supportingNotes
                : existing.supportingNotes,
            featuredImageUrl: patch.imageUrl ?? existing.featuredImageUrl,
            featuredImageAlt: patch.imageAlt ?? existing.featuredImageAlt,
            featuredImageCaption:
              patch.imageCaption !== undefined
                ? patch.imageCaption
                : existing.featuredImageCaption,
            featuredImageAttribution:
              patch.imageAttribution !== undefined
                ? patch.imageAttribution
                : existing.featuredImageAttribution,
            seoTitle: patch.seoTitle ?? existing.seoTitle,
            seoDescription: patch.seoDescription ?? existing.seoDescription,
            isLead: patch.isLead ?? existing.isLead,
            isTopStory: patch.isTopStory ?? existing.isTopStory,
            isBreaking: patch.isBreaking ?? existing.isBreaking,
            isTrending: patch.isTrending ?? existing.isTrending,
            updatedBy: actor.userId,
          })
          .where(eq(articles.id, id));

        const [{ maxRev }] = await tx
          .select({ maxRev: sql<number>`COALESCE(MAX(${articleRevisions.revisionNumber}), 0)` })
          .from(articleRevisions)
          .where(eq(articleRevisions.articleId, id));

        await tx.insert(articleRevisions).values({
          id: crypto.randomUUID(),
          articleId: id,
          revisionNumber: Number(maxRev) + 1,
          title: nextTitle,
          summary: nextSummary,
          contentBlocksJson: nextContent,
          seoTitle: patch.seoTitle ?? existing.seoTitle,
          seoDescription: patch.seoDescription ?? existing.seoDescription,
          changeNote: "Article edited via CMS API",
          editedBy: actor.userId,
        });

        if ("sourceUrl" in patch || "sourceAttribution" in patch) {
          await tx
            .delete(articleSources)
            .where(
              and(
                eq(articleSources.articleId, id),
                notLike(articleSources.sourceName, "social_embed:%"),
                notLike(articleSources.sourceName, "imported_ref:%"),
              ),
            );
          if (patch.sourceUrl || patch.sourceAttribution) {
            await tx.insert(articleSources).values({
              id: crypto.randomUUID(),
              articleId: id,
              sourceName: patch.sourceAttribution || "संपादकीय संदर्भ",
              sourceType: existing.sourceType,
              sourceUrl: patch.sourceUrl ?? null,
              attributionText: patch.sourceAttribution ?? null,
            });
          }
        }

        if ("socialEmbeds" in patch && Array.isArray(patch.socialEmbeds)) {
          await tx
            .delete(articleSources)
            .where(
              and(
                eq(articleSources.articleId, id),
                like(articleSources.sourceName, "social_embed:%"),
              ),
            );
          for (const emb of patch.socialEmbeds) {
            await tx.insert(articleSources).values({
              id: crypto.randomUUID(),
              articleId: id,
              sourceName: `social_embed:${emb.platform}`.slice(0, 160),
              sourceType: existing.sourceType,
              sourceUrl: emb.url.slice(0, 500),
              attributionText: emb.caption ? emb.caption.slice(0, 255) : null,
            });
          }
        }

        if (patch.author !== undefined && patch.author.trim()) {
          await tx
            .delete(articleAuthors)
            .where(
              and(
                eq(articleAuthors.articleId, id),
                eq(articleAuthors.sortOrder, 0),
              ),
            );
          await tx.insert(articleAuthors).values({
            id: crypto.randomUUID(),
            articleId: id,
            userId: actor.userId,
            bylineName: patch.author.trim().slice(0, 120),
            authorRole: "primary_author",
            sortOrder: 0,
          });
        }

        if (Array.isArray(patch.tags)) {
          await tx.delete(articleTags).where(eq(articleTags.articleId, id));
          for (const tagLabel of patch.tags) {
            const trimmedTag = tagLabel.trim().replace(/^#+/, "").slice(0, 120);
            if (!trimmedTag) continue;
            const slug = toSafeSlug(trimmedTag, "tag");
            const [existingTag] = await tx
              .select({ id: tags.id })
              .from(tags)
              .where(eq(tags.slug, slug))
              .limit(1);
            const tagId = existingTag?.id ?? stableUuid(`tag:${slug}`);
            if (!existingTag) {
              await tx.insert(tags).values({ id: tagId, slug, name: trimmedTag });
            }
            await tx
              .insert(articleTags)
              .values({ articleId: id, tagId })
              .onDuplicateKeyUpdate({ set: { tagId: sql`VALUES(tag_id)` } });
          }
        }

        if ("additionalImages" in patch) {
          await tx
            .delete(articleImages)
            .where(
              and(
                eq(articleImages.articleId, id),
                eq(articleImages.usageType, "gallery"),
              ),
            );
          const galleryList = Array.isArray(patch.additionalImages)
            ? patch.additionalImages
            : [];
          for (let idx = 0; idx < galleryList.length; idx += 1) {
            await tx.insert(articleImages).values({
              id: crypto.randomUUID(),
              articleId: id,
              imageUrl: galleryList[idx],
              usageType: "gallery",
              sortOrder: idx,
            });
          }
        }

        await writeAuditTx(tx, {
          actor,
          action: "news.updated",
          entityType: "news",
          entityId: id,
          entityLabel: nextTitle,
          status: "info",
        });
      });

      const updated = await this.getNewsByIdOrSlug(id);
      if (!updated) throw new Error("Failed to reload updated article.");
      return updated;
    },

    async transitionNewsStatus(
      id: string,
      nextStatus: ArticleWorkflowStatus,
      options: { reason?: string; scheduledFor?: string },
      actor: ActorContext,
    ): Promise<NewsArticle> {
      const [existing] = await db
        .select()
        .from(articles)
        .where(and(eq(articles.id, id), isNull(articles.deletedAt)))
        .limit(1);
      if (!existing) {
        throw new ApiDomainError(404, "NOT_FOUND", "समाचार लेख नहीं मिला।");
      }

      await db.transaction(async (tx) => {
        const isPublishingNow = nextStatus === "published";
        const isScheduling = nextStatus === "scheduled" && options.scheduledFor;

        await tx
          .update(articles)
          .set({
            workflowStatus: nextStatus,
            editorialFeedback: options.reason ?? existing.editorialFeedback,
            updatedBy: actor.userId,
            publishedBy: isPublishingNow ? actor.userId : existing.publishedBy,
            publishedAt: isPublishingNow
              ? existing.publishedAt ?? new Date()
              : existing.publishedAt,
          })
          .where(eq(articles.id, id));

        await tx.insert(articleStatusHistory).values({
          id: crypto.randomUUID(),
          articleId: id,
          fromStatus: existing.workflowStatus,
          toStatus: nextStatus,
          changedBy: actor.userId,
          reason: options.reason ?? null,
        });

        if (
          nextStatus === "in_review" ||
          nextStatus === "approved" ||
          nextStatus === "rejected" ||
          nextStatus === "revision_requested"
        ) {
          await tx.insert(editorialReviews).values({
            id: crypto.randomUUID(),
            articleId: id,
            reviewerId: actor.userId,
            decision: nextStatus,
            notes: options.reason ?? null,
          });
        }

        if (isScheduling && options.scheduledFor) {
          const targetDate = new Date(options.scheduledFor);
          await tx
            .insert(scheduledPublications)
            .values({
              id: crypto.randomUUID(),
              articleId: id,
              scheduledFor: targetDate,
              scheduledBy: actor.userId,
              jobStatus: "pending",
            })
            .onDuplicateKeyUpdate({
              set: {
                scheduledFor: targetDate,
                scheduledBy: actor.userId,
                jobStatus: "pending",
              },
            });
        } else if (nextStatus === "published" || nextStatus === "draft" || nextStatus === "archived") {
          await tx
            .update(scheduledPublications)
            .set({
              jobStatus: nextStatus === "published" ? "published" : "cancelled",
              executedAt: nextStatus === "published" ? new Date() : null,
            })
            .where(eq(scheduledPublications.articleId, id));
        }

        await writeAuditTx(tx, {
          actor,
          action: `news.status.${nextStatus}`,
          entityType: "news",
          entityId: id,
          entityLabel: existing.title,
          status:
            nextStatus === "rejected" || nextStatus === "revision_requested"
              ? "warning"
              : "success",
          details: options.reason,
        });
      });

      const updated = await this.getNewsByIdOrSlug(id);
      if (!updated) throw new Error("Failed to reload article after status update.");
      return updated;
    },

    async assignNewsReviewer(
      id: string,
      reviewerId: string | null,
      note: string | undefined,
      actor: ActorContext,
    ): Promise<NewsArticle> {
      const [existing] = await db
        .select()
        .from(articles)
        .where(and(eq(articles.id, id), isNull(articles.deletedAt)))
        .limit(1);
      if (!existing) {
        throw new ApiDomainError(404, "NOT_FOUND", "समाचार लेख नहीं मिला।");
      }

      if (reviewerId) {
        const [revUser] = await db
          .select({ id: users.id, isActive: users.isActive })
          .from(users)
          .where(and(eq(users.id, reviewerId), isNull(users.deletedAt)))
          .limit(1);
        if (!revUser || !revUser.isActive) {
          throw new ApiDomainError(422, "INVALID_REVIEWER", "चयनित संपादक सक्रिय नहीं है।");
        }
      }

      await db.transaction(async (tx) => {
        await tx
          .update(articles)
          .set({
            assignedReviewerId: reviewerId,
            updatedBy: actor.userId,
          })
          .where(eq(articles.id, id));

        if (reviewerId) {
          await tx.insert(editorialReviews).values({
            id: crypto.randomUUID(),
            articleId: id,
            reviewerId,
            decision: "assigned",
            notes: note ?? null,
          });
        }

        await writeAuditTx(tx, {
          actor,
          action: "news.reviewer_assigned",
          entityType: "news",
          entityId: id,
          entityLabel: existing.title,
          status: "info",
          details: reviewerId ? `Assigned reviewer ${reviewerId}` : "Reviewer cleared",
        });
      });

      const updated = await this.getNewsByIdOrSlug(id);
      if (!updated) throw new Error("Failed to reload article after reviewer assignment.");
      return updated;
    },

    async softDeleteNews(id: string, actor: ActorContext): Promise<void> {
      const [existing] = await db
        .select()
        .from(articles)
        .where(and(eq(articles.id, id), isNull(articles.deletedAt)))
        .limit(1);
      if (!existing) {
        throw new ApiDomainError(404, "NOT_FOUND", "समाचार लेख नहीं मिला।");
      }

      await db.transaction(async (tx) => {
        await tx
          .update(articles)
          .set({
            workflowStatus: "archived",
            deletedAt: new Date(),
            updatedBy: actor.userId,
          })
          .where(eq(articles.id, id));

        await writeAuditTx(tx, {
          actor,
          action: "news.deleted",
          entityType: "news",
          entityId: id,
          entityLabel: existing.title,
          status: "warning",
        });
      });
    },

    // -------------------------------------------------------------------------
    // B. CATEGORIES & SUBCATEGORIES
    // -------------------------------------------------------------------------
    async listCategories(includeDisabled: boolean): Promise<CategoryConfig[]> {
      const conditions = [isNull(categories.deletedAt)];
      if (!includeDisabled) conditions.push(eq(categories.isEnabled, true));

      const catRows = await db
        .select()
        .from(categories)
        .where(and(...conditions))
        .orderBy(asc(categories.navOrder));
      if (catRows.length === 0) return [];

      const subRows = await db
        .select()
        .from(subcategories)
        .where(
          and(
            inArray(subcategories.categoryId, catRows.map((c) => c.id)),
            isNull(subcategories.deletedAt),
          ),
        )
        .orderBy(asc(subcategories.sortOrder));

      const subsByCat = new Map<string, CategoryConfig["subcategories"]>();
      for (const s of subRows) {
        if (!includeDisabled && !s.isEnabled) continue;
        const list = subsByCat.get(s.categoryId) ?? [];
        list.push({ slug: s.slug, name: s.nameHi, href: s.href });
        subsByCat.set(s.categoryId, list);
      }

      return catRows.map((c) => ({
        id: c.id,
        slug: c.slug,
        name: c.nameHi,
        href: c.href,
        description: c.description,
        imageUrl: c.imageUrl ?? undefined,
        displayOrder: c.navOrder,
        isEnabled: c.isEnabled,
        subcategories: subsByCat.get(c.id),
      }));
    },

    async getCategoryByIdOrSlug(idOrSlug: string): Promise<CategoryConfig | null> {
      const row = await findCategoryRow(idOrSlug);
      if (!row) return null;
      const list = await this.listCategories(true);
      return list.find((c) => c.slug === row.slug) ?? null;
    },

    async createCategory(input, actor) {
      const [dup] = await db
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.slug, input.slug))
        .limit(1);
      if (dup) {
        throw new ApiDomainError(409, "DUPLICATE_SLUG", "यह श्रेणी स्लग पहले से मौजूद है।");
      }

      const id = crypto.randomUUID();
      await db.transaction(async (tx) => {
        await tx.insert(categories).values({
          id,
          slug: input.slug,
          nameHi: input.name,
          nameEn: input.slug,
          href: `/category/${input.slug}`,
          description: input.description || `${input.name} समाचार श्रेणी`,
          imageUrl: input.imageUrl ?? null,
          navOrder: input.displayOrder,
          showInNav: true,
          isEnabled: input.isEnabled,
          isSample: false,
        });

        await writeAuditTx(tx, {
          actor,
          action: "category.created",
          entityType: "category",
          entityId: id,
          entityLabel: input.name,
          status: "success",
        });
      });

      const created = await this.getCategoryByIdOrSlug(id);
      if (!created) throw new Error("Failed to reload created category.");
      return created;
    },

    async updateCategory(idOrSlug, patch, actor) {
      const existing = await findCategoryRow(idOrSlug);
      if (!existing) {
        throw new ApiDomainError(404, "NOT_FOUND", "श्रेणी नहीं मिली।");
      }
      if (patch.slug && patch.slug !== existing.slug) {
        const [dup] = await db
          .select({ id: categories.id })
          .from(categories)
          .where(eq(categories.slug, patch.slug))
          .limit(1);
        if (dup) {
          throw new ApiDomainError(409, "DUPLICATE_SLUG", "यह श्रेणी स्लग पहले से मौजूद है।");
        }
      }

      await db.transaction(async (tx) => {
        await tx
          .update(categories)
          .set({
            slug: patch.slug ?? existing.slug,
            nameHi: patch.name ?? existing.nameHi,
            description: patch.description ?? existing.description,
            imageUrl: patch.imageUrl !== undefined ? patch.imageUrl : existing.imageUrl,
            navOrder: patch.displayOrder ?? existing.navOrder,
            isEnabled: patch.isEnabled ?? existing.isEnabled,
          })
          .where(eq(categories.id, existing.id));

        await writeAuditTx(tx, {
          actor,
          action: "category.updated",
          entityType: "category",
          entityId: existing.id,
          entityLabel: patch.name ?? existing.nameHi,
          status: "info",
        });
      });

      const updated = await this.getCategoryByIdOrSlug(existing.id);
      if (!updated) throw new Error("Failed to reload updated category.");
      return updated;
    },

    async deleteCategory(idOrSlug, actor) {
      const existing = await findCategoryRow(idOrSlug);
      if (!existing) {
        throw new ApiDomainError(404, "NOT_FOUND", "श्रेणी नहीं मिली।");
      }

      const [{ articleRefs }] = await db
        .select({ articleRefs: count() })
        .from(articles)
        .where(and(eq(articles.primaryCategoryId, existing.id), isNull(articles.deletedAt)));
      if (Number(articleRefs) > 0) {
        throw new ApiDomainError(
          409,
          "CATEGORY_IN_USE",
          "इस श्रेणी में समाचार लेख जुड़े हैं। हटाने के बजाय श्रेणी को निष्क्रिय करें।",
        );
      }

      await db.transaction(async (tx) => {
        await tx
          .update(categories)
          .set({ isEnabled: false, deletedAt: new Date() })
          .where(eq(categories.id, existing.id));
        await writeAuditTx(tx, {
          actor,
          action: "category.deleted",
          entityType: "category",
          entityId: existing.id,
          entityLabel: existing.nameHi,
          status: "warning",
        });
      });
    },

    async listSubcategories(categoryIdOrSlug: string): Promise<SubcategoryDTO[]> {
      const cat = await findCategoryRow(categoryIdOrSlug);
      if (!cat) throw new ApiDomainError(404, "NOT_FOUND", "मूल श्रेणी नहीं मिली।");
      const rows = await db
        .select()
        .from(subcategories)
        .where(and(eq(subcategories.categoryId, cat.id), isNull(subcategories.deletedAt)))
        .orderBy(asc(subcategories.sortOrder));
      return rows.map((s) => ({
        id: s.id,
        categoryId: s.categoryId,
        slug: s.slug,
        name: s.nameHi,
        href: s.href,
        kind: s.kind,
        sortOrder: s.sortOrder,
        isEnabled: s.isEnabled,
      }));
    },

    async createSubcategory(categoryIdOrSlug, input, actor) {
      const cat = await findCategoryRow(categoryIdOrSlug);
      if (!cat) throw new ApiDomainError(404, "NOT_FOUND", "मूल श्रेणी नहीं मिली।");
      const [dup] = await db
        .select({ id: subcategories.id })
        .from(subcategories)
        .where(and(eq(subcategories.categoryId, cat.id), eq(subcategories.slug, input.slug)))
        .limit(1);
      if (dup) {
        throw new ApiDomainError(409, "DUPLICATE_SLUG", "यह उप-श्रेणी स्लग पहले से मौजूद है।");
      }

      const id = crypto.randomUUID();
      const href = `/category/${cat.slug}?sub=${input.slug}`;
      await db.transaction(async (tx) => {
        await tx.insert(subcategories).values({
          id,
          categoryId: cat.id,
          slug: input.slug,
          nameHi: input.name,
          nameEn: input.slug,
          href,
          kind: input.kind,
          sortOrder: input.sortOrder,
          isEnabled: input.isEnabled,
        });
        await writeAuditTx(tx, {
          actor,
          action: "subcategory.created",
          entityType: "category",
          entityId: id,
          entityLabel: `${cat.nameHi} / ${input.name}`,
          status: "success",
        });
      });
      return {
        id,
        categoryId: cat.id,
        slug: input.slug,
        name: input.name,
        href,
        kind: input.kind,
        sortOrder: input.sortOrder,
        isEnabled: input.isEnabled,
      };
    },

    async updateSubcategory(categoryIdOrSlug, subId, patch, actor) {
      const cat = await findCategoryRow(categoryIdOrSlug);
      if (!cat) throw new ApiDomainError(404, "NOT_FOUND", "मूल श्रेणी नहीं मिली।");
      const [sub] = await db
        .select()
        .from(subcategories)
        .where(
          and(
            eq(subcategories.id, subId),
            eq(subcategories.categoryId, cat.id),
            isNull(subcategories.deletedAt),
          ),
        )
        .limit(1);
      if (!sub) throw new ApiDomainError(404, "NOT_FOUND", "उप-श्रेणी नहीं मिली।");

      await db.transaction(async (tx) => {
        await tx
          .update(subcategories)
          .set({
            slug: patch.slug ?? sub.slug,
            nameHi: patch.name ?? sub.nameHi,
            kind: patch.kind ?? sub.kind,
            sortOrder: patch.sortOrder ?? sub.sortOrder,
            isEnabled: patch.isEnabled ?? sub.isEnabled,
          })
          .where(eq(subcategories.id, subId));
        await writeAuditTx(tx, {
          actor,
          action: "subcategory.updated",
          entityType: "category",
          entityId: subId,
          entityLabel: patch.name ?? sub.nameHi,
          status: "info",
        });
      });

      const list = await this.listSubcategories(cat.id);
      return list.find((item) => item.id === subId)!;
    },

    async deleteSubcategory(categoryIdOrSlug, subId, actor) {
      const cat = await findCategoryRow(categoryIdOrSlug);
      if (!cat) throw new ApiDomainError(404, "NOT_FOUND", "मूल श्रेणी नहीं मिली।");
      const [sub] = await db
        .select()
        .from(subcategories)
        .where(
          and(
            eq(subcategories.id, subId),
            eq(subcategories.categoryId, cat.id),
            isNull(subcategories.deletedAt),
          ),
        )
        .limit(1);
      if (!sub) throw new ApiDomainError(404, "NOT_FOUND", "उप-श्रेणी नहीं मिली।");

      const [{ refs }] = await db
        .select({ refs: count() })
        .from(articles)
        .where(and(eq(articles.primarySubcategoryId, subId), isNull(articles.deletedAt)));
      if (Number(refs) > 0) {
        throw new ApiDomainError(
          409,
          "SUBCATEGORY_IN_USE",
          "इस उप-श्रेणी से लेख जुड़े हैं।",
        );
      }

      await db.transaction(async (tx) => {
        await tx
          .update(subcategories)
          .set({ isEnabled: false, deletedAt: new Date() })
          .where(eq(subcategories.id, subId));
        await writeAuditTx(tx, {
          actor,
          action: "subcategory.deleted",
          entityType: "category",
          entityId: subId,
          entityLabel: sub.nameHi,
          status: "warning",
        });
      });
    },

    // -------------------------------------------------------------------------
    // C. MEDIA LIBRARY
    // -------------------------------------------------------------------------
    async queryMedia(options: MediaQueryOptions): Promise<PaginatedResult<ExtendedMediaItem>> {
      const conditions: SQL[] = [isNull(mediaAssets.deletedAt)];
      if (options.kind) conditions.push(eq(mediaAssets.assetKind, options.kind));
      if (options.q) {
        const pattern = `%${options.q}%`;
        conditions.push(
          or(like(mediaAssets.fileName, pattern), like(mediaAssets.title, pattern))!,
        );
      }
      const whereClause = and(...conditions);
      const [{ total }] = await db
        .select({ total: count() })
        .from(mediaAssets)
        .where(whereClause);
      const rows = await db
        .select()
        .from(mediaAssets)
        .where(whereClause)
        .orderBy(desc(mediaAssets.createdAt))
        .limit(options.limit)
        .offset((options.page - 1) * options.limit);

      return { items: rows.map(mapMediaRow), totalItems: Number(total) };
    },

    async getMediaById(id: string): Promise<ExtendedMediaItem | null> {
      const [row] = await db
        .select()
        .from(mediaAssets)
        .where(and(eq(mediaAssets.id, id), isNull(mediaAssets.deletedAt)))
        .limit(1);
      return row ? mapMediaRow(row) : null;
    },

    async createMedia(input: MediaCreateParams, actor: ActorContext): Promise<ExtendedMediaItem> {
      const id = crypto.randomUUID();
      await db.transaction(async (tx) => {
        await tx.insert(mediaAssets).values({
          id,
          fileName: input.filename,
          storageDriver: "local_disk",
          storageKey: input.storageKey,
          publicUrl: input.publicUrl,
          mimeType: input.mimeType,
          assetKind: input.assetKind,
          sizeBytes: input.sizeBytes,
          width: input.width,
          height: input.height,
          checksumSha256: input.checksumSha256,
          title: input.filename.slice(0, 200),
          altText: input.altText.slice(0, 255),
          caption: input.caption || null,
          credit: input.attribution || null,
          uploadedBy: actor.userId,
          isSample: input.isSample,
        });
        await writeAuditTx(tx, {
          actor,
          action: "media.uploaded",
          entityType: "media",
          entityId: id,
          entityLabel: input.filename,
          status: "success",
        });
      });

      const created = await this.getMediaById(id);
      if (!created) throw new Error("Failed to reload uploaded media.");
      return created;
    },

    async updateMedia(id, patch, actor) {
      const [existing] = await db
        .select()
        .from(mediaAssets)
        .where(and(eq(mediaAssets.id, id), isNull(mediaAssets.deletedAt)))
        .limit(1);
      if (!existing) throw new ApiDomainError(404, "NOT_FOUND", "मीडिया फ़ाइल नहीं मिली।");

      await db.transaction(async (tx) => {
        await tx
          .update(mediaAssets)
          .set({
            fileName: patch.filename ?? existing.fileName,
            altText: patch.altText ?? existing.altText,
            caption: patch.caption !== undefined ? patch.caption : existing.caption,
            credit: patch.attribution !== undefined ? patch.attribution : existing.credit,
          })
          .where(eq(mediaAssets.id, id));
        await writeAuditTx(tx, {
          actor,
          action: "media.updated",
          entityType: "media",
          entityId: id,
          entityLabel: patch.filename ?? existing.fileName,
          status: "info",
        });
      });
      const updated = await this.getMediaById(id);
      if (!updated) throw new Error("Failed to reload media.");
      return updated;
    },

    async deleteMedia(id, actor) {
      const [existing] = await db
        .select()
        .from(mediaAssets)
        .where(and(eq(mediaAssets.id, id), isNull(mediaAssets.deletedAt)))
        .limit(1);
      if (!existing) throw new ApiDomainError(404, "NOT_FOUND", "मीडिया फ़ाइल नहीं मिली।");

      const [{ artCount }] = await db
        .select({ artCount: count() })
        .from(articles)
        .where(and(eq(articles.featuredMediaId, id), isNull(articles.deletedAt)));
      if (Number(artCount) > 0) {
        throw new ApiDomainError(
          409,
          "MEDIA_IN_USE",
          "यह मीडिया फ़ाइल सक्रिय लेखों में उपयोग हो रही है।",
        );
      }

      await db.transaction(async (tx) => {
        await tx
          .update(mediaAssets)
          .set({ deletedAt: new Date() })
          .where(eq(mediaAssets.id, id));
        await writeAuditTx(tx, {
          actor,
          action: "media.deleted",
          entityType: "media",
          entityId: id,
          entityLabel: existing.fileName,
          status: "warning",
        });
      });
    },

    // -------------------------------------------------------------------------
    // D. E-PAPER MANAGEMENT
    // -------------------------------------------------------------------------
    async queryEpaperEditions(options: EpaperQueryOptions): Promise<PaginatedResult<EPaperEdition>> {
      const conditions: SQL[] = [isNull(epaperEditions.deletedAt)];
      if (options.publicOnly) {
        conditions.push(eq(epaperEditions.status, "published"));
        if (!options.includeSample) {
          conditions.push(eq(epaperEditions.isSample, false));
        }
      } else if (options.status) {
        conditions.push(eq(epaperEditions.status, options.status));
      }
      if (options.city) conditions.push(eq(epaperEditions.cityEdition, options.city));
      if (options.date) conditions.push(eq(epaperEditions.publicationDate, options.date));

      const whereClause = and(...conditions);
      const [{ total }] = await db
        .select({ total: count() })
        .from(epaperEditions)
        .where(whereClause);

      const rows = await db
        .select()
        .from(epaperEditions)
        .where(whereClause)
        .orderBy(desc(epaperEditions.publicationDate))
        .limit(options.limit)
        .offset((options.page - 1) * options.limit);

      return { items: await hydrateEditions(rows), totalItems: Number(total) };
    },

    async getEpaperByIdOrDate(idOrDate: string): Promise<EPaperEdition | null> {
      const [row] = await db
        .select()
        .from(epaperEditions)
        .where(
          and(
            or(eq(epaperEditions.id, idOrDate), eq(epaperEditions.publicationDate, idOrDate)),
            isNull(epaperEditions.deletedAt),
          ),
        )
        .limit(1);
      if (!row) return null;
      const [hydrated] = await hydrateEditions([row]);
      return hydrated;
    },

    async createEpaperEdition(input, actor) {
      const [dup] = await db
        .select({ id: epaperEditions.id })
        .from(epaperEditions)
        .where(
          and(
            eq(epaperEditions.publicationDate, input.publicationDate),
            eq(epaperEditions.cityEdition, input.cityEdition),
          ),
        )
        .limit(1);
      if (dup) {
        throw new ApiDomainError(
          409,
          "DUPLICATE_EDITION",
          "इस तिथि व शहर के लिए ई-पेपर संस्करण पहले से मौजूद है।",
        );
      }

      const initialPages = input.pages ?? [];
      if (input.status === "published" && initialPages.length === 0) {
        throw new ApiDomainError(
          422,
          "EPAPER_INCOMPLETE",
          "प्रकाशित करने के लिए कम से कम 1 पृष्ठ होना आवश्यक है।",
        );
      }

      const editionId = crypto.randomUUID();
      const dateLabel = `${formatEditionDateHindi(input.publicationDate)} • ${initialPages.length} पृष्ठ`;

      await db.transaction(async (tx) => {
        await tx.insert(epaperEditions).values({
          id: editionId,
          publicationDate: input.publicationDate,
          cityEdition: input.cityEdition,
          editionName: input.editionName,
          editionNumber: input.editionNumber ?? null,
          dateLabel,
          pageCount: initialPages.length,
          coverUrl: input.coverUrl,
          pdfUrl: input.pdfUrl ?? null,
          allowDownload: input.allowDownload,
          status: input.status,
          highlightsJson: input.highlights,
          editionsAvailableJson: input.editionsAvailable,
          isSample: false,
          createdBy: actor.userId,
          publishedBy: input.status === "published" ? actor.userId : null,
          publishedAt: input.status === "published" ? new Date() : null,
        });

        if (initialPages.length > 0) {
          await tx.insert(epaperPages).values(
            initialPages.map((p, idx) => ({
              id: crypto.randomUUID(),
              editionId,
              pageNumber: idx + 1,
              title: p.title,
              sectionLabel: p.sectionLabel,
              imageUrl: p.imageUrl,
              thumbnailUrl: p.thumbnailUrl,
              width: p.width,
              height: p.height,
            })),
          );
        }

        await tx.insert(epaperPublicationHistory).values({
          id: crypto.randomUUID(),
          editionId,
          action: "created",
          actorId: actor.userId,
        });

        await writeAuditTx(tx, {
          actor,
          action: "epaper.created",
          entityType: "epaper",
          entityId: editionId,
          entityLabel: `${input.publicationDate} (${input.cityEdition})`,
          status: "success",
        });
      });

      const created = await this.getEpaperByIdOrDate(editionId);
      if (!created) throw new Error("Failed to reload created E-Paper edition.");
      return created;
    },

    async updateEpaperEdition(id, patch, actor) {
      const [existing] = await db
        .select()
        .from(epaperEditions)
        .where(and(eq(epaperEditions.id, id), isNull(epaperEditions.deletedAt)))
        .limit(1);
      if (!existing) throw new ApiDomainError(404, "NOT_FOUND", "ई-पेपर संस्करण नहीं मिला।");

      await db.transaction(async (tx) => {
        await tx
          .update(epaperEditions)
          .set({
            publicationDate: patch.publicationDate ?? existing.publicationDate,
            editionName: patch.editionName ?? existing.editionName,
            editionNumber: patch.editionNumber ?? existing.editionNumber,
            cityEdition: patch.cityEdition ?? existing.cityEdition,
            coverUrl: patch.coverUrl ?? existing.coverUrl,
            pdfUrl: patch.pdfUrl !== undefined ? patch.pdfUrl : existing.pdfUrl,
            allowDownload: patch.allowDownload ?? existing.allowDownload,
            highlightsJson: patch.highlights ?? existing.highlightsJson,
            editionsAvailableJson: patch.editionsAvailable ?? existing.editionsAvailableJson,
          })
          .where(eq(epaperEditions.id, id));

        await writeAuditTx(tx, {
          actor,
          action: "epaper.updated",
          entityType: "epaper",
          entityId: id,
          entityLabel: patch.editionName ?? existing.editionName,
          status: "info",
        });
      });

      const updated = await this.getEpaperByIdOrDate(id);
      if (!updated) throw new Error("Failed to reload updated edition.");
      return updated;
    },

    async deleteEpaperEdition(id, actor) {
      const [existing] = await db
        .select()
        .from(epaperEditions)
        .where(and(eq(epaperEditions.id, id), isNull(epaperEditions.deletedAt)))
        .limit(1);
      if (!existing) throw new ApiDomainError(404, "NOT_FOUND", "ई-पेपर संस्करण नहीं मिला।");

      await db.transaction(async (tx) => {
        await tx
          .update(epaperEditions)
          .set({ status: "archived", deletedAt: new Date() })
          .where(eq(epaperEditions.id, id));
        await writeAuditTx(tx, {
          actor,
          action: "epaper.deleted",
          entityType: "epaper",
          entityId: id,
          entityLabel: existing.publicationDate,
          status: "warning",
        });
      });
    },

    async addEpaperPage(editionId, input, actor) {
      const existing = await this.getEpaperByIdOrDate(editionId);
      if (!existing) throw new ApiDomainError(404, "NOT_FOUND", "ई-पेपर संस्करण नहीं मिला।");

      const nextPageNumber = existing.pages.length + 1;
      await db.transaction(async (tx) => {
        await tx.insert(epaperPages).values({
          id: crypto.randomUUID(),
          editionId,
          pageNumber: nextPageNumber,
          title: input.title,
          sectionLabel: input.sectionLabel,
          imageUrl: input.imageUrl,
          thumbnailUrl: input.thumbnailUrl,
          width: input.width,
          height: input.height,
        });
        await tx
          .update(epaperEditions)
          .set({ pageCount: nextPageNumber })
          .where(eq(epaperEditions.id, editionId));
        await writeAuditTx(tx, {
          actor,
          action: "epaper.page_added",
          entityType: "epaper",
          entityId: editionId,
          entityLabel: `${existing.publicationDate} प.${nextPageNumber}`,
          status: "success",
        });
      });
      return (await this.getEpaperByIdOrDate(editionId))!;
    },

    async updateEpaperPage(editionId, pageId, patch, actor) {
      const existing = await this.getEpaperByIdOrDate(editionId);
      if (!existing) throw new ApiDomainError(404, "NOT_FOUND", "ई-पेपर संस्करण नहीं मिला।");
      const [page] = await db
        .select()
        .from(epaperPages)
        .where(and(eq(epaperPages.id, pageId), eq(epaperPages.editionId, editionId)))
        .limit(1);
      if (!page) throw new ApiDomainError(404, "NOT_FOUND", "ई-पेपर पृष्ठ नहीं मिला।");

      await db.transaction(async (tx) => {
        await tx
          .update(epaperPages)
          .set({
            title: patch.title ?? page.title,
            sectionLabel: patch.sectionLabel ?? page.sectionLabel,
            imageUrl: patch.imageUrl ?? page.imageUrl,
            thumbnailUrl: patch.thumbnailUrl ?? page.thumbnailUrl,
            width: patch.width ?? page.width,
            height: patch.height ?? page.height,
          })
          .where(eq(epaperPages.id, pageId));
        await writeAuditTx(tx, {
          actor,
          action: "epaper.page_updated",
          entityType: "epaper",
          entityId: pageId,
          entityLabel: patch.title ?? page.title,
          status: "info",
        });
      });
      return (await this.getEpaperByIdOrDate(editionId))!;
    },

    async deleteEpaperPage(editionId, pageId, actor) {
      const existing = await this.getEpaperByIdOrDate(editionId);
      if (!existing) throw new ApiDomainError(404, "NOT_FOUND", "ई-पेपर संस्करण नहीं मिला।");

      const remaining = existing.pages.filter((p) => p.id !== pageId);
      if (remaining.length === existing.pages.length) {
        throw new ApiDomainError(404, "NOT_FOUND", "हटाया जाने वाला पृष्ठ नहीं मिला।");
      }
      if (existing.status === "published" && remaining.length === 0) {
        throw new ApiDomainError(
          422,
          "EPAPER_INCOMPLETE",
          "प्रकाशित अंक से अंतिम पृष्ठ नहीं हटाया जा सकता।",
        );
      }

      await db.transaction(async (tx) => {
        await tx.delete(epaperPages).where(eq(epaperPages.id, pageId));
        for (let i = 0; i < remaining.length; i++) {
          await tx
            .update(epaperPages)
            .set({ pageNumber: i + 1 })
            .where(eq(epaperPages.id, remaining[i].id));
        }
        await tx
          .update(epaperEditions)
          .set({ pageCount: remaining.length })
          .where(eq(epaperEditions.id, editionId));
        await writeAuditTx(tx, {
          actor,
          action: "epaper.page_deleted",
          entityType: "epaper",
          entityId: pageId,
          entityLabel: existing.publicationDate,
          status: "warning",
        });
      });

      return (await this.getEpaperByIdOrDate(editionId))!;
    },

    async reorderEpaperPages(editionId, orderedPageIds, actor) {
      const existing = await this.getEpaperByIdOrDate(editionId);
      if (!existing) throw new ApiDomainError(404, "NOT_FOUND", "ई-पेपर संस्करण नहीं मिला।");

      const existingIds = new Set(existing.pages.map((p) => p.id));
      if (
        orderedPageIds.length !== existing.pages.length ||
        orderedPageIds.some((id) => !existingIds.has(id))
      ) {
        throw new ApiDomainError(
          422,
          "INVALID_PAGE_SET",
          "पुनः क्रमबद्ध पृष्ठ IDs इस संस्करण के पृष्ठों से मेल नहीं खाते।",
        );
      }

      await db.transaction(async (tx) => {
        const offset = 10000;
        for (let i = 0; i < orderedPageIds.length; i++) {
          await tx
            .update(epaperPages)
            .set({ pageNumber: offset + i + 1 })
            .where(eq(epaperPages.id, orderedPageIds[i]));
        }
        for (let i = 0; i < orderedPageIds.length; i++) {
          await tx
            .update(epaperPages)
            .set({ pageNumber: i + 1 })
            .where(eq(epaperPages.id, orderedPageIds[i]));
        }
        await tx.insert(epaperPublicationHistory).values({
          id: crypto.randomUUID(),
          editionId,
          action: "pages_reordered",
          actorId: actor.userId,
        });
        await writeAuditTx(tx, {
          actor,
          action: "epaper.pages_reordered",
          entityType: "epaper",
          entityId: editionId,
          entityLabel: existing.publicationDate,
          status: "info",
        });
      });

      return (await this.getEpaperByIdOrDate(editionId))!.pages;
    },

    async attachEpaperPdf(editionId, pdfUrl, allowDownload, actor) {
      const existing = await this.getEpaperByIdOrDate(editionId);
      if (!existing) throw new ApiDomainError(404, "NOT_FOUND", "ई-पेपर संस्करण नहीं मिला।");

      await db.transaction(async (tx) => {
        await tx
          .update(epaperEditions)
          .set({ pdfUrl, allowDownload })
          .where(eq(epaperEditions.id, editionId));
        await tx.insert(epaperPublicationHistory).values({
          id: crypto.randomUUID(),
          editionId,
          action: "pdf_attached",
          actorId: actor.userId,
          detailsJson: { allowDownload },
        });
        await writeAuditTx(tx, {
          actor,
          action: "epaper.pdf_attached",
          entityType: "epaper",
          entityId: editionId,
          entityLabel: existing.publicationDate,
          status: "success",
        });
      });
      return (await this.getEpaperByIdOrDate(editionId))!;
    },

    async publishEpaperEdition(editionId, nextStatus, actor) {
      const existing = await this.getEpaperByIdOrDate(editionId);
      if (!existing) throw new ApiDomainError(404, "NOT_FOUND", "ई-पेपर संस्करण नहीं मिला।");

      if (nextStatus === "published") {
        const sortedNums = existing.pages.map((p) => p.pageNumber).sort((a, b) => a - b);
        const contiguous =
          sortedNums.length >= 1 && sortedNums.every((num, idx) => num === idx + 1);
        if (!contiguous || !existing.coverUrl) {
          throw new ApiDomainError(
            422,
            "EPAPER_INCOMPLETE",
            "ई-पेपर प्रकाशित करने के लिए कवर चित्र तथा क्रमबद्ध (1..N) पृष्ठ आवश्यक हैं।",
          );
        }
      }

      await db.transaction(async (tx) => {
        await tx
          .update(epaperEditions)
          .set({
            status: nextStatus,
            publishedBy: nextStatus === "published" ? actor.userId : null,
            publishedAt: nextStatus === "published" ? new Date() : null,
          })
          .where(eq(epaperEditions.id, editionId));

        await tx.insert(epaperPublicationHistory).values({
          id: crypto.randomUUID(),
          editionId,
          action:
            nextStatus === "published"
              ? "published"
              : nextStatus === "archived"
                ? "archived"
                : "unpublished",
          actorId: actor.userId,
        });
        await writeAuditTx(tx, {
          actor,
          action: `epaper.${nextStatus}`,
          entityType: "epaper",
          entityId: editionId,
          entityLabel: existing.publicationDate,
          status: "success",
        });
      });

      return (await this.getEpaperByIdOrDate(editionId))!;
    },

    // -------------------------------------------------------------------------
    // E. BREAKING NEWS
    // -------------------------------------------------------------------------
    async queryBreakingNews(options: BreakingQueryOptions): Promise<BreakingNewsItem[]> {
      const conditions: SQL[] = [isNull(breakingNews.deletedAt)];
      if (options.publicOnly) {
        conditions.push(eq(breakingNews.isActive, true));
        if (!options.includeSample) conditions.push(eq(breakingNews.isSample, false));
      }

      const rows = await db
        .select()
        .from(breakingNews)
        .where(and(...conditions))
        .orderBy(asc(breakingNews.priority), asc(breakingNews.sortOrder));
      if (rows.length === 0) return [];

      const schedules = await db
        .select()
        .from(breakingNewsSchedule)
        .where(inArray(breakingNewsSchedule.breakingNewsId, rows.map((r) => r.id)));
      const schedById = new Map(schedules.map((s) => [s.breakingNewsId, s]));
      const nowMs = (options.now ?? new Date()).getTime();

      return rows
        .filter((row) => {
          if (!options.publicOnly) return true;
          const sched = schedById.get(row.id);
          if (!sched) return true;
          return nowMs >= sched.startsAt.getTime() && nowMs <= sched.endsAt.getTime();
        })
        .map((row) => {
          const sched = schedById.get(row.id);
          return {
            id: row.id,
            headline: row.headline,
            href: row.href,
            categoryLabel: row.categoryLabel,
            priority: row.priority,
            isActive: row.isActive,
            startsAt: sched?.startsAt.toISOString(),
            endsAt: sched?.endsAt.toISOString(),
            isSample: row.isSample,
          };
        });
    },

    async createBreakingNews(input, actor) {
      const id = crypto.randomUUID();
      await db.transaction(async (tx) => {
        await tx.insert(breakingNews).values({
          id,
          headline: input.headline,
          href: input.href,
          categoryLabel: input.categoryLabel,
          priority: input.priority,
          sortOrder: input.sortOrder,
          isActive: input.isActive,
          isSample: false,
          createdBy: actor.userId,
          updatedBy: actor.userId,
        });
        if (input.startsAt && input.endsAt) {
          await tx.insert(breakingNewsSchedule).values({
            id: crypto.randomUUID(),
            breakingNewsId: id,
            startsAt: new Date(input.startsAt),
            endsAt: new Date(input.endsAt),
            autoExpire: true,
            createdBy: actor.userId,
          });
        }
        await writeAuditTx(tx, {
          actor,
          action: "breaking.created",
          entityType: "breaking",
          entityId: id,
          entityLabel: input.headline,
          status: "success",
        });
      });

      const list = await this.queryBreakingNews({ publicOnly: false, includeSample: true });
      return list.find((b) => b.id === id)!;
    },

    async updateBreakingNews(id, patch, actor) {
      const [existing] = await db
        .select()
        .from(breakingNews)
        .where(and(eq(breakingNews.id, id), isNull(breakingNews.deletedAt)))
        .limit(1);
      if (!existing) throw new ApiDomainError(404, "NOT_FOUND", "ब्रेकिंग न्यूज़ आइटम नहीं मिला।");

      await db.transaction(async (tx) => {
        await tx
          .update(breakingNews)
          .set({
            headline: patch.headline ?? existing.headline,
            href: patch.href ?? existing.href,
            categoryLabel: patch.categoryLabel ?? existing.categoryLabel,
            priority: patch.priority ?? existing.priority,
            sortOrder: patch.sortOrder ?? existing.sortOrder,
            isActive: patch.isActive ?? existing.isActive,
            updatedBy: actor.userId,
          })
          .where(eq(breakingNews.id, id));

        if (patch.startsAt && patch.endsAt) {
          await tx
            .delete(breakingNewsSchedule)
            .where(eq(breakingNewsSchedule.breakingNewsId, id));
          await tx.insert(breakingNewsSchedule).values({
            id: crypto.randomUUID(),
            breakingNewsId: id,
            startsAt: new Date(patch.startsAt),
            endsAt: new Date(patch.endsAt),
            autoExpire: true,
            createdBy: actor.userId,
          });
        }

        await writeAuditTx(tx, {
          actor,
          action: "breaking.updated",
          entityType: "breaking",
          entityId: id,
          entityLabel: patch.headline ?? existing.headline,
          status: "info",
        });
      });

      const list = await this.queryBreakingNews({ publicOnly: false, includeSample: true });
      return list.find((b) => b.id === id)!;
    },

    async deleteBreakingNews(id, actor) {
      const [existing] = await db
        .select()
        .from(breakingNews)
        .where(and(eq(breakingNews.id, id), isNull(breakingNews.deletedAt)))
        .limit(1);
      if (!existing) throw new ApiDomainError(404, "NOT_FOUND", "ब्रेकिंग न्यूज़ आइटम नहीं मिला।");

      await db.transaction(async (tx) => {
        await tx
          .update(breakingNews)
          .set({ isActive: false, deletedAt: new Date(), updatedBy: actor.userId })
          .where(eq(breakingNews.id, id));
        await writeAuditTx(tx, {
          actor,
          action: "breaking.deleted",
          entityType: "breaking",
          entityId: id,
          entityLabel: existing.headline,
          status: "warning",
        });
      });
    },

    // -------------------------------------------------------------------------
    // F. SITE SETTINGS & ACTIVITY LOGS
    // -------------------------------------------------------------------------
    async getSettings(): Promise<SiteSettingsDraft> {
      const [row] = await db
        .select()
        .from(siteSettings)
        .where(eq(siteSettings.settingKey, "site_general"))
        .limit(1);
      if (!row) return INITIAL_SITE_SETTINGS;
      const extra = (row.extraConfigJson ?? {}) as Partial<SiteSettingsDraft>;
      return {
        siteName: row.siteName,
        englishName: extra.englishName ?? INITIAL_SITE_SETTINGS.englishName,
        tagline: row.tagline,
        logoLabel: extra.logoLabel ?? INITIAL_SITE_SETTINGS.logoLabel,
        description: extra.description ?? INITIAL_SITE_SETTINGS.description,
        contactEmail: row.contactEmail,
        contactPhone: row.editorialDeskPhone,
        officeAddress: extra.officeAddress ?? INITIAL_SITE_SETTINGS.officeAddress,
        socialLinks: extra.socialLinks ?? INITIAL_SITE_SETTINGS.socialLinks,
        defaultSeoTitle: row.defaultSeoTitle,
        defaultSeoDescription: row.defaultSeoDescription,
        editorialDeskName: extra.editorialDeskName ?? INITIAL_SITE_SETTINGS.editorialDeskName,
        editorialEmail: extra.editorialEmail ?? INITIAL_SITE_SETTINGS.editorialEmail,
      };
    },

    async updateSettings(patch, actor) {
      const current = await this.getSettings();
      const next: SiteSettingsDraft = {
        ...current,
        ...patch,
        socialLinks: {
          ...current.socialLinks,
          ...(patch.socialLinks ?? {}),
        },
      };

      await db.transaction(async (tx) => {
        await tx
          .insert(siteSettings)
          .values({
            id: stableUuid("site-settings:site_general"),
            settingKey: "site_general",
            siteName: next.siteName,
            tagline: next.tagline,
            contactEmail: next.contactEmail,
            editorialDeskPhone: next.contactPhone,
            defaultSeoTitle: next.defaultSeoTitle,
            defaultSeoDescription: next.defaultSeoDescription,
            extraConfigJson: {
              englishName: next.englishName,
              logoLabel: next.logoLabel,
              description: next.description,
              officeAddress: next.officeAddress,
              socialLinks: next.socialLinks,
              editorialDeskName: next.editorialDeskName,
              editorialEmail: next.editorialEmail,
            },
            updatedBy: actor.userId,
          })
          .onDuplicateKeyUpdate({
            set: {
              siteName: sql`VALUES(site_name)`,
              tagline: sql`VALUES(tagline)`,
              contactEmail: sql`VALUES(contact_email)`,
              editorialDeskPhone: sql`VALUES(editorial_desk_phone)`,
              defaultSeoTitle: sql`VALUES(default_seo_title)`,
              defaultSeoDescription: sql`VALUES(default_seo_description)`,
              extraConfigJson: sql`VALUES(extra_config_json)`,
              updatedBy: actor.userId,
            },
          });

        await writeAuditTx(tx, {
          actor,
          action: "settings.updated",
          entityType: "settings",
          entityLabel: next.siteName,
          status: "success",
        });
      });

      return this.getSettings();
    },

    async listActivityLogs(limit = 100): Promise<AdminActivityEvent[]> {
      const rows = await db
        .select()
        .from(activityLogs)
        .orderBy(desc(activityLogs.createdAt))
        .limit(Math.min(limit, 200));
      return rows.map((r) => ({
        id: r.id,
        userName: r.actorName,
        userRole: r.actorRoleSlug as AdminActivityEvent["userRole"],
        action: r.action,
        module: r.entityType,
        timestampLabel: formatHindiRelativeOrDate(r.createdAt),
        status: r.status,
        details: r.details ?? undefined,
        isDemo: false as unknown as true,
      }));
    },

    async recordAudit(entry: AuditEntryInput): Promise<void> {
      await writeAuditTx(db, entry);
    },
  };
}
