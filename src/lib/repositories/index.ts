import "server-only";

import { getDatabaseRuntimeConfig, getDb, type DataSourceMode } from "@/db";
import type {
  ActivityRepository,
  BreakingNewsRepository,
  CategoryAdminRepository,
  EpaperCmsRepository,
  MediaRepository,
  NewsCmsRepository,
  SettingsRepository,
  UserAdminRepository,
} from "@/types/admin";
import { createDrizzleBreakingRepository } from "./drizzle/breaking-repository";
import { createDrizzleCategoryRepository } from "./drizzle/category-repository";
import { createDrizzleEpaperRepository } from "./drizzle/epaper-repository";
import { createDrizzleMediaRepository } from "./drizzle/media-repository";
import { createDrizzleNewsRepository } from "./drizzle/news-repository";
import {
  createDrizzleActivityRepository,
  createDrizzleSettingsRepository,
} from "./drizzle/settings-repository";
import {
  createMockActivityRepository,
  createMockBreakingRepository,
  createMockCategoryRepository,
  createMockEpaperRepository,
  createMockMediaRepository,
  createMockNewsRepository,
  createMockSettingsRepository,
  createMockUserRepository,
} from "./mock-adapters";

export interface CmsRepositoryBundle {
  mode: DataSourceMode;
  news: NewsCmsRepository;
  categories: CategoryAdminRepository;
  media: MediaRepository;
  epaper: EpaperCmsRepository;
  breaking: BreakingNewsRepository;
  settings: SettingsRepository;
  activity: ActivityRepository;
  /**
   * User governance intentionally remains mock-backed until Phase 6B
   * implements real password hashing, sessions, and server RBAC.
   */
  users: UserAdminRepository;
}

export const REPOSITORY_ADAPTER_STATUS = {
  news: { drizzleMySqlReady: true, mockFallbackAvailable: true },
  categories: { drizzleMySqlReady: true, mockFallbackAvailable: true },
  media: { drizzleMySqlReady: true, mockFallbackAvailable: true },
  epaper: { drizzleMySqlReady: true, mockFallbackAvailable: true },
  breaking: { drizzleMySqlReady: true, mockFallbackAvailable: true },
  settings: { drizzleMySqlReady: true, mockFallbackAvailable: true },
  activity: { drizzleMySqlReady: true, mockFallbackAvailable: true },
  users: {
    drizzleMySqlReady: false,
    mockFallbackAvailable: true,
    deferredUntil: "Phase 6B Authentication & Server RBAC",
  },
} as const;

export function getActiveDataSourceMode(): DataSourceMode {
  return getDatabaseRuntimeConfig().dataSourceMode;
}

/**
 * Controlled adapter factory: selects MySQL/Drizzle adapters only when
 * `DATA_SOURCE_MODE=mysql` and `DATABASE_URL` is configured; otherwise defaults
 * safely to mock adapters so existing public/demo behavior never breaks.
 */
export function getCmsRepositories(actorUserId?: string): CmsRepositoryBundle {
  const mode = getActiveDataSourceMode();
  const db = mode === "mysql" ? getDb() : null;

  if (mode === "mysql" && db) {
    return {
      mode: "mysql",
      news: createDrizzleNewsRepository(db, actorUserId),
      categories: createDrizzleCategoryRepository(db),
      media: createDrizzleMediaRepository(db, actorUserId),
      epaper: createDrizzleEpaperRepository(db, actorUserId),
      breaking: createDrizzleBreakingRepository(db, actorUserId),
      settings: createDrizzleSettingsRepository(db, actorUserId),
      activity: createDrizzleActivityRepository(db, actorUserId),
      users: createMockUserRepository(),
    };
  }

  return {
    mode: "mock",
    news: createMockNewsRepository(),
    categories: createMockCategoryRepository(),
    media: createMockMediaRepository(),
    epaper: createMockEpaperRepository(),
    breaking: createMockBreakingRepository(),
    settings: createMockSettingsRepository(),
    activity: createMockActivityRepository(),
    users: createMockUserRepository(),
  };
}
