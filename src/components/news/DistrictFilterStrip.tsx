"use client";

import { useState } from "react";
import { MP_DISTRICTS } from "@/data/categories";
import type { NewsArticle } from "@/types/news";
import { NewsCard } from "@/components/news/NewsCard";

interface DistrictFilterStripProps {
  articles: NewsArticle[];
}

export function DistrictFilterStrip({ articles }: DistrictFilterStripProps) {
  const [selectedDistrict, setSelectedDistrict] = useState<string>("सभी जिले");

  const filtered =
    selectedDistrict === "सभी जिले"
      ? articles
      : articles.filter(
          (a) =>
            a.district === selectedDistrict ||
            a.tags.includes(selectedDistrict) ||
            a.title.includes(selectedDistrict),
        );

  const visibleArticles = filtered.length > 0 ? filtered : articles;

  return (
    <div>
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-3 mb-4">
        {MP_DISTRICTS.map((district) => {
          const active = selectedDistrict === district;
          return (
            <button
              key={district}
              type="button"
              aria-pressed={active}
              onClick={() => setSelectedDistrict(district)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer border ${
                active
                  ? "bg-accent text-white border-accent"
                  : "bg-surface text-foreground border-border hover:border-accent hover:text-accent"
              }`}
            >
              {district}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <p className="mb-3 text-xs text-muted">
          “{selectedDistrict}” जिले के लिए अभी सैंपल समाचार उपलब्ध नहीं है — प्रदेश की प्रमुख खबरें दिखाई जा रही हैं।
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {visibleArticles.slice(0, 4).map((article) => (
          <NewsCard key={article.id} article={article} variant="grid" showSubheadline />
        ))}
      </div>
    </div>
  );
}
