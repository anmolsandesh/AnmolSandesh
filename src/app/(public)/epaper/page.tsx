import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { formatEditionDateHindi, isValidIsoDate } from "@/lib/epaper-service";
import {
  getPublicAdjacentEditionsAsync,
  getPublicEditionByDateAsync,
  getPublicLatestEditionAsync,
  getPublicPublishedEditionsAsync,
} from "@/lib/public-content-service";
import { buildBreadcrumbJsonLd, buildPageMetadata } from "@/lib/seo";
import { EPaperDateSelector } from "@/components/epaper/EPaperDateSelector";

export const metadata: Metadata = buildPageMetadata({
  title: "ई-पेपर (Digital E-Paper)",
  description:
    "अनमोल संदेश का दैनिक डिजिटल ई-पेपर एवं पुराने अंक — भोपाल, इंदौर, जबलपुर, ग्वालियर, उज्जैन और राष्ट्रीय संस्करण।",
  path: "/epaper",
  imageUrl: "/images/epaper/2026-12-03/page-1.svg",
});

interface EPaperPageProps {
  searchParams: Promise<{ edition?: string; date?: string }>;
}

async function EPaperContent({ searchParams }: EPaperPageProps) {
  const { edition, date } = await searchParams;
  const allEditions = await getPublicPublishedEditionsAsync();
  const latestEdition = await getPublicLatestEditionAsync();

  const requestedDate = date?.trim();
  const matchedRequestedEdition = requestedDate
    ? await getPublicEditionByDateAsync(requestedDate)
    : undefined;
  const hasMissingRequestedDate = Boolean(
    requestedDate && (!isValidIsoDate(requestedDate) || !matchedRequestedEdition),
  );

  const featuredEdition = matchedRequestedEdition ?? latestEdition ?? undefined;
  if (!featuredEdition) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-center space-y-3">
        <h1 className="font-serif text-2xl font-bold text-foreground">
          अनमोल संदेश ई-पेपर
        </h1>
        <p className="text-sm text-muted">
          अभी कोई प्रकाशित ई-पेपर संस्करण उपलब्ध नहीं है। CMS एडमिन पैनल से ई-पेपर प्रकाशित करने पर
          यहाँ दिखाई देगा।
        </p>
        <Link href="/" className="inline-block text-sm font-semibold text-accent hover:underline">
          ← मुख्य पृष्ठ पर लौटें
        </Link>
      </div>
    );
  }

  const activeCity = edition || featuredEdition.cityEdition || "भोपाल";
  const formattedDate = formatEditionDateHindi(featuredEdition.publicationDate);
  const { previousEdition, nextEdition } = await getPublicAdjacentEditionsAsync(
    featuredEdition.publicationDate,
  );

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "होम", path: "/" },
    { name: "ई-पेपर", path: "/epaper" },
  ]);

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-4 py-6 sm:py-8 space-y-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      {/* A. Edition Header */}
      <header className="border-b border-border pb-5 space-y-4">
        <nav aria-label="Breadcrumb" className="text-xs text-muted flex items-center gap-1.5">
          <Link href="/" className="hover:text-accent">
            होम
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-foreground font-semibold">ई-पेपर</span>
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-bold text-white">
            आज का अंक
          </span>
          {featuredEdition.editionNumber && (
            <span className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold text-foreground">
              {featuredEdition.editionNumber}
            </span>
          )}
          {featuredEdition.isSample && (
            <span className="rounded-full border border-border bg-accent-muted px-3 py-1 text-xs font-semibold text-accent">
              नमूना डेमो ई-पेपर
            </span>
          )}
        </div>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold text-foreground">
              अनमोल संदेश ई-पेपर — {activeCity} संस्करण
            </h1>
            <p className="mt-1.5 text-sm text-muted">
              {formattedDate} • {featuredEdition.pageCount} पृष्ठ • ऑनलाइन डिजिटल संस्करण
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs shrink-0">
            {previousEdition && (
              <Link
                href={`/epaper/${previousEdition.publicationDate}?edition=${encodeURIComponent(activeCity)}`}
                className="rounded-lg border border-border bg-surface px-3 py-2 font-semibold text-foreground hover:border-accent hover:text-accent transition-colors"
              >
                ‹ पिछला उपलब्ध अंक
              </Link>
            )}
            {nextEdition && (
              <Link
                href={`/epaper/${nextEdition.publicationDate}?edition=${encodeURIComponent(activeCity)}`}
                className="rounded-lg border border-border bg-surface px-3 py-2 font-semibold text-foreground hover:border-accent hover:text-accent transition-colors"
              >
                अगला उपलब्ध अंक ›
              </Link>
            )}
          </div>
        </div>

        {/* City Edition Selector */}
        <div className="flex flex-wrap gap-2" role="group" aria-label="शहर संस्करण चुनें">
          {featuredEdition.editionsAvailable.map((city) => {
            const selected = city === activeCity;
            return (
              <Link
                key={city}
                href={`/epaper?edition=${encodeURIComponent(city)}${
                  matchedRequestedEdition ? `&date=${featuredEdition.publicationDate}` : ""
                }`}
                aria-current={selected ? "page" : undefined}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors ${
                  selected
                    ? "bg-accent text-white border-accent"
                    : "bg-surface text-foreground border-border hover:border-accent"
                }`}
              >
                {city} संस्करण
              </Link>
            );
          })}
        </div>
      </header>

      {/* No-Edition Warning when requested date has no edition */}
      {hasMissingRequestedDate && (
        <div
          role="status"
          className="rounded-xl border border-accent/40 bg-accent-muted/50 p-4 text-sm text-foreground"
        >
          <p className="font-bold text-accent">
            चयनित तिथि ({requestedDate}) के लिए कोई ई-पेपर अंक उपलब्ध नहीं है।
          </p>
          <p className="mt-1 text-xs text-muted">
            नीचे नवीनतम उपलब्ध डेमो संस्करण दिखाया जा रहा है, या आप आर्काइव से कोई अन्य तिथि चुन सकते हैं।
          </p>
        </div>
      )}

      {/* B. Today's Newspaper Showcase */}
      <section
        aria-labelledby="todays-newspaper-heading"
        className="rounded-2xl border border-border bg-surface p-5 sm:p-8 shadow-xs"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-8 items-center">
          <div className="md:col-span-5 lg:col-span-4 flex justify-center">
            <Link
              href={`/epaper/${featuredEdition.publicationDate}?edition=${encodeURIComponent(activeCity)}`}
              className="group block w-60 sm:w-72 aspect-[3/4] rounded-xl overflow-hidden border border-border bg-background shadow-md hover:shadow-xl transition-shadow"
            >
              <Image
                src={featuredEdition.coverUrl}
                alt={`अनमोल संदेश ई-पेपर ${formattedDate} प्रथम पृष्ठ`}
                width={600}
                height={800}
                priority
                className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
              />
            </Link>
          </div>

          <div className="md:col-span-7 lg:col-span-8 space-y-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-accent">
                प्रमुख डिजिटल अंक
              </p>
              <h2
                id="todays-newspaper-heading"
                className="mt-1 font-serif text-2xl sm:text-3xl font-bold text-foreground"
              >
                {featuredEdition.editionName}
              </h2>
              <p className="mt-1 text-sm text-muted">
                प्रकाशन तिथि: <strong className="text-foreground">{formattedDate}</strong> • कुल पृष्ठ:{" "}
                <strong className="text-foreground">{featuredEdition.pageCount}</strong>
              </p>
            </div>

            <ul className="space-y-2 text-sm text-foreground">
              {featuredEdition.highlights.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span className="text-accent font-bold" aria-hidden="true">
                    ✓
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="pt-2 flex flex-wrap gap-3">
              <Link
                href={`/epaper/${featuredEdition.publicationDate}?edition=${encodeURIComponent(activeCity)}`}
                className="inline-flex items-center justify-center min-h-[42px] rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-white hover:opacity-95 transition-opacity"
              >
                अख़बार पढ़ें ({featuredEdition.pageCount} पृष्ठ) →
              </Link>

              {featuredEdition.pdfUrl && featuredEdition.allowDownload && (
                <a
                  href={featuredEdition.pdfUrl}
                  download
                  className="inline-flex items-center justify-center min-h-[42px] rounded-lg border border-border bg-background px-5 py-2.5 text-sm font-semibold text-foreground hover:border-accent hover:text-accent transition-colors"
                >
                  डेमो PDF डाउनलोड करें ↓
                </a>
              )}
            </div>

            <p className="text-xs text-muted border-t border-border pt-3">
              नोट: यह Phase 3 ई-पेपर रीडर और मल्टी-पृष्ठ आर्काइव दिखाने हेतु तैयार किया गया{" "}
              <strong className="text-foreground">नमूना डेमो संस्करण</strong> है।
            </p>
          </div>
        </div>
      </section>

      {/* D. Date-Based Edition Selection */}
      <section aria-labelledby="edition-date-selector-heading">
        <h2
          id="edition-date-selector-heading"
          className="font-serif text-xl font-bold text-foreground mb-3"
        >
          तिथि के अनुसार अंक खोजें
        </h2>
        <EPaperDateSelector
          defaultDate={featuredEdition.publicationDate}
          availableDates={allEditions.map((e) => e.publicationDate)}
          activeCity={activeCity}
        />
      </section>

      {/* C. Edition Archive */}
      <section aria-labelledby="edition-archive-heading" className="space-y-4">
        <div className="border-b border-border pb-2.5">
          <h2
            id="edition-archive-heading"
            className="font-serif text-xl sm:text-2xl font-bold text-foreground flex items-center gap-2.5"
          >
            <span className="inline-block w-1.5 h-6 rounded-full bg-accent" aria-hidden="true" />
            <span>ई-पेपर अंक संग्रह (Edition Archive)</span>
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-muted">
            तिथि-वार उपलब्ध डेमो संस्करण पढ़ें
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {allEditions.map((item) => {
            const itemDateHindi = formatEditionDateHindi(item.publicationDate);
            const readerHref = `/epaper/${item.publicationDate}?edition=${encodeURIComponent(activeCity)}`;

            return (
              <article
                key={item.id}
                className="group rounded-xl border border-border bg-surface overflow-hidden flex flex-col hover:border-accent/50 transition-colors"
              >
                <Link href={readerHref} className="block aspect-[3/4] bg-background overflow-hidden relative">
                  <Image
                    src={item.coverUrl}
                    alt={`अनमोल संदेश ${itemDateHindi} कवर`}
                    width={600}
                    height={800}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  />
                  <span className="absolute top-3 left-3 rounded bg-black/75 px-2.5 py-1 text-[11px] font-bold text-white">
                    {item.publicationDate}
                  </span>
                  <span className="absolute top-3 right-3 rounded bg-accent px-2 py-1 text-[11px] font-bold text-white">
                    {item.pageCount} पृष्ठ
                  </span>
                </Link>

                <div className="p-4 flex-1 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs text-muted">
                    <span>{item.editionNumber ?? "दैनिक अंक"}</span>
                    <span>{item.pdfUrl && item.allowDownload ? "PDF उपलब्ध" : "केवल पृष्ठ व्यू"}</span>
                  </div>
                  <h3 className="font-serif text-base font-bold text-foreground">
                    {itemDateHindi}
                  </h3>
                  <p className="text-xs text-muted">{item.editionName}</p>

                  <div className="mt-auto pt-3 flex items-center gap-2">
                    <Link
                      href={readerHref}
                      className="flex-1 inline-flex items-center justify-center rounded-lg bg-accent px-3 py-2 text-xs font-bold text-white hover:opacity-95"
                    >
                      अंक पढ़ें →
                    </Link>
                    {item.pdfUrl && item.allowDownload && (
                      <a
                        href={item.pdfUrl}
                        download
                        className="inline-flex items-center justify-center rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground hover:border-accent"
                      >
                        PDF ↓
                      </a>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export default function EPaperPage(props: EPaperPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-muted">
          ई-पेपर संस्करण लोड हो रहा है...
        </div>
      }
    >
      <EPaperContent {...props} />
    </Suspense>
  );
}
