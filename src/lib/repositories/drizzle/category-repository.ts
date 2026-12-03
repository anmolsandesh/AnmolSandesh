import "server-only";

import { asc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { categories, subcategories } from "@/db/schema";
import { stableUuid } from "@/db/utils";
import type { CategoryAdminRepository } from "@/types/admin";
import type { CategoryConfig } from "@/types/news";

export function createDrizzleCategoryRepository(
  db: AppDatabase,
): CategoryAdminRepository {
  async function loadCategories(): Promise<CategoryConfig[]> {
    const catRows = await db
      .select()
      .from(categories)
      .where(isNull(categories.deletedAt))
      .orderBy(asc(categories.navOrder));

    if (catRows.length === 0) return [];

    const catIds = catRows.map((c) => c.id);
    const subRows = await db
      .select()
      .from(subcategories)
      .where(inArray(subcategories.categoryId, catIds))
      .orderBy(asc(subcategories.sortOrder));

    const subsByCategoryId = new Map<string, CategoryConfig["subcategories"]>();
    for (const sub of subRows) {
      if (sub.deletedAt || !sub.isEnabled) continue;
      const list = subsByCategoryId.get(sub.categoryId) ?? [];
      list.push({
        slug: sub.slug,
        name: sub.nameHi,
        href: sub.href,
      });
      subsByCategoryId.set(sub.categoryId, list);
    }

    return catRows.map((c) => ({
      slug: c.slug,
      name: c.nameHi,
      href: c.href,
      description: c.description,
      isEnabled: c.isEnabled,
      subcategories: subsByCategoryId.get(c.id),
    }));
  }

  return {
    async listCategories(): Promise<CategoryConfig[]> {
      return loadCategories();
    },

    async upsertCategory(category: CategoryConfig): Promise<CategoryConfig> {
      const catId = stableUuid(`category:${category.slug}`);
      await db
        .insert(categories)
        .values({
          id: catId,
          slug: category.slug,
          nameHi: category.name,
          nameEn: category.slug,
          href: category.href,
          description: category.description,
          isEnabled: category.isEnabled ?? true,
          isSample: false,
        })
        .onDuplicateKeyUpdate({
          set: {
            nameHi: sql`VALUES(name_hi)`,
            href: sql`VALUES(href)`,
            description: sql`VALUES(description)`,
            isEnabled: sql`VALUES(is_enabled)`,
          },
        });

      const list = await loadCategories();
      const found = list.find((c) => c.slug === category.slug);
      if (!found) {
        throw new Error(`Category "${category.slug}" could not be reloaded.`);
      }
      return found;
    },

    async toggleCategory(slug: string, enabled: boolean): Promise<CategoryConfig> {
      await db
        .update(categories)
        .set({ isEnabled: enabled })
        .where(eq(categories.slug, slug));

      const list = await loadCategories();
      const found = list.find((c) => c.slug === slug);
      if (!found) {
        throw new Error(`Category "${slug}" not found.`);
      }
      return found;
    },
  };
}
