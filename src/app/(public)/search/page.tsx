import { Suspense } from "react";
import type { Metadata } from "next";
import { searchPublicArticlesAsync } from "@/lib/public-content-service";
import { buildPageMetadata } from "@/lib/seo";
import { NewsCard } from "@/components/news/NewsCard";

export const metadata: Metadata = buildPageMetadata({
  title: "समाचार खोजें",
  description: "अनमोल संदेश पर विषय, शहर, जिला या कीवर्ड के आधार पर समाचार खोजें।",
  path: "/search",
});

interface SearchPageProps {
  searchParams: Promise<{ q?: string }>;
}

async function SearchResults({ searchParams }: SearchPageProps) {
  const { q } = await searchParams;
  const query = q?.trim() ?? "";
  const results = await searchPublicArticlesAsync(query);

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-4 py-6 sm:py-8 space-y-6">
      <div className="border-b border-border pb-4">
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-foreground">
          समाचार खोज (Search)
        </h1>
        <p className="mt-1 text-sm text-muted">
          {query
            ? `“${query}” के लिए ${results.length} परिणाम मिले`
            : `सभी उपलब्ध ${results.length} समाचार दिखाए जा रहे हैं`}
        </p>

        <search className="mt-4 max-w-xl">
          <form action="/search" method="GET" className="flex gap-2">
            <label htmlFor="page-search-input" className="sr-only">
              कीवर्ड दर्ज करें
            </label>
            <input
              id="page-search-input"
              name="q"
              type="search"
              defaultValue={query}
              placeholder="जैसे: भोपाल, क्रिकेट, AI, रेलवे..."
              className="flex-1 rounded-lg border border-border bg-surface px-3.5 py-2 text-sm text-foreground focus:outline-2 focus:outline-accent"
            />
            <button
              type="submit"
              className="rounded-lg bg-accent px-5 py-2 text-sm font-bold text-white hover:opacity-95 cursor-pointer"
            >
              खोजें
            </button>
          </form>
        </search>
      </div>

      {results.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {results.map((article) => (
            <NewsCard key={article.id} article={article} variant="horizontal" />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted">
          “{query}” से संबंधित कोई समाचार नहीं मिला। कृपया अन्य कीवर्ड जैसे “भोपाल”, “देश” या “AI”
          आज़माएं।
        </div>
      )}
    </div>
  );
}

export default function SearchPage(props: SearchPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-muted">
          खोज परिणाम लोड हो रहे हैं...
        </div>
      }
    >
      <SearchResults {...props} />
    </Suspense>
  );
}
