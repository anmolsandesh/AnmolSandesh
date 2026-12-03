import "server-only";

import {
  INITIAL_ACTIVITY_EVENTS,
  INITIAL_ADMIN_ARTICLES,
  INITIAL_ADMIN_BREAKING,
  INITIAL_ADMIN_CATEGORIES,
  INITIAL_ADMIN_EPAPERS,
  INITIAL_ADMIN_USERS,
  INITIAL_MEDIA_ITEMS,
  INITIAL_SITE_SETTINGS,
} from "@/data/admin-mock";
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

export function createMockNewsRepository(): NewsCmsRepository {
  const store = [...INITIAL_ADMIN_ARTICLES];
  return {
    async listArticles() {
      return [...store];
    },
    async saveArticle(article) {
      const idx = store.findIndex((item) => item.id === article.id);
      if (idx >= 0) store[idx] = article;
      else store.unshift(article);
      return article;
    },
    async transitionStatus(id, status, feedback) {
      const idx = store.findIndex((item) => item.id === id);
      if (idx < 0) throw new Error(`Mock article "${id}" not found.`);
      const updated = {
        ...store[idx],
        status,
        editorialFeedback: feedback ?? store[idx].editorialFeedback,
      };
      store[idx] = updated;
      return updated;
    },
  };
}

export function createMockCategoryRepository(): CategoryAdminRepository {
  const store = [...INITIAL_ADMIN_CATEGORIES];
  return {
    async listCategories() {
      return [...store];
    },
    async upsertCategory(category) {
      const idx = store.findIndex((c) => c.slug === category.slug);
      if (idx >= 0) store[idx] = category;
      else store.push(category);
      return category;
    },
    async toggleCategory(slug, enabled) {
      const idx = store.findIndex((c) => c.slug === slug);
      if (idx < 0) throw new Error(`Mock category "${slug}" not found.`);
      store[idx] = { ...store[idx], isEnabled: enabled };
      return store[idx];
    },
  };
}

export function createMockMediaRepository(): MediaRepository {
  const store = [...INITIAL_MEDIA_ITEMS];
  return {
    async listMedia() {
      return [...store];
    },
    async saveMediaMetadata(item) {
      const idx = store.findIndex((m) => m.id === item.id);
      if (idx >= 0) store[idx] = item;
      else store.unshift(item);
      return item;
    },
  };
}

export function createMockEpaperRepository(): EpaperCmsRepository {
  const store = [...INITIAL_ADMIN_EPAPERS];
  return {
    async listEditions() {
      return [...store];
    },
    async saveEdition(edition) {
      const idx = store.findIndex((e) => e.id === edition.id);
      if (idx >= 0) store[idx] = edition;
      else store.unshift(edition);
      return edition;
    },
    async updateStatus(id, status) {
      const idx = store.findIndex((e) => e.id === id);
      if (idx < 0) throw new Error(`Mock E-Paper "${id}" not found.`);
      store[idx] = { ...store[idx], status };
      return store[idx];
    },
  };
}

export function createMockBreakingRepository(): BreakingNewsRepository {
  const store = [...INITIAL_ADMIN_BREAKING];
  return {
    async listItems() {
      return [...store];
    },
    async upsertItem(item) {
      const idx = store.findIndex((b) => b.id === item.id);
      if (idx >= 0) store[idx] = item;
      else store.unshift(item);
      return item;
    },
  };
}

export function createMockUserRepository(): UserAdminRepository {
  const store = [...INITIAL_ADMIN_USERS];
  return {
    async listUsers() {
      return [...store];
    },
    async upsertUser(user) {
      const idx = store.findIndex((u) => u.id === user.id);
      if (idx >= 0) store[idx] = user;
      else store.push(user);
      return user;
    },
  };
}

export function createMockActivityRepository(): ActivityRepository {
  const store = [...INITIAL_ACTIVITY_EVENTS];
  return {
    async listEvents() {
      return [...store];
    },
    async logEvent(event) {
      const created = { ...event, id: `act-mock-${store.length + 1}` };
      store.unshift(created);
      return created;
    },
  };
}

export function createMockSettingsRepository(): SettingsRepository {
  let current = { ...INITIAL_SITE_SETTINGS };
  return {
    async getSettings() {
      return current;
    },
    async saveSettings(settings) {
      current = settings;
      return current;
    },
  };
}
