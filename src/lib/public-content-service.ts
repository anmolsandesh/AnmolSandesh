import { connection } from "next/server";
import { getCategoryBySlug as getMockCategoryBySlug, PRIMARY_CATEGORIES } from "@/data/categories";
import {
  SAMPLE_BREAKING_NEWS,
  SAMPLE_EPAPER,
  SAMPLE_PHOTOS,
  SAMPLE_VIDEOS,
  TRENDING_TOPICS,
} from "@/data/mock-news";
import { getDatabaseRuntimeConfig } from "@/db/config";
import {
  getAdjacentEditions as getMockAdjacentEditions,
  getEditionByDate as getMockEditionByDate,
  getLatestPublishedEdition as getMockLatestPublishedEdition,
  getPublishedEditions as getMockPublishedEditions,
  isValidIsoDate,
} from "@/lib/epaper-service";
import {
  getAllArticles as getMockArticles,
  getArticleBySlug as getMockArticleBySlug,
  getArticlesByCategory as getMockArticlesByCategory,
  getHomepageData as getMockHomepageData,
  getLatestArticles as getMockLatestArticles,
  getRelatedArticles as getMockRelatedArticles,
  searchArticles as searchMockArticles,
} from "@/lib/news-service";
import { resolveCmsBackendForPublicRead } from "@/lib/repositories/cms-resolver";
import type {
  BreakingNewsItem,
  CategoryConfig,
  EPaperEdition,
  NewsArticle,
} from "@/types/news";

async function deferToRequestWhenMysql(): Promise<void> {
  const config = getDatabaseRuntimeConfig();
  if (config.dataSourceMode === "mysql") {
    try {
      await connection();
    } catch {
      // Safe outside Next.js request rendering scope (e.g. unit tests)
    }
  }
}

export async function getPublicNewsFeed(options: {
  page?: number;
  limit?: number;
  categorySlug?: string;
} = {}): Promise<{ items: NewsArticle[]; totalItems: number; source: "mysql" | "mock" }> {
  await deferToRequestWhenMysql();
  const config = getDatabaseRuntimeConfig();
  if (config.dataSourceMode !== "mysql") {
    const mock = getMockArticles().filter((a) =>
      options.categorySlug ? a.categorySlug === options.categorySlug : true,
    );
    const page = options.page ?? 1;
    const limit = options.limit ?? 20;
    const start = (page - 1) * limit;
    return {
      items: mock.slice(start, start + limit),
      totalItems: mock.length,
      source: "mock",
    };
  }

  const backend = resolveCmsBackendForPublicRead();
  const result = await backend.queryNews({
    page: options.page ?? 1,
    limit: options.limit ?? 20,
    categorySlug: options.categorySlug,
    sort: "published_at_desc",
    publicOnly: true,
    includeSample: config.includeSampleContent,
  });
  return { ...result, source: "mysql" };
}

export async function getPublicAllArticlesAsync(limit = 50): Promise<NewsArticle[]> {
  const feed = await getPublicNewsFeed({ page: 1, limit });
  return feed.items;
}

