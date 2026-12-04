import {
  bigint,
  boolean,
  char,
  datetime,
  index,
  int,
  json,
  mediumtext,
  mysqlEnum,
  mysqlTable,
  primaryKey,
  text,
  tinyint,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { mediaAssets } from "./media";
import { users } from "./security";

export const ARTICLE_WORKFLOW_STATUSES = [
  "draft",
  "submitted",
  "in_review",
  "approved",
  "scheduled",
  "published",
  "rejected",
  "revision_requested",
  "archived",
] as const;

export const NEWS_SOURCE_TYPES = [
  "sample",
  "editorial",
  "rss",
  "ai",
  "original",
  "news_agency",
  "curated",
] as const;

export const categories = mysqlTable(
  "categories",
  {
    id: char("id", { length: 36 }).primaryKey(),
    slug: varchar("slug", { length: 64 }).notNull(),
    nameHi: varchar("name_hi", { length: 80 }).notNull(),
    nameEn: varchar("name_en", { length: 80 }).notNull(),
    href: varchar("href", { length: 128 }).notNull(),
    description: varchar("description", { length: 500 }).notNull(),
    imageUrl: varchar("image_url", { length: 500 }),
    accentColor: varchar("accent_color", { length: 16 }),
    navOrder: int("nav_order", { unsigned: true }).notNull().default(0),
    showInNav: boolean("show_in_nav").notNull().default(true),
    isEnabled: boolean("is_enabled").notNull().default(true),
    isSample: boolean("is_sample").notNull().default(false),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: datetime("updated_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`),
    deletedAt: datetime("deleted_at", { mode: "date", fsp: 3 }),
  },
  (t) => [
    uniqueIndex("uq_categories_slug").on(t.slug),
    index("idx_categories_nav").on(t.isEnabled, t.showInNav, t.navOrder),
  ],
);

export const subcategories = mysqlTable(
  "subcategories",
  {
    id: char("id", { length: 36 }).primaryKey(),
    categoryId: char("category_id", { length: 36 })
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    slug: varchar("slug", { length: 64 }).notNull(),
    nameHi: varchar("name_hi", { length: 80 }).notNull(),
    nameEn: varchar("name_en", { length: 80 }).notNull(),
    href: varchar("href", { length: 160 }).notNull(),
    kind: mysqlEnum("kind", ["topic", "district", "beat"]).notNull().default("topic"),
    sortOrder: int("sort_order", { unsigned: true }).notNull().default(0),
    isEnabled: boolean("is_enabled").notNull().default(true),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: datetime("updated_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`),
    deletedAt: datetime("deleted_at", { mode: "date", fsp: 3 }),
  },
  (t) => [uniqueIndex("uq_subcategories_cat_slug").on(t.categoryId, t.slug)],
);

export const articles = mysqlTable(
  "articles",
  {
    id: char("id", { length: 36 }).primaryKey(),
    slug: varchar("slug", { length: 191 }).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    subheadline: varchar("subheadline", { length: 400 }),
    summary: text("summary").notNull(),
    contentBlocksJson: json("content_blocks_json").$type<string[]>().notNull(),
    contentText: mediumtext("content_text").notNull(),
    primaryCategoryId: char("primary_category_id", { length: 36 })
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    primarySubcategoryId: char("primary_subcategory_id", { length: 36 }).references(
      () => subcategories.id,
      { onDelete: "set null" },
    ),
    district: varchar("district", { length: 80 }),
    featuredMediaId: char("featured_media_id", { length: 36 }).references(
      () => mediaAssets.id,
      { onDelete: "set null" },
    ),
    featuredImageUrl: varchar("featured_image_url", { length: 500 }),
    featuredImageAlt: varchar("featured_image_alt", { length: 255 }),
    featuredImageCaption: varchar("featured_image_caption", { length: 500 }),
    featuredImageAttribution: varchar("featured_image_attribution", { length: 200 }),
    workflowStatus: mysqlEnum("workflow_status", ARTICLE_WORKFLOW_STATUSES)
      .notNull()
      .default("draft"),
    sourceType: mysqlEnum("source_type", NEWS_SOURCE_TYPES)
      .notNull()
      .default("editorial"),
    editorialFeedback: text("editorial_feedback"),
    supportingNotes: text("supporting_notes"),
    assignedReviewerId: char("assigned_reviewer_id", { length: 36 }).references(
      () => users.id,
      { onDelete: "set null" },
    ),
    readTimeMinutes: tinyint("read_time_minutes", { unsigned: true })
      .notNull()
      .default(3),
    isLead: boolean("is_lead").notNull().default(false),
    isTopStory: boolean("is_top_story").notNull().default(false),
    isBreaking: boolean("is_breaking").notNull().default(false),
    isTrending: boolean("is_trending").notNull().default(false),
    isSample: boolean("is_sample").notNull().default(false),
    location: varchar("location", { length: 120 }),
    seoTitle: varchar("seo_title", { length: 255 }),
    seoDescription: varchar("seo_description", { length: 400 }),
    canonicalUrl: varchar("canonical_url", { length: 255 }),
    viewCount: bigint("view_count", { mode: "number", unsigned: true })
      .notNull()
      .default(0),
    createdBy: char("created_by", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    updatedBy: char("updated_by", { length: 36 }).references(() => users.id, {
      onDelete: "set null",
    }),
    publishedBy: char("published_by", { length: 36 }).references(() => users.id, {
      onDelete: "set null",
    }),
    publishedAt: datetime("published_at", { mode: "date", fsp: 3 }),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: datetime("updated_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`),
    deletedAt: datetime("deleted_at", { mode: "date", fsp: 3 }),
  },
  (t) => [
    uniqueIndex("uq_articles_slug").on(t.slug),
    index("idx_articles_pub_feed").on(t.workflowStatus, t.publishedAt, t.deletedAt),
    index("idx_articles_cat_feed").on(t.primaryCategoryId, t.workflowStatus, t.publishedAt),
    index("idx_articles_flags").on(
      t.isLead,
      t.isTopStory,
      t.isBreaking,
      t.isTrending,
      t.workflowStatus,
    ),
    index("idx_articles_author").on(t.createdBy, t.workflowStatus),
    index("idx_articles_reviewer").on(t.assignedReviewerId, t.workflowStatus),
  ],
);

export const articleRevisions = mysqlTable(
  "article_revisions",
  {
    id: char("id", { length: 36 }).primaryKey(),
    articleId: char("article_id", { length: 36 })
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    revisionNumber: int("revision_number", { unsigned: true }).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    summary: text("summary").notNull(),
    contentBlocksJson: json("content_blocks_json").$type<string[]>().notNull(),
    seoTitle: varchar("seo_title", { length: 255 }),
    seoDescription: varchar("seo_description", { length: 400 }),
    changeNote: varchar("change_note", { length: 255 }),
    editedBy: char("edited_by", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [uniqueIndex("uq_article_revision_num").on(t.articleId, t.revisionNumber)],
);

export const articleAuthors = mysqlTable(
  "article_authors",
  {
    id: char("id", { length: 36 }).primaryKey(),
    articleId: char("article_id", { length: 36 })
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    userId: char("user_id", { length: 36 }).references(() => users.id, {
      onDelete: "set null",
    }),
    bylineName: varchar("byline_name", { length: 120 }).notNull(),
    authorRole: mysqlEnum("author_role", [
      "primary_author",
      "co_author",
      "bureau",
      "editor",
    ])
      .notNull()
      .default("primary_author"),
    sortOrder: tinyint("sort_order", { unsigned: true }).notNull().default(0),
  },
  (t) => [
    index("idx_article_authors_article").on(t.articleId, t.sortOrder),
    index("idx_article_authors_user").on(t.userId),
  ],
);

export const articleCategories = mysqlTable(
  "article_categories",
  {
    articleId: char("article_id", { length: 36 })
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    categoryId: char("category_id", { length: 36 })
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    subcategoryId: char("subcategory_id", { length: 36 }).references(
      () => subcategories.id,
      { onDelete: "set null" },
    ),
    isPrimary: boolean("is_primary").notNull().default(false),
  },
  (t) => [
    primaryKey({ name: "pk_article_categories", columns: [t.articleId, t.categoryId] }),
  ],
);

export const tags = mysqlTable(
  "tags",
  {
    id: char("id", { length: 36 }).primaryKey(),
    slug: varchar("slug", { length: 120 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [uniqueIndex("uq_tags_slug").on(t.slug)],
);

export const articleTags = mysqlTable(
  "article_tags",
  {
    articleId: char("article_id", { length: 36 })
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    tagId: char("tag_id", { length: 36 })
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ name: "pk_article_tags", columns: [t.articleId, t.tagId] })],
);

export const articleSources = mysqlTable(
  "article_sources",
  {
    id: char("id", { length: 36 }).primaryKey(),
    articleId: char("article_id", { length: 36 })
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    sourceName: varchar("source_name", { length: 160 }).notNull(),
    sourceType: mysqlEnum("source_type", NEWS_SOURCE_TYPES).notNull(),
    sourceUrl: varchar("source_url", { length: 500 }),
    attributionText: varchar("attribution_text", { length: 255 }),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [index("idx_article_sources_art").on(t.articleId)],
);

export const articleImages = mysqlTable(
  "article_images",
  {
    id: char("id", { length: 36 }).primaryKey(),
    articleId: char("article_id", { length: 36 })
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    mediaId: char("media_id", { length: 36 }).references(() => mediaAssets.id, {
      onDelete: "restrict",
    }),
    imageUrl: varchar("image_url", { length: 500 }).notNull(),
    usageType: mysqlEnum("usage_type", ["featured", "inline", "gallery"])
      .notNull()
      .default("inline"),
    captionOverride: varchar("caption_override", { length: 255 }),
    sortOrder: tinyint("sort_order", { unsigned: true }).notNull().default(0),
  },
  (t) => [index("idx_article_images_art").on(t.articleId, t.usageType, t.sortOrder)],
);
