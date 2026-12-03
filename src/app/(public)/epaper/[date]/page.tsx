import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  formatEditionDateHindi,
  getPublishedEditions as getMockPublishedEditions,
  isValidIsoDate,
} from "@/lib/epaper-service";
import {
  getPublicAdjacentEditionsAsync,
  getPublicEditionByDateAsync,
  getPublicPublishedEditionsAsync,
} from "@/lib/public-content-service";
import { buildBreadcrumbJsonLd, buildPageMetadata } from "@/lib/seo";
import { EPaperReader } from "@/components/epaper/EPaperReader";
import { EPaperDateSelector } from "@/components/epaper/EPaperDateSelector";

interface EPaperEditionPageProps {
  params: Promise<{ date: string }>;
  searchParams: Promise<{ edition?: string }>;
}

export function generateStaticParams() {
  return getMockPublishedEditions().map((edition) => ({
    date: edition.publicationDate,
  }));
}

export async function generateMetadata({
  params,
}: EPaperEditionPageProps): Promise<Metadata> {
  const { date } = await params;
  const edition = await getPublicEditionByDateAsync(date);

  if (!edition) {
    return {
      title: "ई-पेपर अंक उपलब्ध नहीं",
      description: "चयनित तिथि के लिए अनमोल संदेश ई-पेपर अंक उपलब्ध नहीं है।",
      robots: { index: false, follow: false },
    };
  }

  const formattedDate = formatEditionDateHindi(edition.publicationDate);

  return buildPageMetadata({
    title: `अनमोल संदेश ई-पेपर — ${formattedDate}`,
    description: `${formattedDate} का ${edition.editionName} (${edition.pageCount} पृष्ठ) ऑनलाइन पढ़ें।`,
    path: `/epaper/${edition.publicationDate}`,
    imageUrl: edition.coverUrl,
    imageAlt: `अनमोल संदेश ई-पेपर ${formattedDate}`,
  });
}

async function EPaperEditionContent({
  params,
  searchParams,
}: EPaperEditionPageProps) {
  const { date } = await params;
  const { edition: cityQuery } = await searchParams;

  const validDate = isValidIsoDate(date);
  const edition = validDate ? await getPublicEditionByDateAsync(date) : undefined;
  const allEditions = await getPublicPublishedEditionsAsync();

  if (!edition) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 space-y-6">
        <div className="rounded-2xl border border-border bg-surface p-6 sm:p-8 text-center space-y-4">
          <span className="inline-block rounded-full bg-accent-muted px-3 py-1 text-xs font-bold text-accent">
            ई-पेपर आर्काइव सूचना
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-foreground">
            {validDate
              ? `${formatEditionDateHindi(date)} के लिए ई-पेपर अंक उपलब्ध नहीं है`
              : "अमान्य ई-पेपर तिथि प्रारूप"}
          </h1>
          <p className="text-sm text-muted max-w-xl mx-auto">
            {validDate
              ? "चयनित तिथि का संस्करण अभी प्रकाशित या संग्रहीत नहीं है। कृपया नीचे उपलब्ध डेमो तिथियों में से किसी एक का चयन करें।"
              : `“${date}” सही YYYY-MM-DD तिथि प्रारूप नहीं है। कृपया उपलब्ध अंकों में से चुनें।`}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {allEditions.map((ed) => (
              <Link
                key={ed.id}
                href={`/epaper/${ed.publicationDate}`}
                className="rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white hover:opacity-95"
              >
                {ed.publicationDate} ({ed.pageCount} पृष्ठ) पढ़ें
              </Link>
            ))}
            <Link
              href="/epaper"
              className="rounded-lg border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:border-accent"
            >
              ई-पेपर होम पर जाएं
            </Link>
          </div>
        </div>

        <EPaperDateSelector
          defaultDate={allEditions[0]?.publicationDate ?? "2026-12-03"}
          availableDates={allEditions.map((e) => e.publicationDate)}
        />
      </div>
    );
  }

  const formattedDate = formatEditionDateHindi(edition.publicationDate);
  const activeCity = cityQuery || edition.cityEdition || "भोपाल";
  const { previousEdition, nextEdition } = await getPublicAdjacentEditionsAsync(
    edition.publicationDate,
  );

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "होम", path: "/" },
    { name: "ई-पेपर", path: "/epaper" },
    { name: formattedDate, path: `/epaper/${edition.publicationDate}` },
  ]);

  return (
    <div className="mx-auto max-w-7xl px-2 sm:px-4 py-4 sm:py-6 space-y-5">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      <EPaperReader
        edition={edition}
        formattedDate={formattedDate}
        activeCity={activeCity}
        previousEditionDate={previousEdition?.publicationDate}
        nextEditionDate={nextEdition?.publicationDate}
      />

      {/* Quick City Switcher & Highlights below Reader */}
      <section className="rounded-xl border border-border bg-surface p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-serif text-base sm:text-lg font-bold text-foreground">
            अन्य क्षेत्रीय संस्करण चुनें
          </h2>
          <p className="text-xs text-muted">
            {edition.editionName} • {formattedDate}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {edition.editionsAvailable.map((city) => (
            <Link
              key={city}
              href={`/epaper/${edition.publicationDate}?edition=${encodeURIComponent(city)}`}
              className={`rounded-full px-3 py-1 text-xs font-semibold border transition-colors ${
                city === activeCity
                  ? "bg-accent text-white border-accent"
                  : "bg-background text-foreground border-border hover:border-accent"
              }`}
            >
              {city}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

export default function EPaperEditionPage(props: EPaperEditionPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-muted">
          ई-पेपर रीडर लोड हो रहा है...
        </div>
      }
    >
      <EPaperEditionContent {...props} />
    </Suspense>
  );
}