export async function getPublicHomepageDataAsync() {
  await deferToRequestWhenMysql();
  const config = getDatabaseRuntimeConfig();
  if (config.dataSourceMode !== "mysql") {
    return getMockHomepageData();
  }

  const backend = resolveCmsBackendForPublicRead();
  const [articlesRes, breakingList, epapersRes] = await Promise.all([
    backend.queryNews({
      page: 1,
      limit: 60,
      sort: "published_at_desc",
      publicOnly: true,
      includeSample: config.includeSampleContent,
    }),
    backend.queryBreakingNews({
      publicOnly: true,
      includeSample: config.includeSampleContent,
    }),
    backend.queryEpaperEditions({
      page: 1,
      limit: 5,
      publicOnly: true,
      includeSample: config.includeSampleContent,
    }),
  ]);

  const all = articlesRes.items;
  const leadArticle: NewsArticle | undefined = all.find((a) => a.isLead) ?? all[0];
  const topStories = leadArticle
    ? all.filter((a) => a.id !== leadArticle.id && a.isTopStory).slice(0, 4)
    : [];
  const latestNews = leadArticle
    ? all.filter((a) => a.id !== leadArticle.id).slice(0, 6)
    : [];

  const latestEdition = epapersRes.items[0];
  const epaperSummary = latestEdition
    ? {
        editionName: latestEdition.editionName,
        publicationDate: latestEdition.publicationDate,
        dateLabel: latestEdition.dateLabel,
        coverUrl: latestEdition.coverUrl,
        highlights: latestEdition.highlights,
        editionsAvailable: latestEdition.editionsAvailable,
      }
    : SAMPLE_EPAPER;

  return {
    leadArticle,
    topStories: topStories.length > 0 ? topStories : latestNews.slice(0, 4),
    latestNews,
    nationalNews: all.filter((a) => a.categorySlug === "desh").slice(0, 4),
    mpNews: all.filter((a) => a.categorySlug === "madhya-pradesh"),
    politicsNews: all.filter((a) => a.categorySlug === "rajneeti"),
    worldNews: all.filter((a) => a.categorySlug === "duniya"),
    businessAndTechNews: all.filter(
      (a) => a.categorySlug === "business" || a.categorySlug === "technology",
    ),
    entertainmentAndReligionNews: all.filter(
      (a) => a.categorySlug === "manoranjan" || a.categorySlug === "dharma",
    ),
    sportsAndEducationNews: all.filter(
      (a) => a.categorySlug === "khel" || a.categorySlug === "shiksha",
    ),
    breakingNews: breakingList,
    trendingTopics: TRENDING_TOPICS,
    videos: SAMPLE_VIDEOS,
    photos: SAMPLE_PHOTOS,
    epaper: epaperSummary,
  };
}

export async function getPublicArticleBySlugAsync(
  slug: string,
): Promise<NewsArticle | null> {
  await deferToRequestWhenMysql();
  const config = getDatabaseRuntimeConfig();
  if (config.dataSourceMode !== "mysql") {
    return getMockArticleBySlug(slug) ?? null;
  }
  const backend = resolveCmsBackendForPublicRead();
  const found = await backend.getNewsByIdOrSlug(slug);
  if (!found || found.status !== "published") return null;
  if (!config.includeSampleContent && found.isSample) return null;
  return found;
}

export async function getPublicRelatedAndLatestAsync(
  article: NewsArticle,
  limit = 4,
): Promise<{ related: NewsArticle[]; latest: NewsArticle[] }> {
  await deferToRequestWhenMysql();
  const config = getDatabaseRuntimeConfig();
  if (config.dataSourceMode !== "mysql") {
    return {
      related: getMockRelatedArticles(article, limit),
      latest: getMockLatestArticles(article.id, limit),
    };
  }

  const backend = resolveCmsBackendForPublicRead();
  const res = await backend.queryNews({
    page: 1,
    limit: 30,
    sort: "published_at_desc",
    publicOnly: true,
    includeSample: config.includeSampleContent,
  });

  const others = res.items.filter((a) => a.id !== article.id);
  const sameCategory = others.filter((a) => a.categorySlug === article.categorySlug);
  const diffCategory = others.filter((a) => a.categorySlug !== article.categorySlug);
  return {
    related: [...sameCategory, ...diffCategory].slice(0, limit),
    latest: others.slice(0, limit),
  };
}

export async function getPublicCategoryBySlugAsync(
  slug: string,
): Promise<CategoryConfig | null> {
  await deferToRequestWhenMysql();
  const config = getDatabaseRuntimeConfig();
  if (config.dataSourceMode !== "mysql") {
    return getMockCategoryBySlug(slug) ?? null;
  }
  const backend = resolveCmsBackendForPublicRead();
  const cat = await backend.getCategoryByIdOrSlug(slug);
  if (!cat || cat.isEnabled === false) return null;
  return cat;
}

export async function getPublicCategoriesAsync(): Promise<CategoryConfig[]> {
  await deferToRequestWhenMysql();
  const config = getDatabaseRuntimeConfig();
  if (config.dataSourceMode !== "mysql") {
    return PRIMARY_CATEGORIES;
  }
  const backend = resolveCmsBackendForPublicRead();
  return backend.listCategories(false);
}

