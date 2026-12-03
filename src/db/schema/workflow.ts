import {
  boolean,
  char,
  datetime,
  index,
  json,
  mysqlEnum,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
  type AnyMySqlColumn,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { articles } from "./news";
import { users } from "./security";

export const editorialReviews = mysqlTable(
  "editorial_reviews",
  {
    id: char("id", { length: 36 }).primaryKey(),
    articleId: char("article_id", { length: 36 })
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    reviewerId: char("reviewer_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    decision: mysqlEnum("decision", [
      "assigned",
      "in_review",
      "approved",
      "revision_requested",
      "rejected",
    ]).notNull(),
    notes: text("notes"),
    checklistJson: json("checklist_json").$type<Record<string, boolean>>(),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [index("idx_reviews_article").on(t.articleId, t.createdAt)],
);

export const editorialComments = mysqlTable(
  "editorial_comments",
  {
    id: char("id", { length: 36 }).primaryKey(),
    articleId: char("article_id", { length: 36 })
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    authorId: char("author_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    parentCommentId: char("parent_comment_id", { length: 36 }).references(
      (): AnyMySqlColumn => editorialComments.id,
      { onDelete: "set null" },
    ),
    body: text("body").notNull(),
    isResolved: boolean("is_resolved").notNull().default(false),
    resolvedBy: char("resolved_by", { length: 36 }).references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: datetime("updated_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`),
  },
  (t) => [index("idx_comments_article").on(t.articleId, t.createdAt)],
);

export const articleStatusHistory = mysqlTable(
  "article_status_history",
  {
    id: char("id", { length: 36 }).primaryKey(),
    articleId: char("article_id", { length: 36 })
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    fromStatus: varchar("from_status", { length: 32 }).notNull(),
    toStatus: varchar("to_status", { length: 32 }).notNull(),
    changedBy: char("changed_by", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    reason: varchar("reason", { length: 500 }),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [index("idx_status_history_art").on(t.articleId, t.createdAt)],
);

export const scheduledPublications = mysqlTable(
  "scheduled_publications",
  {
    id: char("id", { length: 36 }).primaryKey(),
    articleId: char("article_id", { length: 36 })
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    scheduledFor: datetime("scheduled_for", { mode: "date", fsp: 3 }).notNull(),
    scheduledBy: char("scheduled_by", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    jobStatus: mysqlEnum("job_status", ["pending", "published", "cancelled", "failed"])
      .notNull()
      .default("pending"),
    executedAt: datetime("executed_at", { mode: "date", fsp: 3 }),
    errorMessage: varchar("error_message", { length: 500 }),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: datetime("updated_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`),
  },
  (t) => [
    uniqueIndex("uq_sched_pub_article").on(t.articleId),
    index("idx_sched_pub_due").on(t.jobStatus, t.scheduledFor),
  ],
);
