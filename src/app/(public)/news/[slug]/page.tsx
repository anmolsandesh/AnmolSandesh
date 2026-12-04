import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SAMPLE_ARTICLES } from "@/data/mock-news";
import {
  getPublicArticleBySlugAsync,
  getPublicRelatedAndLatestAsync,
} from "@/lib/public-content-service";
import {
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  buildPageMetadata,
} from "@/lib/seo";
import { NewsCard } from "@/components/news/NewsCard";
import { AdSlot } from "@/components/news/AdSlot";
import { ArticleActions } from "@/components/news/ArticleActions";
import { ArticleSocialEmbeds } from "@/components/news/ArticleSocialEmbeds";

interface ArticlePageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return SAMPLE_ARTICLES.map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({
  params,
}: ArticlePageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = await getPublicArticleBySlugAsync(slug);
  if (!article) {
    return {
      title: "समाचार नहीं मिला",
      robots: { index: false, follow: false },
    };
  }

  return buildPageMetadata({
    title: article.seoTitle ?? article.title,
    description: article.seoDescription ?? article.subheadline ?? article.summary,
    path: `/news/${article.slug}`,
    imageUrl: article.imageUrl,
    imageAlt: article.imageAlt,
    type: "article",
    publishedTime: article.publishedAt,
    modifiedTime: article.updatedAt,
  });
}

