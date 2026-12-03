import {
  bigint,
  boolean,
  char,
  datetime,
  index,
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

export const activityLogs = mysqlTable(
  "activity_logs",
  {
    id: char("id", { length: 36 }).primaryKey(),
    actorUserId: char("actor_user_id", { length: 36 }).references(() => users.id, {
      onDelete: "set null",
    }),
    actorName: varchar("actor_name", { length: 120 }).notNull(),
    actorRoleSlug: varchar("actor_role_slug", { length: 40 }).notNull(),
    action: varchar("action", { length: 120 }).notNull(),
    entityType: mysqlEnum("entity_type", [
      "news",
      "category",
      "media",
      "epaper",
      "breaking",
      "user",
      "settings",
      "auth",
    ]).notNull(),
    entityId: char("entity_id", { length: 36 }),
    entityLabel: varchar("entity_label", { length: 255 }).notNull(),
    status: mysqlEnum("status", ["success", "warning", "info"])
      .notNull()
      .default("info"),
    details: varchar("details", { length: 500 }),
    ipAddress: varchar("ip_address", { length: 45 }),
    userAgent: varchar("user_agent", { length: 255 }),
    metadataJson: json("metadata_json").$type<Record<string, unknown>>(),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [
    index("idx_activity_created").on(t.createdAt),
    index("idx_activity_entity").on(t.entityType, t.entityId),
    index("idx_activity_actor").on(t.actorUserId, t.createdAt),
  ],
);

export const siteSettings = mysqlTable(
  "site_settings",
  {
    id: char("id", { length: 36 }).primaryKey(),
    settingKey: varchar("setting_key", { length: 80 }).notNull(),
    siteName: varchar("site_name", { length: 160 }).notNull(),
    tagline: varchar("tagline", { length: 255 }).notNull(),
    contactEmail: varchar("contact_email", { length: 191 }).notNull(),
    editorialDeskPhone: varchar("editorial_desk_phone", { length: 60 }).notNull(),
    breakingTickerEnabled: boolean("breaking_ticker_enabled").notNull().default(true),
    epaperDownloadDefault: boolean("epaper_download_default").notNull().default(true),
    defaultSeoTitle: varchar("default_seo_title", { length: 180 }).notNull(),
    defaultSeoDescription: varchar("default_seo_description", { length: 320 }).notNull(),
    adSlotsEnabled: boolean("ad_slots_enabled").notNull().default(true),
    extraConfigJson: json("extra_config_json").$type<Record<string, unknown>>(),
    updatedBy: char("updated_by", { length: 36 }).references(() => users.id, {
      onDelete: "set null",
    }),
    updatedAt: datetime("updated_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`),
  },
  (t) => [uniqueIndex("uq_site_settings_key").on(t.settingKey)],
);

export const advertisementSlots = mysqlTable(
  "advertisement_slots",
  {
    id: char("id", { length: 36 }).primaryKey(),
    slotKey: varchar("slot_key", { length: 64 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    placement: varchar("placement", { length: 80 }).notNull(),
    widthPx: smallint("width_px", { unsigned: true }).notNull(),
    heightPx: smallint("height_px", { unsigned: true }).notNull(),
    isEnabled: boolean("is_enabled").notNull().default(true),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: datetime("updated_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`),
  },
  (t) => [uniqueIndex("uq_ad_slot_key").on(t.slotKey)],
);

export const advertisements = mysqlTable(
  "advertisements",
  {
    id: char("id", { length: 36 }).primaryKey(),
    slotId: char("slot_id", { length: 36 })
      .notNull()
      .references(() => advertisementSlots.id, { onDelete: "restrict" }),
    campaignName: varchar("campaign_name", { length: 160 }).notNull(),
    advertiserName: varchar("advertiser_name", { length: 160 }).notNull(),
    creativeMediaId: char("creative_media_id", { length: 36 }).references(
      () => mediaAssets.id,
      { onDelete: "set null" },
    ),
    creativeUrl: varchar("creative_url", { length: 500 }),
    targetUrl: varchar("target_url", { length: 500 }).notNull(),
    altText: varchar("alt_text", { length: 200 }).notNull(),
    startsAt: datetime("starts_at", { mode: "date", fsp: 3 }).notNull(),
    endsAt: datetime("ends_at", { mode: "date", fsp: 3 }).notNull(),
    status: mysqlEnum("status", ["draft", "active", "paused", "ended"])
      .notNull()
      .default("draft"),
    impressionCount: bigint("impression_count", { mode: "number", unsigned: true })
      .notNull()
      .default(0),
    clickCount: bigint("click_count", { mode: "number", unsigned: true })
      .notNull()
      .default(0),
    createdBy: char("created_by", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: datetime("updated_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`),
    deletedAt: datetime("deleted_at", { mode: "date", fsp: 3 }),
  },
  (t) => [index("idx_ads_serving").on(t.slotId, t.status, t.startsAt, t.endsAt, t.deletedAt)],
);
