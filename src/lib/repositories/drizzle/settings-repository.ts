import "server-only";

import crypto from "node:crypto";
import { desc, eq, sql } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { activityLogs, siteSettings } from "@/db/schema";
import { formatHindiRelativeOrDate, stableUuid } from "@/db/utils";
import { INITIAL_SITE_SETTINGS } from "@/data/admin-mock";
import type {
  ActivityRepository,
  AdminActivityEvent,
  AdminRole,
  SettingsRepository,
  SiteSettingsDraft,
} from "@/types/admin";

function isAdminRole(value: string): value is AdminRole {
  return (
    value === "super_admin" ||
    value === "administrator" ||
    value === "editor" ||
    value === "sub_editor" ||
    value === "reporter" ||
    value === "content_writer" ||
    value === "epaper_manager"
  );
}

export function createDrizzleSettingsRepository(
  db: AppDatabase,
  actorUserId?: string,
): SettingsRepository {
  return {
    async getSettings(): Promise<SiteSettingsDraft> {
      const [row] = await db
        .select()
        .from(siteSettings)
        .where(eq(siteSettings.settingKey, "site_general"))
        .limit(1);

      if (!row) {
        return INITIAL_SITE_SETTINGS;
      }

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
        editorialDeskName:
          extra.editorialDeskName ?? INITIAL_SITE_SETTINGS.editorialDeskName,
        editorialEmail: extra.editorialEmail ?? INITIAL_SITE_SETTINGS.editorialEmail,
      };
    },

    async saveSettings(settings: SiteSettingsDraft): Promise<SiteSettingsDraft> {
      await db
        .insert(siteSettings)
        .values({
          id: stableUuid("site-settings:site_general"),
          settingKey: "site_general",
          siteName: settings.siteName,
          tagline: settings.tagline,
          contactEmail: settings.contactEmail,
          editorialDeskPhone: settings.contactPhone,
          defaultSeoTitle: settings.defaultSeoTitle,
          defaultSeoDescription: settings.defaultSeoDescription,
          extraConfigJson: {
            englishName: settings.englishName,
            logoLabel: settings.logoLabel,
            description: settings.description,
            officeAddress: settings.officeAddress,
            socialLinks: settings.socialLinks,
            editorialDeskName: settings.editorialDeskName,
            editorialEmail: settings.editorialEmail,
          },
          updatedBy: actorUserId ?? null,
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
            updatedBy: actorUserId ?? null,
          },
        });

      return this.getSettings();
    },
  };
}

export function createDrizzleActivityRepository(
  db: AppDatabase,
  actorUserId?: string,
): ActivityRepository {
  return {
    async listEvents(): Promise<AdminActivityEvent[]> {
      const rows = await db
        .select()
        .from(activityLogs)
        .orderBy(desc(activityLogs.createdAt))
        .limit(100);

      return rows.map((row) => ({
        id: row.id,
        userName: row.actorName,
        userRole: isAdminRole(row.actorRoleSlug) ? row.actorRoleSlug : "reporter",
        action: row.action,
        module: row.entityType,
        timestampLabel: formatHindiRelativeOrDate(row.createdAt),
        status: row.status,
        details: row.details ?? undefined,
        isDemo: false as unknown as true,
      }));
    },

    async logEvent(
      event: Omit<AdminActivityEvent, "id">,
    ): Promise<AdminActivityEvent> {
      const id = crypto.randomUUID();
      await db.insert(activityLogs).values({
        id,
        actorUserId: actorUserId ?? null,
        actorName: event.userName,
        actorRoleSlug: event.userRole,
        action: event.action,
        entityType: "news",
        entityLabel: event.module,
        status: event.status,
        details: event.details ?? null,
      });

      return {
        ...event,
        id,
      };
    },
  };
}
