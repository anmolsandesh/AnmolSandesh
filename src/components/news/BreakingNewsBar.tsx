"use client";

import { useState } from "react";
import Link from "next/link";
import type { BreakingNewsItem, TrendingTopic } from "@/types/news";

interface BreakingNewsBarProps {
  items: BreakingNewsItem[];
  trendingTopics: TrendingTopic[];
}

export function BreakingNewsBar({ items, trendingTopics }: BreakingNewsBarProps) {
  const [paused, setPaused] = useState(false);

  return (
    <section aria-label="ब्रेकिंग न्यूज़ और ट्रेंडिंग विषय" className="bg-surface border-b border-border">
      {/* Breaking News Ticker */}
      <div className="bg-[#081c3d] text-white">
        <div className="mx-auto max-w-7xl px-3 sm:px-4 h-10 flex items-center gap-3 overflow-hidden">
          <div className="inline-flex items-center gap-1.5 rounded bg-[#e30900] text-white px-2.5 py-1 text-[11px] sm:text-xs font-extrabold tracking-wide shrink-0 uppercase shadow-2xs">
            <span className="size-2 rounded-full bg-white animate-pulse" aria-hidden="true" />
            <span>ब्रेकिंग न्यूज़</span>
          </div>

          <div className="flex-1 min-w-0 overflow-hidden relative">
            <div
              className={`flex items-center gap-8 whitespace-nowrap w-max ticker-track ${
                paused ? "ticker-paused" : ""
              }`}
            >
              {[...items, ...items].map((item, idx) => (
                <Link
                  key={`${item.id}-${idx}`}
                  href={item.href}
                  className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-white hover:text-[#cddefc] transition-colors"
                >
                  <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#cddefc]">
                    {item.categoryLabel}
                  </span>
                  <span>{item.headline}</span>
                  <span className="text-white/40 ml-4" aria-hidden="true">
                    •
                  </span>
                </Link>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "ब्रेकिंग न्यूज़ टिकर चलाएं" : "ब्रेकिंग न्यूज़ टिकर रोकें"}
            aria-pressed={paused}
            className="shrink-0 rounded border border-white/25 bg-white/10 px-2 py-1 text-[11px] font-medium hover:bg-white/20 transition-colors cursor-pointer"
          >
            {paused ? "चलाएं" : "रोकें"}
          </button>
        </div>
      </div>

      {/* Trending Topic Chips */}
      <div className="mx-auto max-w-7xl px-3 sm:px-4 py-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
        <span className="text-xs font-bold text-accent shrink-0 uppercase tracking-wide flex items-center gap-1">
          <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <path d="M3 17 9 11l4 4 8-8" />
            <path d="M17 7h4v4" />
          </svg>
          ट्रेंडिंग:
        </span>
        <ul className="flex items-center gap-2 whitespace-nowrap">
          {trendingTopics.map((topic) => (
            <li key={topic.id}>
              <Link
                href={topic.href}
                className="inline-block rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-foreground hover:border-accent hover:text-accent hover:bg-accent-muted transition-colors"
              >
                # {topic.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
