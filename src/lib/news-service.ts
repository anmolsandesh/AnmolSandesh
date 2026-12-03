import { PRIMARY_CATEGORIES, getCategoryBySlug } from "@/data/categories";
import {
  SAMPLE_ARTICLES,
  SAMPLE_BREAKING_NEWS,
  SAMPLE_EPAPER,
  SAMPLE_PHOTOS,
  SAMPLE_VIDEOS,
  TRENDING_TOPICS,
} from "@/data/mock-news";
import type { NewsArticle } from "@/types/news";

export function getAllArticles(): NewsArticle[] {
  return [...SAMPLE_ARTICLES].sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
  );
}

export function getHomepageData() {
  const all = getAllArticles();
  const leadArticle = all.find((a) => a.isLead) ?? all[0];
  const topStories = all
    .filter((a) => a.id !== leadArticle.id && a.isTopStory)
    .slice(0, 4);
  const latestNews = all.filter((a) => a.id !== leadArticle.id).slice(0, 6);

  return {
    leadArticle,
    topStories,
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
    breakingNews: SAMPLE_BREAKING_NEWS,
    trendingTopics: TRENDING_TOPICS,
    videos: SAMPLE_VIDEOS,
    photos: SAMPLE_PHOTOS,
    epaper: SAMPLE_EPAPER,
  };
}

export function getArticlesByCategory(
  categorySlug: string,
  options?: { district?: string; subSlug?: string },
): NewsArticle[] {
  const all = getAllArticles();
  const base =
    categorySlug === "all" || categorySlug === "home"
      ? all
      : all.filter((a) => a.categorySlug === categorySlug);

  if (options?.district) {
    const d = options.district;
    return base.filter((a) => a.district === d || a.tags.includes(d));
  }

  if (options?.subSlug) {
    const category = getCategoryBySlug(categorySlug);
    const matchedSub = category?.subcategories?.find((s) => s.slug === options.subSlug);
    const subName = matchedSub?.name;
    return base.filter(
      (a) =>
        a.subcategory === options.subSlug ||
        (subName ? a.subcategory === subName : false),
    );
  }

  return base;
}

export function getLatestArticles(excludeId?: string, limit = 5): NewsArticle[] {
  return getAllArticles()
    .filter((a) => a.id !== excludeId)
    .slice(0, limit);
}

export function getArticleBySlug(slug: string): NewsArticle | undefined {
  return SAMPLE_ARTICLES.find((a) => a.slug === slug);
}

export function getRelatedArticles(article: NewsArticle, limit = 4): NewsArticle[] {
  const all = getAllArticles();
  const sameCategory = all.filter(
    (a) => a.id !== article.id && a.categorySlug === article.categorySlug,
  );
  const others = all.filter(
    (a) => a.id !== article.id && a.categorySlug !== article.categorySlug,
  );
  return [...sameCategory, ...others].slice(0, limit);
}

export function searchArticles(query: string): NewsArticle[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return getAllArticles();

  return getAllArticles().filter((article) => {
    const haystack = [
      article.title,
      article.subheadline ?? "",
      article.summary,
      article.categoryName,
      article.district ?? "",
      ...article.tags,
    ]
      .join(" ")
      .toLowerCase();

    return haystack.includes(normalized);
  });
}

export function getCategoryMeta(slug: string) {
  return getCategoryBySlug(slug) ?? PRIMARY_CATEGORIES[0];
}
