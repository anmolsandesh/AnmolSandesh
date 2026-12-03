import {
  boolean,
  char,
  date,
  datetime,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  smallint,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { mediaAssets } from "./media";
import { users } from "./security";

export const epaperEditions = mysqlTable(
  "epaper_editions",
  {
    id: char("id", { length: 36 }).primaryKey(),
    publicationDate: date("publication_date", { mode: "string" }).notNull(),
    cityEdition: varchar("city_edition", { length: 80 }).notNull().default("भोपाल"),
    editionName: varchar("edition_name", { length: 160 }).notNull(),
    editionNumber: varchar("edition_number", { length: 64 }),
    dateLabel: varchar("date_label", { length: 120 }).notNull(),
    pageCount: smallint("page_count", { unsigned: true }).notNull().default(0),
    coverMediaId: char("cover_media_id", { length: 36 }).references(
      () => mediaAssets.id,
      { onDelete: "set null" },
    ),
    coverUrl: varchar("cover_url", { length: 500 }).notNull(),
    pdfMediaId: char("pdf_media_id", { length: 36 }).references(
      () => mediaAssets.id,
      { onDelete: "set null" },
    ),
    pdfUrl: varchar("pdf_url", { length: 500 }),
    allowDownload: boolean("allow_download").notNull().default(true),
    status: mysqlEnum("status", ["draft", "published", "archived"])
      .notNull()
      .default("draft"),
    highlightsJson: json("highlights_json").$type<string[]>().notNull(),
    editionsAvailableJson: json("editions_available_json").$type<string[]>().notNull(),
    isSample: boolean("is_sample").notNull().default(false),
    createdBy: char("created_by", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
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
    uniqueIndex("uq_epaper_date_city").on(t.publicationDate, t.cityEdition),
    index("idx_epaper_pub").on(t.status, t.publicationDate, t.deletedAt),
  ],
);

export const epaperPages = mysqlTable(
  "epaper_pages",
  {
    id: char("id", { length: 36 }).primaryKey(),
    editionId: char("edition_id", { length: 36 })
      .notNull()
      .references(() => epaperEditions.id, { onDelete: "cascade" }),
    pageNumber: smallint("page_number", { unsigned: true }).notNull(),
    title: varchar("title", { length: 180 }).notNull(),
    sectionLabel: varchar("section_label", { length: 80 }).notNull(),
    imageMediaId: char("image_media_id", { length: 36 }).references(
      () => mediaAssets.id,
      { onDelete: "set null" },
    ),
    thumbnailMediaId: char("thumbnail_media_id", { length: 36 }).references(
      () => mediaAssets.id,
      { onDelete: "set null" },
    ),
    imageUrl: varchar("image_url", { length: 500 }).notNull(),
    thumbnailUrl: varchar("thumbnail_url", { length: 500 }).notNull(),
    width: int("width", { unsigned: true }).notNull().default(600),
    height: int("height", { unsigned: true }).notNull().default(800),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: datetime("updated_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`),
  },
  (t) => [uniqueIndex("uq_epaper_page_order").on(t.editionId, t.pageNumber)],
);

export const epaperPublicationHistory = mysqlTable(
  "epaper_publication_history",
  {
    id: char("id", { length: 36 }).primaryKey(),
    editionId: char("edition_id", { length: 36 })
      .notNull()
      .references(() => epaperEditions.id, { onDelete: "cascade" }),
    action: mysqlEnum("action", [
      "created",
      "pages_reordered",
      "pdf_attached",
      "published",
      "unpublished",
      "archived",
    ]).notNull(),
    actorId: char("actor_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    detailsJson: json("details_json").$type<Record<string, unknown>>(),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [index("idx_epaper_hist_edition").on(t.editionId, t.createdAt)],
);
