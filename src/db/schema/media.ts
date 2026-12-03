import {
  bigint,
  boolean,
  char,
  datetime,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  uniqueIndex,
  varchar,
  type AnyMySqlColumn,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { users } from "./security";

export const mediaFolders = mysqlTable(
  "media_folders",
  {
    id: char("id", { length: 36 }).primaryKey(),
    parentId: char("parent_id", { length: 36 }).references(
      (): AnyMySqlColumn => mediaFolders.id,
      { onDelete: "restrict" },
    ),
    name: varchar("name", { length: 100 }).notNull(),
    slug: varchar("slug", { length: 120 }).notNull(),
    createdBy: char("created_by", { length: 36 }).references(
      (): AnyMySqlColumn => users.id,
      { onDelete: "set null" },
    ),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: datetime("updated_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`),
  },
  (t) => [uniqueIndex("uq_media_folders_slug").on(t.slug)],
);

export const mediaAssets = mysqlTable(
  "media_assets",
  {
    id: char("id", { length: 36 }).primaryKey(),
    folderId: char("folder_id", { length: 36 }).references(() => mediaFolders.id, {
      onDelete: "set null",
    }),
    fileName: varchar("file_name", { length: 255 }).notNull(),
    storageDriver: mysqlEnum("storage_driver", ["local_disk", "s3", "r2", "cloudinary"])
      .notNull()
      .default("local_disk"),
    storageKey: varchar("storage_key", { length: 255 }).notNull(),
    publicUrl: varchar("public_url", { length: 500 }).notNull(),
    mimeType: varchar("mime_type", { length: 100 }).notNull(),
    assetKind: mysqlEnum("asset_kind", ["image", "graphic", "pdf", "video", "document"])
      .notNull()
      .default("image"),
    sizeBytes: bigint("size_bytes", { mode: "number", unsigned: true }).notNull().default(0),
    width: int("width", { unsigned: true }),
    height: int("height", { unsigned: true }),
    checksumSha256: char("checksum_sha256", { length: 64 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    altText: varchar("alt_text", { length: 255 }).notNull(),
    caption: varchar("caption", { length: 500 }),
    credit: varchar("credit", { length: 160 }),
    uploadedBy: char("uploaded_by", { length: 36 })
      .notNull()
      .references((): AnyMySqlColumn => users.id, { onDelete: "restrict" }),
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
    uniqueIndex("uq_media_assets_storage_key").on(t.storageKey),
    index("idx_media_kind_date").on(t.assetKind, t.deletedAt, t.createdAt),
    index("idx_media_checksum").on(t.checksumSha256),
  ],
);

export const mediaMetadata = mysqlTable("media_metadata", {
  mediaId: char("media_id", { length: 36 })
    .primaryKey()
    .references(() => mediaAssets.id, { onDelete: "cascade" }),
  variantsJson: json("variants_json").$type<Record<string, string>>(),
  exifJson: json("exif_json").$type<Record<string, unknown>>(),
  pageCount: int("page_count", { unsigned: true }),
  dominantColor: char("dominant_color", { length: 7 }),
  processedAt: datetime("processed_at", { mode: "date", fsp: 3 }),
});