function formatHindiDateTime(isoString: string): string {
  try {
    return new Intl.DateTimeFormat("hi-IN", {
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(isoString));
  } catch {
    return isoString;
  }
}

async function ArticleContent({ params }: ArticlePageProps) {
  const { slug } = await params;
  const article = await getPublicArticleBySlugAsync(slug);

  if (!article) {
    notFound();
  }

  const canonicalUrl = buildCanonicalUrl(`/news/${article.slug}`);
  const { related, latest } = await getPublicRelatedAndLatestAsync(article, 4);

  const newsArticleJsonLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: article.title,
    description: article.subheadline ?? article.summary,
    image: [buildCanonicalUrl(article.imageUrl)],
    datePublished: article.publishedAt,
    ...(article.updatedAt ? { dateModified: article.updatedAt } : {}),
    articleSection: article.categoryName,
    url: canonicalUrl,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": canonicalUrl,
    },
    author: { "@type": "Organization", name: article.author },
    publisher: {
      "@type": "Organization",
      name: "Anmol Sandesh",
      url: "https://anmolsandesh.org",
    },
    inLanguage: "hi-IN",
  };

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "होम", path: "/" },
    { name: article.categoryName, path: `/category/${article.categorySlug}` },
    { name: article.title, path: `/news/${article.slug}` },
  ]);

  const captionText = article.imageCaption || article.imageAlt;

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-4 py-6 sm:py-8 space-y-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(newsArticleJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      {/* Print-only Brand Header */}
      <div className="hidden print:block border-b-2 border-black pb-2 mb-4">
        <p className="font-serif text-2xl font-bold">अनमोल संदेश (Anmol Sandesh)</p>
        <p className="text-xs">{canonicalUrl}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Main Article Column */}
        <article className="lg:col-span-8 min-w-0">
          {/* 1. Breadcrumb Navigation */}
          <nav
            aria-label="Breadcrumb"
            className="no-print text-xs text-muted mb-3 flex flex-wrap items-center gap-1.5"
          >
            <Link href="/" className="hover:text-accent">
              होम
            </Link>
            <span aria-hidden="true">/</span>
            <Link href={`/category/${article.categorySlug}`} className="hover:text-accent">
              {article.categoryName}
            </Link>
            {article.subcategory && (
              <>
                <span aria-hidden="true">/</span>
                <span className="text-muted">{article.subcategory}</span>
              </>
            )}
            <span aria-hidden="true">/</span>
            <span className="text-foreground font-medium line-clamp-1">लेख</span>
          </nav>

          {article.isSample && (
            <div
              role="note"
              className="mb-4 rounded-lg border border-border bg-accent-muted/60 px-3.5 py-2 text-xs text-foreground"
            >
              <strong className="text-accent">नमूना (Sample) समाचार:</strong> यह पठन
              अनुभव और समाचार लेआउट दिखाने के लिए चिह्नित सैंपल लेख है।
            </div>
          )}

          {/* 2. Category Label & Optional District */}
          <div className="flex flex-wrap items-center gap-2 text-xs mb-2.5">
            <Link
              href={`/category/${article.categorySlug}`}
              className="rounded bg-accent px-2.5 py-1 font-bold text-white"
            >
              {article.categoryName}
            </Link>
            {article.district && (
              <Link
                href={`/category/${article.categorySlug}?district=${encodeURIComponent(article.district)}`}
                className="rounded border border-border bg-surface px-2.5 py-1 font-medium text-foreground hover:border-accent"
              >
                जिला: {article.district}
              </Link>
            )}
            <span className="text-muted">• {article.readTimeMinutes} मिनट पठन</span>
          </div>

          {/* 3. Strong Hindi Headline */}
          <h1 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold text-foreground leading-tight">
            {article.title}
          </h1>

          {/* 4. Subheadline or Summary */}
          {article.subheadline && (
            <p className="mt-3 text-base sm:text-lg text-muted leading-relaxed">
              {article.subheadline}
            </p>
          )}

          {/* 5, 6, 7. Author/Byline, Published Date & Time, Optional Updated Date */}
          <div className="mt-4 py-3 border-y border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-muted">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                रिपोर्टिंग: <strong className="text-foreground">{article.author}</strong>
              </span>
              <span>•</span>
              <time dateTime={article.publishedAt}>
                प्रकाशित: {formatHindiDateTime(article.publishedAt)} ({article.publishedTimeLabel})
              </time>
            </div>
            {article.updatedAt && (
              <time dateTime={article.updatedAt} className="text-foreground font-medium">
                अद्यतन: {formatHindiDateTime(article.updatedAt)}
              </time>
            )}
          </div>

          {/* 11, 12, 13. Social Share, Copy Link & Print Controls */}
          <div className="mt-4">
            <ArticleActions title={article.title} canonicalUrl={canonicalUrl} />
          </div>

          {/* 8 & 9. Main Featured Image + Caption + Attribution */}
          <figure className="mt-5 rounded-xl overflow-hidden border border-border bg-surface">
            <div className="aspect-video w-full">
              <Image
                src={article.imageUrl}
                alt={article.imageAlt}
                width={800}
                height={450}
                priority
                className="w-full h-full object-cover"
              />
            </div>
            <figcaption className="px-4 py-2.5 text-xs text-muted border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <span>{captionText}</span>
              {article.imageAttribution && (
                <span className="text-[11px] font-medium text-foreground/80 shrink-0">
                  {article.imageAttribution}
                </span>
              )}
            </figcaption>
          </figure>

          {/* 10. Article Body with Inline Multi-Photo Columns & Social Media Feeds */}
          <div className="mt-6 space-y-5 text-base sm:text-lg leading-8 text-foreground">
            <p className="font-semibold text-foreground/95 border-l-4 border-accent pl-4 py-0.5">
              {article.summary}
            </p>
            {(() => {
              const extras = article.additionalImages ?? [];
              const paras = article.content;
              const inlineSlots = new Map<number, string[]>();
              let bottomExtras: string[] = [];

              if (extras.length > 0) {
                if (paras.length >= 4) {
                  const splitPoint = Math.ceil(extras.length / 2);
                  const afterFirst = Math.min(1, paras.length - 1);
                  const afterSecond = Math.min(3, paras.length - 1);
                  inlineSlots.set(afterFirst, extras.slice(0, splitPoint));
                  if (afterSecond > afterFirst && extras.length > splitPoint) {
                    inlineSlots.set(afterSecond, extras.slice(splitPoint));
                  } else {
                    bottomExtras = extras.slice(splitPoint);
                  }
                } else if (paras.length >= 2) {
                  inlineSlots.set(0, extras);
                } else {
                  bottomExtras = extras;
                }
              }

              return (
                <>
                  {paras.map((para, index) => {
                    const slotPhotos = inlineSlots.get(index) ?? [];
                    return (
                      <div key={index} className="space-y-5">
                        <p className="text-pretty">{para}</p>
                        {slotPhotos.length > 0 && (
                          <div
                            className={`grid gap-4 my-2 ${
                              slotPhotos.length === 1
                                ? "grid-cols-1"
                                : slotPhotos.length === 2
                                  ? "grid-cols-1 sm:grid-cols-2"
                                  : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
                            }`}
                          >
                            {slotPhotos.map((imgSrc, pIdx) => (
                              <figure
                                key={`${imgSrc}-${index}-${pIdx}`}
                                className="rounded-xl overflow-hidden border border-border bg-surface"
                              >
                                <div className="aspect-video w-full">
                                  <Image
                                    src={imgSrc}
                                    alt={`${article.title} — चित्र ${pIdx + 1}`}
                                    width={640}
                                    height={360}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                              </figure>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {bottomExtras.length > 0 && (
                    <section
                      aria-label="समाचार से जुड़े अतिरिक्त चित्र"
                      className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4"
                    >
                      {bottomExtras.map((imgSrc, idx) => (
                        <figure
                          key={`${imgSrc}-bottom-${idx}`}
                          className="rounded-xl overflow-hidden border border-border bg-surface"
                        >
                          <div className="aspect-video w-full">
                            <Image
                              src={imgSrc}
                              alt={`${article.title} — चित्र ${idx + 1}`}
                              width={640}
                              height={360}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        </figure>
                      ))}
                    </section>
                  )}
                </>
              );
            })()}
          </div>

          <ArticleSocialEmbeds embeds={article.socialEmbeds ?? []} />

          {/* 16. Inline Article Advertisement Placement */}
          <div className="mt-8">
            <AdSlot variant="banner" label="लेख मध्य विज्ञापन स्थान (In-Article Ad)" />
          </div>

          {/* 17. Article Tags */}
          {article.tags.length > 0 && (
            <div className="mt-6 pt-4 border-t border-border">
              <p className="text-xs font-semibold text-muted mb-2">संबंधित विषय:</p>
              <div className="flex flex-wrap gap-2">
                {article.tags.map((tag) => (
                  <Link
                    key={tag}
                    href={`/search?q=${encodeURIComponent(tag)}`}
                    className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-muted hover:border-accent hover:text-accent transition-colors"
                  >
                    #{tag}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* 18. Back-to-Category Navigation */}
          <div className="no-print mt-6 pt-4 border-t border-border flex flex-wrap items-center justify-between gap-3">
            <Link
              href={`/category/${article.categorySlug}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-4 py-2 text-xs sm:text-sm font-semibold text-foreground hover:border-accent hover:text-accent transition-colors"
            >
              <span aria-hidden="true">←</span>
              <span>{article.categoryName} की सभी खबरें देखें</span>
            </Link>
            <Link
              href="/"
              className="text-xs sm:text-sm font-semibold text-accent hover:underline"
            >
              मुख्य पृष्ठ (होम) →
            </Link>
          </div>
        </article>

        {/* 14, 15, 16. Sidebar: Ad + Related News + Latest News */}
        <aside className="no-print lg:col-span-4 space-y-6">
          <AdSlot variant="sidebar" label="लेख पृष्ठ साइडबार विज्ञापन" />

          <section
            aria-labelledby="related-news-heading"
            className="rounded-xl border border-border bg-surface p-4"
          >
            <h2
              id="related-news-heading"
              className="font-serif text-lg font-bold text-foreground border-b border-border pb-2 mb-3"
            >
              संबंधित खबरें (Related News)
            </h2>
            <div className="divide-y divide-border">
              {related.map((item) => (
                <NewsCard key={item.id} article={item} variant="compact" />
              ))}
            </div>
          </section>

          <section
            aria-labelledby="latest-sidebar-heading"
            className="rounded-xl border border-border bg-surface p-4"
          >
            <div className="flex items-center justify-between border-b border-border pb-2 mb-3">
              <h2
                id="latest-sidebar-heading"
                className="font-serif text-lg font-bold text-foreground"
              >
                ताज़ा समाचार (Latest)
              </h2>
              <Link href="/news" className="text-xs font-semibold text-accent hover:underline">
                सभी देखें
              </Link>
            </div>
            <div className="divide-y divide-border">
              {latest.map((item) => (
                <NewsCard key={item.id} article={item} variant="compact" />
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

export default function ArticlePage(props: ArticlePageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-muted">
          समाचार लोड हो रहा है...
        </div>
      }
    >
      <ArticleContent {...props} />
    </Suspense>
  );
}
