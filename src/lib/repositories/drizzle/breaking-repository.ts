import "server-only";

import crypto from "node:crypto";
import { asc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { breakingNews, breakingNewsSchedule, users } from "@/db/schema";
import type { BreakingNewsRepository } from "@/types/admin";
import type { BreakingNewsItem } from "@/types/news";

export function createDrizzleBreakingRepository(
  db: AppDatabase,
  actorUserId?: string,
): BreakingNewsRepository {
  async function resolveActorId(): Promise<string> {
    if (actorUserId) return actorUserId;
    const [existingActor] = await db
      .select({ id: users.id })
      .from(users)
      .where(isNull(users.deletedAt))
      .limit(1);
    if (!existingActor) {
      throw new Error("No user row exists in `users` for breaking news attribution.");
    }
    return existingActor.id;
  }

  return {
    async listItems(): Promise<BreakingNewsItem[]> {
      const rows = await db
        .select()
        .from(breakingNews)
        .where(isNull(breakingNews.deletedAt))
        .orderBy(asc(breakingNews.priority), asc(breakingNews.sortOrder));

      if (rows.length === 0) return [];
      const ids = rows.map((r) => r.id);
      const schedules = await db
        .select()
        .from(breakingNewsSchedule)
        .where(inArray(breakingNewsSchedule.breakingNewsId, ids));

      const schedById = new Map(schedules.map((s) => [s.breakingNewsId, s]));

      return rows.map((row) => {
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

    async upsertItem(item: BreakingNewsItem): Promise<BreakingNewsItem> {
      const actorId = await resolveActorId();
      const id = item.id || crypto.randomUUID();

      await db.transaction(async (tx) => {
        await tx
          .insert(breakingNews)
          .values({
            id,
            headline: item.headline,
            href: item.href,
            categoryLabel: item.categoryLabel,
            priority: item.priority ?? "normal",
            isActive: item.isActive ?? true,
            isSample: item.isSample,
            createdBy: actorId,
            updatedBy: actorId,
          })
          .onDuplicateKeyUpdate({
            set: {
              headline: sql`VALUES(headline)`,
              href: sql`VALUES(href)`,
              categoryLabel: sql`VALUES(category_label)`,
              priority: sql`VALUES(priority)`,
              isActive: sql`VALUES(is_active)`,
              updatedBy: actorId,
            },
          });

        if (item.startsAt && item.endsAt) {
          await tx
            .delete(breakingNewsSchedule)
            .where(eq(breakingNewsSchedule.breakingNewsId, id));
          await tx.insert(breakingNewsSchedule).values({
            id: crypto.randomUUID(),
            breakingNewsId: id,
            startsAt: new Date(item.startsAt),
            endsAt: new Date(item.endsAt),
            autoExpire: true,
            createdBy: actorId,
          });
        }
      });

      const list = await this.listItems();
      const saved = list.find((entry) => entry.id === id);
      if (!saved) {
        throw new Error(`Breaking news item "${id}" could not be reloaded.`);
      }
      return saved;
    },
  };
}