export async function getPublicCategoryArticlesAsync(
  categorySlug: string,
  district?: string,
  subSlug?: string,
): Promise<NewsArticle[]> {
  await deferToRequestWhenMysql();
  const config = getDatabaseRuntimeConfig();
  if (config.dataSourceMode !== "mysql") {
    return getMockArticlesByCategory(categorySlug, { district, subSlug });
  }
  const backend = resolveCmsBackendForPublicRead();
  const res = await backend.queryNews({
    page: 1,
    limit: 50,
    categorySlug: categorySlug === "all" || categorySlug === "home" ? undefined : categorySlug,
    sort: "published_at_desc",
    publicOnly: true,
    includeSample: config.includeSampleContent,
  });

  let filtered = res.items;
  if (district) {
    filtered = filtered.filter((a) => a.district === district || a.tags.includes(district));
  } else if (subSlug) {
    const category = await backend.getCategoryByIdOrSlug(categorySlug);
    const matchedSub = category?.subcategories?.find((s) => s.slug === subSlug);
    const subName = matchedSub?.name;
    filtered = filtered.filter(
      (a) => a.subcategory === subSlug || (subName ? a.subcategory === subName : false),
    );
  }
  return filtered;
}

export async function searchPublicArticlesAsync(query: string): Promise<NewsArticle[]> {
  await deferToRequestWhenMysql();
  const config = getDatabaseRuntimeConfig();
  if (config.dataSourceMode !== "mysql") {
    return searchMockArticles(query);
  }
  const backend = resolveCmsBackendForPublicRead();
  const res = await backend.queryNews({
    page: 1,
    limit: 40,
    q: query.trim() || undefined,
    sort: "published_at_desc",
    publicOnly: true,
    includeSample: config.includeSampleContent,
  });
  return res.items;
}

export async function getPublicPublishedEditionsAsync(): Promise<EPaperEdition[]> {
  await deferToRequestWhenMysql();
  const config = getDatabaseRuntimeConfig();
  if (config.dataSourceMode !== "mysql") {
    return getMockPublishedEditions();
  }
  const backend = resolveCmsBackendForPublicRead();
  const res = await backend.queryEpaperEditions({
    page: 1,
    limit: 30,
    publicOnly: true,
    includeSample: config.includeSampleContent,
  });
  return res.items;
}

export async function getPublicLatestEditionAsync(): Promise<EPaperEdition | null> {
  const editions = await getPublicPublishedEditionsAsync();
  const config = getDatabaseRuntimeConfig();
  if (config.dataSourceMode !== "mysql") {
    return editions[0] ?? getMockLatestPublishedEdition() ?? null;
  }
  return editions[0] ?? null;
}

export async function getPublicEditionByDateAsync(
  date: string,
): Promise<EPaperEdition | null> {
  await deferToRequestWhenMysql();
  if (!isValidIsoDate(date)) return null;
  const config = getDatabaseRuntimeConfig();
  if (config.dataSourceMode !== "mysql") {
    return getMockEditionByDate(date) ?? null;
  }
  const backend = resolveCmsBackendForPublicRead();
  const found = await backend.getEpaperByIdOrDate(date);
  if (!found || found.status !== "published") return null;
  if (!config.includeSampleContent && found.isSample) return null;
  return found;
}

export async function getPublicAdjacentEditionsAsync(dateStr: string): Promise<{
  previousEdition?: EPaperEdition;
  nextEdition?: EPaperEdition;
}> {
  const config = getDatabaseRuntimeConfig();
  if (config.dataSourceMode !== "mysql") {
    return getMockAdjacentEditions(dateStr);
  }
  const editions = await getPublicPublishedEditionsAsync();
  const idx = editions.findIndex((e) => e.publicationDate === dateStr);
  if (idx === -1) return {};
  return {
    nextEdition: idx > 0 ? editions[idx - 1] : undefined,
    previousEdition: idx < editions.length - 1 ? editions[idx + 1] : undefined,
  };
}

export async function getPublicBreakingNewsAsync(): Promise<BreakingNewsItem[]> {
  await deferToRequestWhenMysql();
  const config = getDatabaseRuntimeConfig();
  if (config.dataSourceMode !== "mysql") {
    return SAMPLE_BREAKING_NEWS;
  }
  const backend = resolveCmsBackendForPublicRead();
  return backend.queryBreakingNews({
    publicOnly: true,
    includeSample: config.includeSampleContent,
  });
}
