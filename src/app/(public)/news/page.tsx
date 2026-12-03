import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getPublicAllArticlesAsync } from "@/lib/public-content-service";
import { buildBreadcrumbJsonLd, buildPageMetadata } from "@/lib/seo";
import { SectionHeader } from "@/components/news/SectionHeader";
import { AdSlot } from "@/components/news/AdSlot";
import { PaginatedArticleGrid } from "@/components/news/PaginatedArticleGrid";

export const metadata: Metadata = buildPageMetadata({
  title: "सभी ताज़ा समाचार",
  description:
    "अनमोल संदेश पर देश, मध्य प्रदेश, राजनीति, व्यापार, खेल और तकनीक की सभी ताज़ा खबरें पढ़ें।",
  path: "/news",
});

async function AllNewsContent() {
  const articles = await getPublicAllArticlesAsync(50);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "होम", path: "/" },
    { name: "सभी समाचार", path: "/news" },
  ]);

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-4 py-6 sm:py-8 space-y-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      <AdSlot variant="banner" label="समाचार संग्रह विज्ञापन स्थान" />

      <nav aria-label="Breadcrumb" className="text-xs text-muted flex items-center gap-1.5">
        <Link href="/" className="hover:text-accent">
          होम
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-foreground font-semibold">सभी समाचार</span>
      </nav>

      <div>
        <h1 className="sr-only">सभी ताज़ा समाचार — अनमोल संदेश</h1>
        <SectionHeader
          title="सभी ताज़ा समाचार (News Archive)"
          subtitle={`कुल ${articles.length} प्रकाशित समाचार उपलब्ध हैं`}
        />
        {articles.length > 0 ? (
          <PaginatedArticleGrid articles={articles} initialCount={6} step={6} />
        ) : (
          <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted">
            अभी कोई प्रकाशित समाचार उपलब्ध नहीं है।
          </div>
        )}
      </div>
    </div>
  );
}

export default function AllNewsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-muted">
          समाचार सूची लोड हो रही है...
        </div>
      }
    >
      <AllNewsContent />
    </Suspense>
  );
}
