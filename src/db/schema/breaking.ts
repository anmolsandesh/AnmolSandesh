import {
  boolean,
  char,
  datetime,
  index,
  mysqlEnum,
  mysqlTable,
  smallint,
  varchar,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { articles } from "./news";
import { users } from "./security";

export const breakingNews = mysqlTable(
  "breaking_news",
  {
    id: char("id", { length: 36 }).primaryKey(),
    headline: varchar("headline", { length: 280 }).notNull(),
    href: varchar("href", { length: 255 }).notNull(),
    linkedArticleId: char("linked_article_id", { length: 36 }).references(
      () => articles.id,
      { onDelete: "set null" },
    ),
    categoryLabel: varchar("category_label", { length: 80 }).notNull(),
    priority: mysqlEnum("priority", ["high", "normal"]).notNull().default("normal"),
    sortOrder: smallint("sort_order", { unsigned: true }).notNull().default(1),
    isActive: boolean("is_active").notNull().default(true),
    isSample: boolean("is_sample").notNull().default(false),
    createdBy: char("created_by", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    updatedBy: char("updated_by", { length: 36 }).references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: datetime("updated_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`),
    deletedAt: datetime("deleted_at", { mode: "date", fsp: 3 }),
  },
  (t) => [index("idx_breaking_active").on(t.isActive, t.priority, t.sortOrder, t.deletedAt)],
);

export const breakingNewsSchedule = mysqlTable(
  "breaking_news_schedule",
  {
    id: char("id", { length: 36 }).primaryKey(),
    breakingNewsId: char("breaking_news_id", { length: 36 })
      .notNull()
      .references(() => breakingNews.id, { onDelete: "cascade" }),
    startsAt: datetime("starts_at", { mode: "date", fsp: 3 }).notNull(),
    endsAt: datetime("ends_at", { mode: "date", fsp: 3 }).notNull(),
    autoExpire: boolean("auto_expire").notNull().default(true),
    createdBy: char("created_by", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [index("idx_breaking_sched_window").on(t.startsAt, t.endsAt)],
);
