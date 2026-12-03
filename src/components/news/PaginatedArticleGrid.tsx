"use client";

import { useState } from "react";
import type { NewsArticle } from "@/types/news";
import { NewsCard } from "@/components/news/NewsCard";

interface PaginatedArticleGridProps {
  articles: NewsArticle[];
  initialCount?: number;
  step?: number;
}

export function PaginatedArticleGrid({
  articles,
  initialCount = 6,
  step = 6,
}: PaginatedArticleGridProps) {
  const [visibleCount, setVisibleCount] = useState(initialCount);

  const visibleArticles = articles.slice(0, visibleCount);
  const hasMore = visibleCount < articles.length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleArticles.map((article) => (
          <NewsCard key={article.id} article={article} variant="grid" showSubheadline />
        ))}
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-border pt-4">
        <p role="status" className="text-xs text-muted">
          कुल {articles.length} में से {visibleArticles.length} समाचार प्रदर्शित हो रहे हैं
        </p>

        {hasMore && (
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => Math.min(prev + step, articles.length))}
            className="inline-flex items-center justify-center min-h-[40px] rounded-lg bg-accent px-5 py-2 text-xs sm:text-sm font-bold text-white hover:opacity-95 transition-opacity cursor-pointer"
          >
            और खबरें देखें ({articles.length - visibleArticles.length} शेष)
          </button>
        )}
      </div>
    </div>
  );
}
