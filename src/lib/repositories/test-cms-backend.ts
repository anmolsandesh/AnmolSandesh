import crypto from "node:crypto";
import {
  INITIAL_ACTIVITY_EVENTS,
  INITIAL_ADMIN_ARTICLES,
  INITIAL_ADMIN_BREAKING,
  INITIAL_ADMIN_CATEGORIES,
  INITIAL_ADMIN_EPAPERS,
  INITIAL_MEDIA_ITEMS,
  INITIAL_SITE_SETTINGS,
} from "@/data/admin-mock";
import { ApiDomainError } from "@/lib/api/response";
import { formatEditionDateHindi } from "@/lib/epaper-service";
import type { AdminActivityEvent, SiteSettingsDraft } from "@/types/admin";
import type {
  BreakingNewsItem,
  CategoryConfig,
  EPaperEdition,
  EPaperPage,
  NewsArticle,
} from "@/types/news";
import type {
  AuditEntryInput,
  CmsBackend,
  ExtendedMediaItem,
  SubcategoryDTO,
} from "./cms-backend";

/**
 * Isolated in-memory CMS backend strictly for unit/integration tests and
 * non-production local mock demonstrations. Never used in live production.
 */
export function createInMemoryCmsBackend(seedWithMockData = true): CmsBackend {
  const articlesStore: NewsArticle[] = seedWithMockData
    ? INITIAL_ADMIN_ARTICLES.map((a) => ({ ...a, content: [...a.content], tags: [...a.tags] }))
    : [];

  const categoriesStore: CategoryConfig[] = seedWithMockData
    ? INITIAL_ADMIN_CATEGORIES.map((c, idx) => ({
        ...c,
        id: `cat-${c.slug}`,
        displayOrder: idx,
        subcategories: c.subcategories ? [...c.subcategories] : undefined,
      }))
    : [];

  const subcategoriesStore: SubcategoryDTO[] = [];
  for (const cat of categoriesStore) {
    (cat.subcategories ?? []).forEach((s, idx) => {
      subcategoriesStore.push({
        id: `sub-${cat.slug}-${s.slug}`,
        categoryId: cat.id!,
        slug: s.slug,
        name: s.name,
        href: s.href,
        kind: cat.slug === "madhya-pradesh" ? "district" : "topic",
        sortOrder: idx,
        isEnabled: true,
      });
    });
  }

  const mediaStore: ExtendedMediaItem[] = seedWithMockData
    ? INITIAL_MEDIA_ITEMS.map((m) => ({
        ...m,
        assetKind: m.mediaType,
        sizeBytes: 1024,
        mimeType: m.mediaType === "pdf" ? "application/pdf" : "image/svg+xml",
      }))
    : [];

  const epaperStore: EPaperEdition[] = seedWithMockData
    ? INITIAL_ADMIN_EPAPERS.map((e) => ({
        ...e,
        pages: e.pages.map((p) => ({ ...p })),
        highlights: [...e.highlights],
        editionsAvailable: [...e.editionsAvailable],
      }))
    : [];

  const breakingStore: Array<BreakingNewsItem & { sortOrder: number }> = seedWithMockData
    ? INITIAL_ADMIN_BREAKING.map((b, idx) => ({ ...b, sortOrder: idx + 1 }))
    : [];

  let settingsStore: SiteSettingsDraft = {
    ...INITIAL_SITE_SETTINGS,
    socialLinks: { ...INITIAL_SITE_SETTINGS.socialLinks },
  };

  const activityStore: AdminActivityEvent[] = seedWithMockData
    ? [...INITIAL_ACTIVITY_EVENTS]
    : [];

  function recordAuditSync(entry: AuditEntryInput): void {
    activityStore.unshift({
      id: `act-${crypto.randomUUID().slice(0, 8)}`,
      userName: entry.actor.name,
      userRole: entry.actor.role,
      action: entry.action,
      module: entry.entityType,
      timestampLabel: new Date().toISOString(),
      status: entry.status,
      details: entry.details,
      isDemo: true,
    });
  }

  return {
    async queryNews(options) {
      const nowMs = Date.now();
      let list = [...articlesStore];

      if (options.publicOnly) {
        list = list.filter((a) => {
          if ((a.status ?? "published") !== "published") return false;
          if (!options.includeSample && a.isSample) return false;
          const pubMs = new Date(a.publishedAt).getTime();
          return Number.isNaN(pubMs) || pubMs <= nowMs;
        });
      } else {
        if (options.status) {
          list = list.filter((a) => (a.status ?? "draft") === options.status);
        }
        if (options.restrictToCreatorId) {
          list = list.filter((a) =>
            options.includePublishedForReporter
              ? a.createdBy === options.restrictToCreatorId || a.status === "published"
              : a.createdBy === options.restrictToCreatorId,
          );
        }
      }

      if (options.createdBy) list = list.filter((a) => a.createdBy === options.createdBy);
      if (options.categorySlug && options.categorySlug !== "all") {
        list = list.filter((a) => a.categorySlug === options.categorySlug);
      }
      if (options.subcategory) {
        list = list.filter((a) => a.subcategory === options.subcategory);
      }
      if (options.author) {
        const aLower = options.author.toLowerCase();
        list = list.filter((a) => a.author.toLowerCase().includes(aLower));
      }
      if (options.q) {
        const q = options.q.toLowerCase();
        list = list.filter(
          (a) =>
            a.title.toLowerCase().includes(q) || a.summary.toLowerCase().includes(q),
        );
      }
      if (options.dateFrom) {
        const fromMs = new Date(`${options.dateFrom}T00:00:00.000Z`).getTime();
        list = list.filter((a) => new Date(a.publishedAt).getTime() >= fromMs);
      }
      if (options.dateTo) {
        const toMs = new Date(`${options.dateTo}T23:59:59.999Z`).getTime();
        list = list.filter((a) => new Date(a.publishedAt).getTime() <= toMs);
      }

      list.sort((a, b) => {
        if (options.sort === "published_at_asc") {
          return new Date(a.publishedAt).getTime() - new Date(b.publishedAt).getTime();
        }
        if (options.sort === "updated_at_desc") {
          return (
            new Date(b.updatedAt ?? b.publishedAt).getTime() -
            new Date(a.updatedAt ?? a.publishedAt).getTime()
          );
        }
        return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
      });

      const totalItems = list.length;
      const offset = (options.page - 1) * options.limit;
      return {
        items: list.slice(offset, offset + options.limit),
        totalItems,
      };
    },

    async getNewsByIdOrSlug(idOrSlug) {
      return (
        articlesStore.find((a) => a.id === idOrSlug || a.slug === idOrSlug) ?? null
      );
    },

    async createNews(input, actor) {
      const cat = categoriesStore.find((c) => c.slug === input.categorySlug);
      if (!cat) {
        throw new ApiDomainError(422, "INVALID_CATEGORY", `श्रेणी "${input.categorySlug}" उपलब्ध नहीं है।`);
      }
      if (articlesStore.some((a) => a.slug === input.slug)) {
        throw new ApiDomainError(409, "DUPLICATE_SLUG", "यह समाचार स्लग पहले से उपयोग में है।");
      }

      const nowIso = new Date().toISOString();
      const created: NewsArticle = {
        id: crypto.randomUUID(),
        slug: input.slug,
        title: input.title,
        subheadline: input.subheadline,
        summary: input.summary,
        content: [...input.content],
        categorySlug: cat.slug,
        categoryName: cat.name,
        subcategory: input.subcategory,
        district: input.district,
        location: input.location,
        imageUrl: input.imageUrl,
        imageAlt: input.imageAlt,
        imageCaption: input.imageCaption,
        imageAttribution: input.imageAttribution,
        additionalImages: input.additionalImages ? [...input.additionalImages] : [],
        socialEmbeds: input.socialEmbeds ? [...input.socialEmbeds] : [],
        publishedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
        publishedTimeLabel: "अभी-अभी",
        author: input.author || actor.name,
        createdBy: actor.userId,
        sourceAttribution: input.sourceAttribution,
        sourceUrl: input.sourceUrl,
        supportingNotes: input.supportingNotes,
        seoTitle: input.seoTitle ?? input.title,
        seoDescription: input.seoDescription ?? input.summary,
        status: "draft",
        readTimeMinutes: input.readTimeMinutes,
        isLead: input.isLead,
        isTopStory: input.isTopStory,
        isBreaking: input.isBreaking,
        isTrending: input.isTrending,
        isSample: false,
        sourceType: input.sourceType,
        tags: [...input.tags],
      };

      articlesStore.unshift(created);
      recordAuditSync({
        actor,
        action: "news.created",
        entityType: "news",
        entityId: created.id,
        entityLabel: created.title,
        status: "success",
      });
      return created;
    },

    async updateNews(id, patch, actor) {
      const idx = articlesStore.findIndex((a) => a.id === id);
      if (idx < 0) throw new ApiDomainError(404, "NOT_FOUND", "समाचार लेख नहीं मिला।");
      const current = articlesStore[idx];

      if (patch.slug && patch.slug !== current.slug && articlesStore.some((a) => a.slug === patch.slug)) {
        throw new ApiDomainError(409, "DUPLICATE_SLUG", "यह स्लग पहले से मौजूद है।");
      }
      let nextCatName = current.categoryName;
      if (patch.categorySlug) {
        const cat = categoriesStore.find((c) => c.slug === patch.categorySlug);
        if (!cat) throw new ApiDomainError(422, "INVALID_CATEGORY", "अमान्य श्रेणी स्लग।");
        nextCatName = cat.name;
      }

      const updated: NewsArticle = {
        ...current,
        ...patch,
        categoryName: nextCatName,
        updatedAt: new Date().toISOString(),
      };
      articlesStore[idx] = updated;
      recordAuditSync({
        actor,
        action: "news.updated",
        entityType: "news",
        entityId: id,
        entityLabel: updated.title,
        status: "info",
      });
      return updated;
    },

    async transitionNewsStatus(id, nextStatus, options, actor) {
      const idx = articlesStore.findIndex((a) => a.id === id);
      if (idx < 0) throw new ApiDomainError(404, "NOT_FOUND", "समाचार लेख नहीं मिला।");
      const current = articlesStore[idx];
      const nowIso = new Date().toISOString();

      const updated: NewsArticle = {
        ...current,
        status: nextStatus,
        editorialFeedback: options.reason ?? current.editorialFeedback,
        scheduledFor:
          nextStatus === "scheduled" ? options.scheduledFor : undefined,
        publishedAt:
          nextStatus === "published" ? current.publishedAt || nowIso : current.publishedAt,
        updatedAt: nowIso,
      };
      articlesStore[idx] = updated;
      recordAuditSync({
        actor,
        action: `news.status.${nextStatus}`,
        entityType: "news",
        entityId: id,
        entityLabel: updated.title,
        status:
          nextStatus === "rejected" || nextStatus === "revision_requested"
            ? "warning"
            : "success",
        details: options.reason,
      });
      return updated;
    },

    async assignNewsReviewer(id, reviewerId, note, actor) {
      const idx = articlesStore.findIndex((a) => a.id === id);
      if (idx < 0) throw new ApiDomainError(404, "NOT_FOUND", "समाचार लेख नहीं मिला।");
      const current = articlesStore[idx];
      const updated: NewsArticle = {
        ...current,
        assignedReviewerId: reviewerId ?? undefined,
        assignedReviewerName: reviewerId ? `Editor (${reviewerId})` : undefined,
        editorialFeedback: note ?? current.editorialFeedback,
        updatedAt: new Date().toISOString(),
      };
      articlesStore[idx] = updated;
      recordAuditSync({
        actor,
        action: "news.reviewer_assigned",
        entityType: "news",
        entityId: id,
        entityLabel: updated.title,
        status: "info",
        details: reviewerId ? `Assigned reviewer ${reviewerId}` : "Reviewer cleared",
      });
      return updated;
    },

    async softDeleteNews(id, actor) {
      const idx = articlesStore.findIndex((a) => a.id === id);
      if (idx < 0) throw new ApiDomainError(404, "NOT_FOUND", "समाचार लेख नहीं मिला।");
      const [removed] = articlesStore.splice(idx, 1);
      recordAuditSync({
        actor,
        action: "news.deleted",
        entityType: "news",
        entityId: id,
        entityLabel: removed.title,
        status: "warning",
      });
    },

    async listCategories(includeDisabled) {
      return categoriesStore
        .filter((c) => includeDisabled || (c.isEnabled ?? true))
        .map((c) => ({
          ...c,
          subcategories: subcategoriesStore
            .filter(
              (s) => s.categoryId === c.id && (includeDisabled || s.isEnabled),
            )
            .map((s) => ({ slug: s.slug, name: s.name, href: s.href })),
        }));
    },

    async getCategoryByIdOrSlug(idOrSlug) {
      const cat = categoriesStore.find((c) => c.id === idOrSlug || c.slug === idOrSlug);
      if (!cat) return null;
      const list = await this.listCategories(true);
      return list.find((c) => c.slug === cat.slug) ?? null;
    },

    async createCategory(input, actor) {
      if (categoriesStore.some((c) => c.slug === input.slug)) {
        throw new ApiDomainError(409, "DUPLICATE_SLUG", "यह श्रेणी स्लग पहले से मौजूद है।");
      }
      const created: CategoryConfig = {
        id: crypto.randomUUID(),
        slug: input.slug,
        name: input.name,
        href: `/category/${input.slug}`,
        description: input.description,
        imageUrl: input.imageUrl,
        displayOrder: input.displayOrder,
        isEnabled: input.isEnabled,
      };
      categoriesStore.push(created);
      recordAuditSync({
        actor,
        action: "category.created",
        entityType: "category",
        entityId: created.id,
        entityLabel: created.name,
        status: "success",
      });
      return created;
    },

    async updateCategory(idOrSlug, patch, actor) {
      const idx = categoriesStore.findIndex(
        (c) => c.id === idOrSlug || c.slug === idOrSlug,
      );
      if (idx < 0) throw new ApiDomainError(404, "NOT_FOUND", "श्रेणी नहीं मिली।");
      const cur = categoriesStore[idx];
      if (patch.slug && patch.slug !== cur.slug && categoriesStore.some((c) => c.slug === patch.slug)) {
        throw new ApiDomainError(409, "DUPLICATE_SLUG", "यह श्रेणी स्लग पहले से मौजूद है।");
      }
      const updated: CategoryConfig = {
        ...cur,
        ...patch,
      };
      categoriesStore[idx] = updated;
      recordAuditSync({
        actor,
        action: "category.updated",
        entityType: "category",
        entityId: cur.id,
        entityLabel: updated.name,
        status: "info",
      });
      return updated;
    },

    async deleteCategory(idOrSlug, actor) {
      const idx = categoriesStore.findIndex(
        (c) => c.id === idOrSlug || c.slug === idOrSlug,
      );
      if (idx < 0) throw new ApiDomainError(404, "NOT_FOUND", "श्रेणी नहीं मिली।");
      const target = categoriesStore[idx];
      if (articlesStore.some((a) => a.categorySlug === target.slug)) {
        throw new ApiDomainError(
          409,
          "CATEGORY_IN_USE",
          "इस श्रेणी में समाचार लेख जुड़े हैं। हटाने के बजाय श्रेणी को निष्क्रिय करें।",
        );
      }
      categoriesStore.splice(idx, 1);
      recordAuditSync({
        actor,
        action: "category.deleted",
        entityType: "category",
        entityId: target.id,
        entityLabel: target.name,
        status: "warning",
      });
    },

    async listSubcategories(categoryIdOrSlug) {
      const cat = categoriesStore.find(
        (c) => c.id === categoryIdOrSlug || c.slug === categoryIdOrSlug,
      );
      if (!cat) throw new ApiDomainError(404, "NOT_FOUND", "मूल श्रेणी नहीं मिली।");
      return subcategoriesStore.filter((s) => s.categoryId === cat.id);
    },

    async createSubcategory(categoryIdOrSlug, input, actor) {
      const cat = categoriesStore.find(
        (c) => c.id === categoryIdOrSlug || c.slug === categoryIdOrSlug,
      );
      if (!cat) throw new ApiDomainError(404, "NOT_FOUND", "मूल श्रेणी नहीं मिली।");
      if (subcategoriesStore.some((s) => s.categoryId === cat.id && s.slug === input.slug)) {
        throw new ApiDomainError(409, "DUPLICATE_SLUG", "यह उप-श्रेणी स्लग पहले से मौजूद है।");
      }
      const sub: SubcategoryDTO = {
        id: crypto.randomUUID(),
        categoryId: cat.id!,
        slug: input.slug,
        name: input.name,
        href: `/category/${cat.slug}?sub=${input.slug}`,
        kind: input.kind,
        sortOrder: input.sortOrder,
        isEnabled: input.isEnabled,
      };
      subcategoriesStore.push(sub);
      recordAuditSync({
        actor,
        action: "subcategory.created",
        entityType: "category",
        entityId: sub.id,
        entityLabel: `${cat.name} / ${sub.name}`,
        status: "success",
      });
      return sub;
    },

    async updateSubcategory(categoryIdOrSlug, subId, patch, actor) {
      const cat = categoriesStore.find(
        (c) => c.id === categoryIdOrSlug || c.slug === categoryIdOrSlug,
      );
      if (!cat) throw new ApiDomainError(404, "NOT_FOUND", "मूल श्रेणी नहीं मिली।");
      const idx = subcategoriesStore.findIndex(
        (s) => s.id === subId && s.categoryId === cat.id,
      );
      if (idx < 0) throw new ApiDomainError(404, "NOT_FOUND", "उप-श्रेणी नहीं मिली।");
      subcategoriesStore[idx] = { ...subcategoriesStore[idx], ...patch };
      recordAuditSync({
        actor,
        action: "subcategory.updated",
        entityType: "category",
        entityId: subId,
        entityLabel: subcategoriesStore[idx].name,
        status: "info",
      });
      return subcategoriesStore[idx];
    },

    async deleteSubcategory(categoryIdOrSlug, subId, actor) {
      const cat = categoriesStore.find(
        (c) => c.id === categoryIdOrSlug || c.slug === categoryIdOrSlug,
      );
      if (!cat) throw new ApiDomainError(404, "NOT_FOUND", "मूल श्रेणी नहीं मिली।");
      const idx = subcategoriesStore.findIndex(
        (s) => s.id === subId && s.categoryId === cat.id,
      );
      if (idx < 0) throw new ApiDomainError(404, "NOT_FOUND", "उप-श्रेणी नहीं मिली।");
      const [removed] = subcategoriesStore.splice(idx, 1);
      recordAuditSync({
        actor,
        action: "subcategory.deleted",
        entityType: "category",
        entityId: subId,
        entityLabel: removed.name,
        status: "warning",
      });
    },

    async queryMedia(options) {
      let list = [...mediaStore];
      if (options.kind) list = list.filter((m) => m.mediaType === options.kind);
      if (options.q) {
        const q = options.q.toLowerCase();
        list = list.filter(
          (m) =>
            m.filename.toLowerCase().includes(q) || m.altText.toLowerCase().includes(q),
        );
      }
      const totalItems = list.length;
      const offset = (options.page - 1) * options.limit;
      return { items: list.slice(offset, offset + options.limit), totalItems };
    },

    async getMediaById(id) {
      return mediaStore.find((m) => m.id === id) ?? null;
    },

    async createMedia(input, actor) {
      const item: ExtendedMediaItem = {
        id: crypto.randomUUID(),
        filename: input.filename,
        url: input.publicUrl,
        mediaType: input.assetKind,
        assetKind: input.assetKind,
        storageKey: input.storageKey,
        checksumSha256: input.checksumSha256,
        sizeBytes: input.sizeBytes,
        mimeType: input.mimeType,
        width: input.width ?? undefined,
        height: input.height ?? undefined,
        dimensions:
          input.width && input.height
            ? `${input.width} × ${input.height}`
            : input.assetKind === "pdf"
              ? "PDF दस्तावेज़"
              : "मीडिया फ़ाइल",
        sizeLabel: `${Math.max(1, Math.round(input.sizeBytes / 1024))} KB`,
        altText: input.altText,
        caption: input.caption,
        attribution: input.attribution,
        uploadedBy: actor.userId,
        uploadedAtLabel: "अभी अपलोड किया गया",
        isLocalPreviewOnly: input.isSample,
      };
      mediaStore.unshift(item);
      recordAuditSync({
        actor,
        action: "media.uploaded",
        entityType: "media",
        entityId: item.id,
        entityLabel: item.filename,
        status: "success",
      });
      return item;
    },

    async updateMedia(id, patch, actor) {
      const idx = mediaStore.findIndex((m) => m.id === id);
      if (idx < 0) throw new ApiDomainError(404, "NOT_FOUND", "मीडिया फ़ाइल नहीं मिली।");
      mediaStore[idx] = { ...mediaStore[idx], ...patch };
      recordAuditSync({
        actor,
        action: "media.updated",
        entityType: "media",
        entityId: id,
        entityLabel: mediaStore[idx].filename,
        status: "info",
      });
      return mediaStore[idx];
    },

    async deleteMedia(id, actor) {
      const idx = mediaStore.findIndex((m) => m.id === id);
      if (idx < 0) throw new ApiDomainError(404, "NOT_FOUND", "मीडिया फ़ाइल नहीं मिली।");
      const [removed] = mediaStore.splice(idx, 1);
      recordAuditSync({
        actor,
        action: "media.deleted",
        entityType: "media",
        entityId: id,
        entityLabel: removed.filename,
        status: "warning",
      });
    },

    async queryEpaperEditions(options) {
      let list = [...epaperStore];
      if (options.publicOnly) {
        list = list.filter(
          (e) => e.status === "published" && (options.includeSample || !e.isSample),
        );
      } else if (options.status) {
        list = list.filter((e) => e.status === options.status);
      }
      if (options.city) list = list.filter((e) => e.cityEdition === options.city);
      if (options.date) list = list.filter((e) => e.publicationDate === options.date);
      list.sort((a, b) => b.publicationDate.localeCompare(a.publicationDate));
      const totalItems = list.length;
      const offset = (options.page - 1) * options.limit;
      return { items: list.slice(offset, offset + options.limit), totalItems };
    },

    async getEpaperByIdOrDate(idOrDate) {
      return (
        epaperStore.find((e) => e.id === idOrDate || e.publicationDate === idOrDate) ??
        null
      );
    },

    async createEpaperEdition(input, actor) {
      if (
        epaperStore.some(
          (e) =>
            e.publicationDate === input.publicationDate &&
            (e.cityEdition ?? "भोपाल") === input.cityEdition,
        )
      ) {
        throw new ApiDomainError(
          409,
          "DUPLICATE_EDITION",
          "इस तिथि व शहर के लिए ई-पेपर संस्करण पहले से मौजूद है।",
        );
      }
      const pages: EPaperPage[] = (input.pages ?? []).map((p, idx) => ({
        id: crypto.randomUUID(),
        pageNumber: idx + 1,
        title: p.title,
        sectionLabel: p.sectionLabel,
        imageUrl: p.imageUrl,
        thumbnailUrl: p.thumbnailUrl,
        width: p.width,
        height: p.height,
      }));
      if (input.status === "published" && pages.length === 0) {
        throw new ApiDomainError(
          422,
          "EPAPER_INCOMPLETE",
          "प्रकाशित करने के लिए कम से कम 1 पृष्ठ होना आवश्यक है।",
        );
      }
      const ed: EPaperEdition = {
        id: crypto.randomUUID(),
        publicationDate: input.publicationDate,
        editionName: input.editionName,
        editionNumber: input.editionNumber,
        cityEdition: input.cityEdition,
        dateLabel: `${formatEditionDateHindi(input.publicationDate)} • ${pages.length} पृष्ठ`,
        pageCount: pages.length,
        coverUrl: input.coverUrl,
        pdfUrl: input.pdfUrl,
        allowDownload: input.allowDownload,
        status: input.status,
        pages,
        highlights: input.highlights,
        editionsAvailable: input.editionsAvailable,
        isSample: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      epaperStore.unshift(ed);
      recordAuditSync({
        actor,
        action: "epaper.created",
        entityType: "epaper",
        entityId: ed.id,
        entityLabel: `${ed.publicationDate} (${ed.cityEdition})`,
        status: "success",
      });
      return ed;
    },

    async updateEpaperEdition(id, patch, actor) {
      const idx = epaperStore.findIndex((e) => e.id === id);
      if (idx < 0) throw new ApiDomainError(404, "NOT_FOUND", "ई-पेपर संस्करण नहीं मिला।");
      const updated = { ...epaperStore[idx], ...patch, updatedAt: new Date().toISOString() };
      epaperStore[idx] = updated;
      recordAuditSync({
        actor,
        action: "epaper.updated",
        entityType: "epaper",
        entityId: id,
        entityLabel: updated.editionName,
        status: "info",
      });
      return updated;
    },

    async deleteEpaperEdition(id, actor) {
      const idx = epaperStore.findIndex((e) => e.id === id);
      if (idx < 0) throw new ApiDomainError(404, "NOT_FOUND", "ई-पेपर संस्करण नहीं मिला।");
      const [removed] = epaperStore.splice(idx, 1);
      recordAuditSync({
        actor,
        action: "epaper.deleted",
        entityType: "epaper",
        entityId: id,
        entityLabel: removed.publicationDate,
        status: "warning",
      });
    },

    async addEpaperPage(editionId, input, actor) {
      const ed = epaperStore.find((e) => e.id === editionId);
      if (!ed) throw new ApiDomainError(404, "NOT_FOUND", "ई-पेपर संस्करण नहीं मिला।");
      const pg: EPaperPage = {
        id: crypto.randomUUID(),
        pageNumber: ed.pages.length + 1,
        title: input.title,
        sectionLabel: input.sectionLabel,
        imageUrl: input.imageUrl,
        thumbnailUrl: input.thumbnailUrl,
        width: input.width,
        height: input.height,
      };
      ed.pages.push(pg);
      ed.pageCount = ed.pages.length;
      recordAuditSync({
        actor,
        action: "epaper.page_added",
        entityType: "epaper",
        entityId: editionId,
        entityLabel: `${ed.publicationDate} प.${pg.pageNumber}`,
        status: "success",
      });
      return ed;
    },

    async updateEpaperPage(editionId, pageId, patch, actor) {
      const ed = epaperStore.find((e) => e.id === editionId);
      if (!ed) throw new ApiDomainError(404, "NOT_FOUND", "ई-पेपर संस्करण नहीं मिला।");
      const pg = ed.pages.find((p) => p.id === pageId);
      if (!pg) throw new ApiDomainError(404, "NOT_FOUND", "ई-पेपर पृष्ठ नहीं मिला।");
      Object.assign(pg, patch);
      recordAuditSync({
        actor,
        action: "epaper.page_updated",
        entityType: "epaper",
        entityId: pageId,
        entityLabel: pg.title,
        status: "info",
      });
      return ed;
    },

    async deleteEpaperPage(editionId, pageId, actor) {
      const ed = epaperStore.find((e) => e.id === editionId);
      if (!ed) throw new ApiDomainError(404, "NOT_FOUND", "ई-पेपर संस्करण नहीं मिला।");
      const remaining = ed.pages.filter((p) => p.id !== pageId);
      if (remaining.length === ed.pages.length) {
        throw new ApiDomainError(404, "NOT_FOUND", "ई-पेपर पृष्ठ नहीं मिला।");
      }
      if (ed.status === "published" && remaining.length === 0) {
        throw new ApiDomainError(422, "EPAPER_INCOMPLETE", "प्रकाशित अंक से अंतिम पृष्ठ नहीं हटाया जा सकता।");
      }
      ed.pages = remaining.map((p, idx) => ({ ...p, pageNumber: idx + 1 }));
      ed.pageCount = ed.pages.length;
      recordAuditSync({
        actor,
        action: "epaper.page_deleted",
        entityType: "epaper",
        entityId: pageId,
        entityLabel: ed.publicationDate,
        status: "warning",
      });
      return ed;
    },

    async reorderEpaperPages(editionId, orderedPageIds, actor) {
      const ed = epaperStore.find((e) => e.id === editionId);
      if (!ed) throw new ApiDomainError(404, "NOT_FOUND", "ई-पेपर संस्करण नहीं मिला।");
      const map = new Map(ed.pages.map((p) => [p.id, p]));
      if (orderedPageIds.length !== ed.pages.length || orderedPageIds.some((id) => !map.has(id))) {
        throw new ApiDomainError(422, "INVALID_PAGE_SET", "पृष्ठ ID सूची अमान्य है।");
      }
      ed.pages = orderedPageIds.map((id, idx) => ({ ...map.get(id)!, pageNumber: idx + 1 }));
      recordAuditSync({
        actor,
        action: "epaper.pages_reordered",
        entityType: "epaper",
        entityId: editionId,
        entityLabel: ed.publicationDate,
        status: "info",
      });
      return ed.pages;
    },

    async attachEpaperPdf(editionId, pdfUrl, allowDownload, actor) {
      const ed = epaperStore.find((e) => e.id === editionId);
      if (!ed) throw new ApiDomainError(404, "NOT_FOUND", "ई-पेपर संस्करण नहीं मिला।");
      ed.pdfUrl = pdfUrl;
      ed.allowDownload = allowDownload;
      recordAuditSync({
        actor,
        action: "epaper.pdf_attached",
        entityType: "epaper",
        entityId: editionId,
        entityLabel: ed.publicationDate,
        status: "success",
      });
      return ed;
    },

    async publishEpaperEdition(editionId, nextStatus, actor) {
      const ed = epaperStore.find((e) => e.id === editionId);
      if (!ed) throw new ApiDomainError(404, "NOT_FOUND", "ई-पेपर संस्करण नहीं मिला।");
      if (nextStatus === "published") {
        const sorted = ed.pages.map((p) => p.pageNumber).sort((a, b) => a - b);
        const contiguous = sorted.length >= 1 && sorted.every((n, i) => n === i + 1);
        if (!contiguous || !ed.coverUrl) {
          throw new ApiDomainError(
            422,
            "EPAPER_INCOMPLETE",
            "ई-पेपर प्रकाशित करने के लिए कवर चित्र तथा क्रमबद्ध (1..N) पृष्ठ आवश्यक हैं।",
          );
        }
      }
      ed.status = nextStatus;
      recordAuditSync({
        actor,
        action: `epaper.${nextStatus}`,
        entityType: "epaper",
        entityId: editionId,
        entityLabel: ed.publicationDate,
        status: "success",
      });
      return ed;
    },

    async queryBreakingNews(options) {
      const nowMs = (options.now ?? new Date()).getTime();
      return breakingStore
        .filter((item) => {
          if (!options.publicOnly) return true;
          if (item.isActive === false) return false;
          if (!options.includeSample && item.isSample) return false;
          if (item.startsAt && nowMs < new Date(item.startsAt).getTime()) return false;
          if (item.endsAt && nowMs > new Date(item.endsAt).getTime()) return false;
          return true;
        })
        .sort((a, b) => a.sortOrder - b.sortOrder);
    },

    async createBreakingNews(input, actor) {
      const created = {
        id: crypto.randomUUID(),
        headline: input.headline,
        href: input.href,
        categoryLabel: input.categoryLabel,
        priority: input.priority,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        isSample: false,
      };
      breakingStore.unshift(created);
      recordAuditSync({
        actor,
        action: "breaking.created",
        entityType: "breaking",
        entityId: created.id,
        entityLabel: created.headline,
        status: "success",
      });
      return created;
    },

    async updateBreakingNews(id, patch, actor) {
      const idx = breakingStore.findIndex((b) => b.id === id);
      if (idx < 0) throw new ApiDomainError(404, "NOT_FOUND", "ब्रेकिंग न्यूज़ आइटम नहीं मिला।");
      breakingStore[idx] = { ...breakingStore[idx], ...patch };
      recordAuditSync({
        actor,
        action: "breaking.updated",
        entityType: "breaking",
        entityId: id,
        entityLabel: breakingStore[idx].headline,
        status: "info",
      });
      return breakingStore[idx];
    },

    async deleteBreakingNews(id, actor) {
      const idx = breakingStore.findIndex((b) => b.id === id);
      if (idx < 0) throw new ApiDomainError(404, "NOT_FOUND", "ब्रेकिंग न्यूज़ आइटम नहीं मिला।");
      const [removed] = breakingStore.splice(idx, 1);
      recordAuditSync({
        actor,
        action: "breaking.deleted",
        entityType: "breaking",
        entityId: id,
        entityLabel: removed.headline,
        status: "warning",
      });
    },

    async getSettings() {
      return {
        ...settingsStore,
        socialLinks: { ...settingsStore.socialLinks },
      };
    },

    async updateSettings(patch, actor) {
      settingsStore = {
        ...settingsStore,
        ...patch,
        socialLinks: {
          ...settingsStore.socialLinks,
          ...(patch.socialLinks ?? {}),
        },
      };
      recordAuditSync({
        actor,
        action: "settings.updated",
        entityType: "settings",
        entityLabel: settingsStore.siteName,
        status: "success",
      });
      return this.getSettings();
    },

    async listActivityLogs(limit = 100) {
      return activityStore.slice(0, limit);
    },

    async recordAudit(entry) {
      recordAuditSync(entry);
    },
  };
}
