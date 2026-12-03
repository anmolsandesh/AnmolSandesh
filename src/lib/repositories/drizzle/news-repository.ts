import "server-only";

import crypto from "node:crypto";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import {
  articleAuthors,
  articleCategories,
  articles,
  articleStatusHistory,
  articleTags,
  categories,
  tags,
  users,
} from "@/db/schema";
import { formatHindiRelativeOrDate, stableUuid, toSafeSlug } from "@/db/utils";
import type { NewsCmsRepository } from "@/types/admin";
import type { ArticleWorkflowStatus, NewsArticle } from "@/types/news";

export function createDrizzleNewsRepository(
  db: AppDatabase,
  actorUserId?: string,
): NewsCmsRepository {
  async function resolveActorId(): Promise<string> {
    if (actorUserId) return actorUserId;
    const [existingActor] = await db
      .select({ id: users.id })
      .from(users)
      .where(isNull(users.deletedAt))
      .limit(1);
    if (!existingActor) {
      throw new Error(
        "No user row exists in `users` yet. Seed development data or bootstrap a user before saving articles.",
      );
    }
    return existingActor.id;
  }

  async function hydrateArticles(
    rows: Array<typeof articles.$inferSelect>,
  ): Promise<NewsArticle[]> {
    if (rows.length === 0) return [];

    const articleIds = rows.map((r) => r.id);
    const catIds = Array.from(new Set(rows.map((r) => r.primaryCategoryId)));

    const [catRows, authorRows, tagJoinRows] = await Promise.all([
      db.select().from(categories).where(inArray(categories.id, catIds)),
      db.select().from(articleAuthors).where(inArray(articleAuthors.articleId, articleIds)),
      db
        .select({
          articleId: articleTags.articleId,
          tagName: tags.name,
        })
        .from(articleTags)
        .innerJoin(tags, eq(articleTags.tagId, tags.id))
        .where(inArray(articleTags.articleId, articleIds)),
    ]);

    const catById = new Map(catRows.map((c) => [c.id, c]));
    const authorByArticleId = new Map<string, string>();
    for (const author of authorRows) {
      if (!authorByArticleId.has(author.articleId) || author.sortOrder === 0) {
        authorByArticleId.set(author.articleId, author.bylineName);
      }
    }

    const tagsByArticleId = new Map<string, string[]>();
    for (const tj of tagJoinRows) {
      const list = tagsByArticleId.get(tj.articleId) ?? [];
      list.push(tj.tagName);
      tagsByArticleId.set(tj.articleId, list);
    }

    return rows.map((row): NewsArticle => {
      const cat = catById.get(row.primaryCategoryId);
      const publishedDate = row.publishedAt ?? row.createdAt;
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
        district: row.district ?? undefined,
        imageUrl: row.featuredImageUrl ?? "/images/news/lead-digital-india.svg",
        imageAlt: row.featuredImageAlt ?? row.title,
        imageCaption: row.featuredImageCaption ?? undefined,
        imageAttribution: row.featuredImageAttribution ?? undefined,
        publishedAt: publishedDate.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        publishedTimeLabel: formatHindiRelativeOrDate(publishedDate),
        author: authorByArticleId.get(row.id) ?? "अनमोल संदेश डेस्क",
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

  return {
    async listArticles(): Promise<NewsArticle[]> {
      const rows = await db
        .select()
        .from(articles)
        .where(isNull(articles.deletedAt))
        .orderBy(desc(articles.publishedAt), desc(articles.updatedAt));
      return hydrateArticles(rows);
    },

    async saveArticle(article: NewsArticle): Promise<NewsArticle> {
      const actorId = await resolveActorId();

      const [categoryRow] = await db
        .select()
        .from(categories)
        .where(and(eq(categories.slug, article.categorySlug), isNull(categories.deletedAt)))
        .limit(1);

      if (!categoryRow) {
        throw new Error(`Unknown category slug "${article.categorySlug}".`);
      }

      const targetId = article.id || crypto.randomUUID();
      const workflowStatus: ArticleWorkflowStatus = article.status ?? "draft";
      const publishedAt = article.publishedAt ? new Date(article.publishedAt) : new Date();

      await db.transaction(async (tx) => {
        await tx
          .insert(articles)
          .values({
            id: targetId,
            slug: article.slug,
            title: article.title,
            subheadline: article.subheadline ?? null,
            summary: article.summary,
            contentBlocksJson: article.content,
            contentText: article.content.join("\n\n"),
            primaryCategoryId: categoryRow.id,
            district: article.district ?? null,
            featuredImageUrl: article.imageUrl,
            featuredImageAlt: article.imageAlt,
            featuredImageCaption: article.imageCaption ?? null,
            featuredImageAttribution: article.imageAttribution ?? null,
            workflowStatus,
            sourceType: article.sourceType,
            editorialFeedback: article.editorialFeedback ?? null,
            readTimeMinutes: article.readTimeMinutes,
            isLead: Boolean(article.isLead),
            isTopStory: Boolean(article.isTopStory),
            isBreaking: Boolean(article.isBreaking),
            isTrending: Boolean(article.isTrending),
            isSample: article.isSample,
            seoTitle: article.seoTitle ?? article.title,
            seoDescription: article.seoDescription ?? article.summary,
            createdBy: actorId,
            updatedBy: actorId,
            publishedBy: workflowStatus === "published" ? actorId : null,
            publishedAt,
          })
          .onDuplicateKeyUpdate({
            set: {
              title: sql`VALUES(title)`,
              subheadline: sql`VALUES(subheadline)`,
              summary: sql`VALUES(summary)`,
              contentBlocksJson: sql`VALUES(content_blocks_json)`,
              contentText: sql`VALUES(content_text)`,
              primaryCategoryId: sql`VALUES(primary_category_id)`,
              district: sql`VALUES(district)`,
              featuredImageUrl: sql`VALUES(featured_image_url)`,
              featuredImageAlt: sql`VALUES(featured_image_alt)`,
              featuredImageCaption: sql`VALUES(featured_image_caption)`,
              featuredImageAttribution: sql`VALUES(featured_image_attribution)`,
              workflowStatus: sql`VALUES(workflow_status)`,
              editorialFeedback: sql`VALUES(editorial_feedback)`,
              readTimeMinutes: sql`VALUES(read_time_minutes)`,
              isLead: sql`VALUES(is_lead)`,
              isTopStory: sql`VALUES(is_top_story)`,
              isBreaking: sql`VALUES(is_breaking)`,
              isTrending: sql`VALUES(is_trending)`,
              seoTitle: sql`VALUES(seo_title)`,
              seoDescription: sql`VALUES(seo_description)`,
              updatedBy: actorId,
            },
          });

        await tx
          .insert(articleCategories)
          .values({
            articleId: targetId,
            categoryId: categoryRow.id,
            isPrimary: true,
          })
          .onDuplicateKeyUpdate({
            set: { isPrimary: true },
          });

        await tx
          .insert(articleAuthors)
          .values({
            id: stableUuid(`article-author:${targetId}:primary`),
            articleId: targetId,
            userId: null,
            bylineName: article.author || "अनमोल संदेश डेस्क",
            authorRole: "primary_author",
            sortOrder: 0,
          })
          .onDuplicateKeyUpdate({
            set: { bylineName: sql`VALUES(byline_name)` },
          });

        for (const tagLabel of article.tags) {
          const slug = toSafeSlug(tagLabel, "tag");
          const tagId = stableUuid(`tag:${slug}`);
          await tx
            .insert(tags)
            .values({ id: tagId, slug, name: tagLabel })
            .onDuplicateKeyUpdate({ set: { name: sql`VALUES(name)` } });

          await tx
            .insert(articleTags)
            .values({ articleId: targetId, tagId })
            .onDuplicateKeyUpdate({ set: { tagId: sql`VALUES(tag_id)` } });
        }
      });

      const [savedRow] = await db
        .select()
        .from(articles)
        .where(eq(articles.id, targetId))
        .limit(1);

      const [hydrated] = await hydrateArticles([savedRow]);
      return hydrated;
    },

    async transitionStatus(
      id: string,
      status: ArticleWorkflowStatus,
      feedback?: string,
    ): Promise<NewsArticle> {
      const actorId = await resolveActorId();

      await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(articles)
          .where(and(eq(articles.id, id), isNull(articles.deletedAt)))
          .limit(1);

        if (!existing) {
          throw new Error(`Article "${id}" was not found.`);
        }

        await tx
          .update(articles)
          .set({
            workflowStatus: status,
            editorialFeedback: feedback ?? existing.editorialFeedback,
            updatedBy: actorId,
            publishedBy: status === "published" ? actorId : existing.publishedBy,
            publishedAt:
              status === "published" && !existing.publishedAt
                ? new Date()
                : existing.publishedAt,
          })
          .where(eq(articles.id, id));

        await tx.insert(articleStatusHistory).values({
          id: crypto.randomUUID(),
          articleId: id,
          fromStatus: existing.workflowStatus,
          toStatus: status,
          changedBy: actorId,
          reason: feedback ?? null,
        });
      });

      const [updated] = await db
        .select()
        .from(articles)
        .where(eq(articles.id, id))
        .limit(1);

      const [hydrated] = await hydrateArticles([updated]);
      return hydrated;
    },
  };
}
