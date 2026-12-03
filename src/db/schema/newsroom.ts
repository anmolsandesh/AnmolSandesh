import {
  boolean,
  char,
  datetime,
  index,
  int,
  json,
  mediumtext,
  mysqlEnum,
  mysqlTable,
  smallint,
  text,
  tinyint,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { users } from "./security";
import { articles, categories } from "./news";

export const rssSources = mysqlTable(
  "rss_sources",
  {
    id: char("id", { length: 36 }).primaryKey(),
    name: varchar("name", { length: 160 }).notNull(),
    websiteUrl: varchar("website_url", { length: 500 }).notNull(),
    feedUrl: varchar("feed_url", { length: 500 }).notNull(),
    description: text("description"),
    language: varchar("language", { length: 24 }).notNull().default("hi"),
    geographicCoverage: varchar("geographic_coverage", { length: 120 }),
    categorySlugsJson: json("category_slugs_json").$type<string[]>().notNull(),
    priority: tinyint("priority", { unsigned: true }).notNull().default(5),
    fetchIntervalMinutes: int("fetch_interval_minutes", { unsigned: true })
      .notNull()
      .default(60),
    isActive: boolean("is_active").notNull().default(true),
    etag: varchar("etag", { length: 255 }),
    lastModified: varchar("last_modified", { length: 255 }),
    lastSuccessAt: datetime("last_success_at", { mode: "date", fsp: 3 }),
    lastAttemptAt: datetime("last_attempt_at", { mode: "date", fsp: 3 }),
    lastError: text("last_error"),
    totalFetched: int("total_fetched", { unsigned: true }).notNull().default(0),
    createdBy: char("created_by", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: datetime("updated_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`),
  },
  (t) => [
    uniqueIndex("uq_rss_sources_feed_url").on(t.feedUrl),
    index("idx_rss_sources_active_poll").on(t.isActive, t.lastAttemptAt),
  ],
);

export const rssFetchRuns = mysqlTable(
  "rss_fetch_runs",
  {
    id: char("id", { length: 36 }).primaryKey(),
    sourceId: char("source_id", { length: 36 })
      .notNull()
      .references(() => rssSources.id, { onDelete: "cascade" }),
    triggerType: mysqlEnum("trigger_type", ["manual", "scheduled"])
      .notNull()
      .default("manual"),
    status: mysqlEnum("status", ["running", "completed", "failed"])
      .notNull()
      .default("running"),
    httpStatus: smallint("http_status", { unsigned: true }),
    itemsDiscovered: int("items_discovered", { unsigned: true }).notNull().default(0),
    itemsNew: int("items_new", { unsigned: true }).notNull().default(0),
    itemsDuplicate: int("items_duplicate", { unsigned: true }).notNull().default(0),
    errorMessage: text("error_message"),
    startedAt: datetime("started_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    finishedAt: datetime("finished_at", { mode: "date", fsp: 3 }),
    triggeredBy: char("triggered_by", { length: 36 }).references(() => users.id, {
      onDelete: "set null",
    }),
  },
  (t) => [
    index("idx_rss_fetch_runs_source_status").on(t.sourceId, t.status, t.startedAt),
  ],
);

export const importedArticles = mysqlTable(
  "imported_articles",
  {
    id: char("id", { length: 36 }).primaryKey(),
    sourceId: char("source_id", { length: 36 })
      .notNull()
      .references(() => rssSources.id, { onDelete: "cascade" }),
    fetchRunId: char("fetch_run_id", { length: 36 })
      .notNull()
      .references(() => rssFetchRuns.id, { onDelete: "cascade" }),
    guid: varchar("guid", { length: 255 }),
    canonicalUrlHash: char("canonical_url_hash", { length: 64 }).notNull(),
    canonicalUrl: varchar("canonical_url", { length: 500 }).notNull(),
    originalUrl: varchar("original_url", { length: 500 }).notNull(),
    originalTitle: varchar("original_title", { length: 320 }).notNull(),
    normalizedTitle: varchar("normalized_title", { length: 320 }).notNull(),
    originalDescription: text("original_description"),
    originalAuthor: varchar("original_author", { length: 160 }),
    publishedAt: datetime("published_at", { mode: "date", fsp: 3 }),
    extractionStatus: mysqlEnum("extraction_status", [
      "pending",
      "extracted",
      "failed",
      "skipped",
    ])
      .notNull()
      .default("pending"),
    extractedText: mediumtext("extracted_text"),
    extractionError: text("extraction_error"),
    contentHash: char("content_hash", { length: 64 }),
    status: mysqlEnum("status", [
      "new",
      "duplicate",
      "queued",
      "generated",
      "excluded",
      "archived",
    ])
      .notNull()
      .default("new"),
    isExcluded: boolean("is_excluded").notNull().default(false),
    excludedBy: char("excluded_by", { length: 36 }).references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: datetime("updated_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`),
  },
  (t) => [
    uniqueIndex("uq_imported_source_urlhash").on(t.sourceId, t.canonicalUrlHash),
    index("idx_imported_urlhash").on(t.canonicalUrlHash),
    index("idx_imported_status_created").on(t.status, t.createdAt),
    index("idx_imported_guid").on(t.sourceId, t.guid),
  ],
);

export const importedArticleDuplicates = mysqlTable(
  "imported_article_duplicates",
  {
    id: char("id", { length: 36 }).primaryKey(),
    importedArticleId: char("imported_article_id", { length: 36 })
      .notNull()
      .references(() => importedArticles.id, { onDelete: "cascade" }),
    matchedImportedArticleId: char("matched_imported_article_id", {
      length: 36,
    }).references(() => importedArticles.id, { onDelete: "set null" }),
    matchedCmsArticleId: char("matched_cms_article_id", { length: 36 }).references(
      () => articles.id,
      { onDelete: "set null" },
    ),
    matchReason: mysqlEnum("match_reason", [
      "canonical_url",
      "guid",
      "headline_similarity",
      "content_similarity",
    ]).notNull(),
    confidenceScore: tinyint("confidence_score", { unsigned: true }).notNull(),
    reviewStatus: mysqlEnum("review_status", [
      "pending",
      "confirmed_duplicate",
      "marked_distinct",
    ])
      .notNull()
      .default("pending"),
    reviewedBy: char("reviewed_by", { length: 36 }).references(() => users.id, {
      onDelete: "set null",
    }),
    reviewedAt: datetime("reviewed_at", { mode: "date", fsp: 3 }),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [
    index("idx_dup_imported_article").on(t.importedArticleId, t.reviewStatus),
  ],
);

export const aiProviderConfigs = mysqlTable(
  "ai_provider_configs",
  {
    id: char("id", { length: 36 }).primaryKey(),
    provider: mysqlEnum("provider", [
      "gemini",
      "openai",
      "anthropic",
      "custom_openai",
    ])
      .notNull()
      .default("gemini"),
    modelName: varchar("model_name", { length: 120 }).notNull(),
    baseUrl: varchar("base_url", { length: 300 }),
    temperatureTenths: tinyint("temperature_tenths", { unsigned: true })
      .notNull()
      .default(3),
    maxTokens: int("max_tokens", { unsigned: true }).notNull().default(2200),
    editorialInstructions: text("editorial_instructions"),
    isActive: boolean("is_active").notNull().default(true),
    updatedBy: char("updated_by", { length: 36 }).references(() => users.id, {
      onDelete: "set null",
    }),
    updatedAt: datetime("updated_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`),
  },
  (t) => [index("idx_ai_provider_active").on(t.isActive)],
);

export const aiGenerationJobs = mysqlTable(
  "ai_generation_jobs",
  {
    id: char("id", { length: 36 }).primaryKey(),
    importedArticleId: char("imported_article_id", { length: 36 })
      .notNull()
      .references(() => importedArticles.id, { onDelete: "cascade" }),
    idempotencyKey: varchar("idempotency_key", { length: 128 }).notNull(),
    targetCategoryId: char("target_category_id", { length: 36 })
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    editorialInstructions: text("editorial_instructions"),
    provider: mysqlEnum("provider", [
      "gemini",
      "openai",
      "anthropic",
      "custom_openai",
    ]).notNull(),
    modelName: varchar("model_name", { length: 120 }).notNull(),
    status: mysqlEnum("status", [
      "pending",
      "running",
      "completed",
      "failed",
      "cancelled",
    ])
      .notNull()
      .default("pending"),
    attemptCount: tinyint("attempt_count", { unsigned: true }).notNull().default(0),
    maxAttempts: tinyint("max_attempts", { unsigned: true }).notNull().default(3),
    nextRetryAt: datetime("next_retry_at", { mode: "date", fsp: 3 }),
    lockedAt: datetime("locked_at", { mode: "date", fsp: 3 }),
    startedAt: datetime("started_at", { mode: "date", fsp: 3 }),
    finishedAt: datetime("finished_at", { mode: "date", fsp: 3 }),
    errorMessage: text("error_message"),
    requestedBy: char("requested_by", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: datetime("updated_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`),
  },
  (t) => [
    uniqueIndex("uq_ai_job_idempotency").on(t.idempotencyKey),
    index("idx_ai_job_status_retry").on(t.status, t.nextRetryAt, t.lockedAt),
    index("idx_ai_job_article").on(t.importedArticleId, t.createdAt),
  ],
);

export const aiGenerationResults = mysqlTable(
  "ai_generation_results",
  {
    id: char("id", { length: 36 }).primaryKey(),
    jobId: char("job_id", { length: 36 })
      .notNull()
      .references(() => aiGenerationJobs.id, { onDelete: "cascade" }),
    importedArticleId: char("imported_article_id", { length: 36 })
      .notNull()
      .references(() => importedArticles.id, { onDelete: "cascade" }),
    revisionNumber: int("revision_number", { unsigned: true }).notNull().default(1),
    hindiHeadline: varchar("hindi_headline", { length: 255 }).notNull(),
    hindiSubheadline: varchar("hindi_subheadline", { length: 400 }).notNull(),
    shortSummary: text("short_summary").notNull(),
    fullArticleBlocksJson: json("full_article_blocks_json")
      .$type<string[]>()
      .notNull(),
    seoTitle: varchar("seo_title", { length: 255 }).notNull(),
    seoDescription: varchar("seo_description", { length: 400 }).notNull(),
    suggestedCategorySlug: varchar("suggested_category_slug", { length: 120 }).notNull(),
    suggestedTagsJson: json("suggested_tags_json").$type<string[]>().notNull(),
    suggestedLocation: varchar("suggested_location", { length: 120 }),
    suggestedImageDescription: text("suggested_image_description").notNull(),
    imageCaption: varchar("image_caption", { length: 500 }).notNull(),
    sourceAttribution: varchar("source_attribution", { length: 255 }).notNull(),
    originalSourceUrl: varchar("original_source_url", { length: 500 }).notNull(),
    editorialStatus: mysqlEnum("editorial_status", [
      "pending_review",
      "saved_to_draft",
      "approved",
      "rejected",
    ])
      .notNull()
      .default("pending_review"),
    cmsArticleId: char("cms_article_id", { length: 36 }).references(
      () => articles.id,
      { onDelete: "set null" },
    ),
    reviewedBy: char("reviewed_by", { length: 36 }).references(() => users.id, {
      onDelete: "set null",
    }),
    reviewNotes: text("review_notes"),
    reviewedAt: datetime("reviewed_at", { mode: "date", fsp: 3 }),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [
    index("idx_ai_results_status").on(t.editorialStatus, t.createdAt),
    index("idx_ai_results_imported").on(t.importedArticleId, t.revisionNumber),
  ],
);
