import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { PRIMARY_CATEGORIES } from "@/data/categories";
import { SAMPLE_ARTICLES } from "@/data/mock-news";
import { getPublishedEditions as getMockPublishedEditions } from "@/lib/epaper-service";
import {
  getPublicAllArticlesAsync,
  getPublicCategoriesAsync,
  getPublicPublishedEditionsAsync,
} from "@/lib/public-content-service";
import { buildCanonicalUrl } from "@/lib/seo";

const INFO_SLUGS = [
  "about",
  "contact",
  "editorial-policy",
  "privacy-policy",
  "terms",
  "disclaimer",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  try {
    await connection();
  } catch {
    // Allow build/test execution outside request context
  }

  let cats = PRIMARY_CATEGORIES;
  let articles = SAMPLE_ARTICLES;
  let editions = getMockPublishedEditions();

  try {
    [cats, articles, editions] = await Promise.all([
      getPublicCategoriesAsync(),
      getPublicAllArticlesAsync(100),
      getPublicPublishedEditionsAsync(),
    ]);
  } catch {
    // Fallback cleanly to baseline entries if DB is unreachable during build
  }

  const staticRoutes = ["/", "/news", "/epaper", "/videos", "/photos", "/search"].map(
    (path) => ({
      url: buildCanonicalUrl(path),
      changeFrequency: "daily" as const,
      priority: path === "/" ? 1.0 : 0.8,
    }),
  );

  const categoryRoutes = cats
    .filter((c) => c.href.startsWith("/category/"))
    .map((cat) => ({
      url: buildCanonicalUrl(cat.href),
      changeFrequency: "hourly" as const,
      priority: 0.85,
    }));

  const articleRoutes = articles.map((article) => ({
    url: buildCanonicalUrl(`/news/${article.slug}`),
    lastModified: new Date(article.updatedAt ?? article.publishedAt),
    changeFrequency: "weekly" as const,
    priority: 0.7,
  }));

  const epaperRoutes = editions.map((edition) => ({
    url: buildCanonicalUrl(`/epaper/${edition.publicationDate}`),
    lastModified: new Date(edition.updatedAt ?? edition.createdAt),
    changeFrequency: "daily" as const,
    priority: 0.8,
  }));

  return [
    ...staticRoutes,
    ...categoryRoutes,
    ...epaperRoutes,
    ...articleRoutes,
    ...INFO_PAGES_PATHS(),
  ];
}

function INFO_PAGES_PATHS(): MetadataRoute.Sitemap {
  return INFO_SLUGS.map((slug) => ({
    url: buildCanonicalUrl(`/info/${slug}`),
    changeFrequency: "monthly" as const,
    priority: 0.4,
  }));
}
