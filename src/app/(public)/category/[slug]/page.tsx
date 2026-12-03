import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PRIMARY_CATEGORIES, getCategoryBySlug } from "@/data/categories";
import {
  getPublicCategoryArticlesAsync,
  getPublicCategoryBySlugAsync,
} from "@/lib/public-content-service";
import { buildBreadcrumbJsonLd, buildPageMetadata } from "@/lib/seo";
import { AdSlot } from "@/components/news/AdSlot";
import { PaginatedArticleGrid } from "@/components/news/PaginatedArticleGrid";

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ district?: string; sub?: string }>;
}

export function generateStaticParams() {
  return PRIMARY_CATEGORIES.filter((c) => c.href.startsWith("/category/")).map((c) => ({
    slug: c.slug,
  }));
}

export async function generateMetadata({
  params,
}: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;
  const category = (await getPublicCategoryBySlugAsync(slug)) ?? getCategoryBySlug(slug);
  if (!category) {
    return {
      title: "श्रेणी नहीं मिली",
      robots: { index: false, follow: false },
    };
  }

  return buildPageMetadata({
    title: `${category.name} समाचार`,
    description: category.description,
    path: `/category/${category.slug}`,
  });
}

async function CategoryContent({ params, searchParams }: CategoryPageProps) {
  const { slug } = await params;
  const { district, sub } = await searchParams;
  const category = (await getPublicCategoryBySlugAsync(slug)) ?? getCategoryBySlug(slug);

  if (!category) {
    notFound();
  }

  const matchedSub = sub
    ? category.subcategories?.find((s) => s.slug === sub)
    : undefined;

  const filteredArticles = await getPublicCategoryArticlesAsync(slug, district, sub);

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "होम", path: "/" },
    { name: category.name, path: `/category/${category.slug}` },
  ]);

  const activeFilterLabel = district ?? matchedSub?.name ?? sub;

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-4 py-6 sm:py-8 space-y-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      <AdSlot variant="banner" label={`${category.name} श्रेणी विज्ञापन`} />

      <div className="border-b border-border pb-4">
        <nav aria-label="Breadcrumb" className="text-xs text-muted mb-2 flex flex-wrap gap-1.5">
          <Link href="/" className="hover:text-accent">
            होम
          </Link>
          <span aria-hidden="true">/</span>
          <Link href={category.href} className="hover:text-accent font-medium text-foreground">
            {category.name}
          </Link>
          {activeFilterLabel && (
            <>
              <span aria-hidden="true">/</span>
              <span className="text-accent font-semibold">{activeFilterLabel}</span>
            </>
          )}
        </nav>

        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-foreground flex items-center gap-2.5">
          <span className="inline-block w-1.5 h-7 rounded-full bg-accent" aria-hidden="true" />
          <span>
            {category.name} समाचार
            {activeFilterLabel ? ` — ${activeFilterLabel}` : ""}
          </span>
        </h1>
        <p className="mt-1.5 text-sm text-muted max-w-3xl">{category.description}</p>

        {category.subcategories && category.subcategories.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              href={category.href}
              aria-current={!district && !sub ? "page" : undefined}
              className={`rounded-full px-3 py-1 text-xs font-semibold border transition-colors ${
                !district && !sub
                  ? "bg-accent text-white border-accent"
                  : "bg-surface text-foreground border-border hover:border-accent"
              }`}
            >
              सभी {category.name}
            </Link>
            {category.subcategories.map((subItem) => {
              const isSelected = district === subItem.name || sub === subItem.slug;
              return (
                <Link
                  key={subItem.slug}
                  href={subItem.href}
                  aria-current={isSelected ? "page" : undefined}
                  className={`rounded-full px-3 py-1 text-xs font-semibold border transition-colors ${
                    isSelected
                      ? "bg-accent text-white border-accent"
                      : "bg-surface text-foreground border-border hover:border-accent"
                  }`}
                >
                  {subItem.name}
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {filteredArticles.length > 0 ? (
        <PaginatedArticleGrid articles={filteredArticles} initialCount={6} step={6} />
      ) : (
        <div className="rounded-xl border border-border bg-surface p-8 text-center space-y-3">
          <h2 className="font-serif text-lg font-bold text-foreground">
            {activeFilterLabel
              ? `“${activeFilterLabel}” के अंतर्गत अभी कोई नमूना समाचार उपलब्ध नहीं है`
              : `${category.name} श्रेणी में अभी कोई नमूना समाचार उपलब्ध नहीं है`}
          </h2>
          <p className="text-sm text-muted max-w-xl mx-auto">
            आगामी Phase 3 (CMS और RSS इंजन) के जुड़ने पर यहाँ सभी उप-श्रेणियों व जिलों की ताज़ा
            खबरें स्वतः प्रकाशित होंगी।
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {activeFilterLabel && (
              <Link
                href={category.href}
                className="inline-flex rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white"
              >
                सभी {category.name} समाचार देखें
              </Link>
            )}
            <Link
              href="/"
              className="inline-flex rounded-lg border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:border-accent"
            >
              होमपेज पर लौटें
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CategoryPage(props: CategoryPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-muted">
          श्रेणी समाचार लोड हो रहे हैं...
        </div>
      }
    >
      <CategoryContent {...props} />
    </Suspense>
  );
}
