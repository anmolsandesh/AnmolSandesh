import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getPublicHomepageDataAsync } from "@/lib/public-content-service";
import { buildCanonicalUrl, buildPageMetadata } from "@/lib/seo";
import { BreakingNewsBar } from "@/components/news/BreakingNewsBar";
import { AdSlot } from "@/components/news/AdSlot";
import { SectionHeader } from "@/components/news/SectionHeader";
import { NewsCard } from "@/components/news/NewsCard";
import { DistrictFilterStrip } from "@/components/news/DistrictFilterStrip";

export const metadata: Metadata = buildPageMetadata({
  title: "अनमोल संदेश (Anmol Sandesh) — हिंदी डिजिटल समाचार पत्र",
  description:
    "अनमोल संदेश (Anmol Sandesh) — देश, मध्य प्रदेश, राजनीति, व्यापार, खेल, धर्म, मनोरंजन, शिक्षा और टेक्नोलॉजी की विश्वसनीय हिंदी खबरें एवं ई-पेपर।",
  path: "/",
});

async function HomePageContent() {
  const {
    leadArticle,
    topStories,
    latestNews,
    nationalNews,
    mpNews,
    politicsNews,
    worldNews,
    businessAndTechNews,
    entertainmentAndReligionNews,
    sportsAndEducationNews,
    breakingNews,
    trendingTopics,
    videos,
    photos,
    epaper,
  } = await getPublicHomepageDataAsync();

  const siteBaseUrl = buildCanonicalUrl("/");
  const websiteJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Anmol Sandesh",
    alternateName: "अनमोल संदेश",
    url: siteBaseUrl,
    inLanguage: "hi-IN",
    potentialAction: {
      "@type": "SearchAction",
      target: `${siteBaseUrl}/search?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };

  return (
    <div className="pb-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
      />
      {/* Breaking News Ticker & Trending Chips */}
      <BreakingNewsBar items={breakingNews} trendingTopics={trendingTopics} />

      <div className="mx-auto max-w-7xl px-3 sm:px-4 pt-5 space-y-10">
        {leadArticle?.isSample && (
          <div
            role="note"
            className="rounded-lg border border-border bg-surface px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted"
          >
            <p>
              <strong className="text-accent font-semibold">संपादकीय पूर्वावलोकन:</strong>{" "}
              होमपेज पर प्रदर्शित लेख लेआउट परीक्षण हेतु{" "}
              <span className="font-semibold text-foreground">“नमूना (Sample)”</span> सामग्री हैं;
              लाइव CMS से प्रकाशित खबरें जुड़ने पर यहाँ स्वतः प्रदर्शित होंगी।
            </p>
            <Link href="/news" className="font-semibold text-accent hover:underline shrink-0">
              सभी समाचार संग्रह →
            </Link>
          </div>
        )}

        {/* SECTION A — Responsive Advertisement Area */}
        <section aria-label="शीर्ष विज्ञापन क्षेत्र">
          <AdSlot variant="banner" label="होमपेज प्रीमियम विज्ञापन स्थान (Section A)" />
        </section>

        {/* SECTION B — Main Lead News + Quick Headlines Rail */}
        <section aria-labelledby="section-b-heading">
          <h1 id="section-b-heading" className="sr-only">
            अनमोल संदेश — आज की मुख्य और प्रमुख खबरें
          </h1>

          {leadArticle ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Lead Story */}
              <div className="lg:col-span-8 min-w-0">
                <NewsCard article={leadArticle} variant="lead" priorityImage />
              </div>

              {/* Right Column: Quick Reads & Top Bulletins */}
              <aside className="lg:col-span-4 rounded-xl border border-border bg-surface p-4 sm:p-5">
                <div className="flex items-center justify-between border-b border-border pb-2.5 mb-3">
                  <h2 className="font-serif text-lg font-bold text-foreground flex items-center gap-2">
                    <span className="inline-block size-2.5 rounded-full bg-accent" aria-hidden="true" />
                    अभी-अभी (फटाफट खबरें)
                  </h2>
                  <Link href="/news" className="text-xs font-semibold text-accent hover:underline">
                    सभी
                  </Link>
                </div>

                <div className="divide-y divide-border">
                  {latestNews.slice(0, 4).map((article) => (
                    <NewsCard key={article.id} article={article} variant="compact" />
                  ))}
                </div>
              </aside>
            </div>
          ) : (
            <div className="rounded-2xl border border-border bg-surface p-8 text-center space-y-2">
              <p className="font-serif text-xl font-bold text-foreground">
                अभी कोई प्रकाशित मुख्य समाचार उपलब्ध नहीं है
              </p>
              <p className="text-sm text-muted">
                CMS एडमिन पैनल से समाचार प्रकाशित करने पर वे यहाँ तुरंत दिखाई देंगे।
              </p>
            </div>
          )}
        </section>

        {/* SECTION C — Top Stories Grid */}
        <section aria-labelledby="section-top-stories">
          <SectionHeader
            headingId="section-top-stories"
            title="प्रमुख खबरें (Top Stories)"
            subtitle="देश और प्रदेश की सबसे महत्वपूर्ण और पढ़ी जा रही खबरें"
            href="/news"
            ctaLabel="सभी प्रमुख खबरें"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {topStories.map((article) => (
              <NewsCard key={article.id} article={article} variant="grid" showSubheadline />
            ))}
          </div>
        </section>

        {/* SECTION D — Latest News (Chronological) + Sidebar */}
        <section aria-labelledby="section-latest-news" className="offscreen-section">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 min-w-0">
              <SectionHeader
                headingId="section-latest-news"
                title="ताज़ा समाचार (Latest News)"
                subtitle="समय के क्रम में नवीनतम अपडेट"
                href="/news"
                ctaLabel="पूरा न्यूज़ फीड"
              />
              <div className="space-y-3.5">
                {latestNews.map((article) => (
                  <NewsCard key={article.id} article={article} variant="horizontal" />
                ))}
              </div>
            </div>

            <aside className="lg:col-span-4 space-y-5">
              <AdSlot variant="sidebar" label="साइडबार विज्ञापन स्लॉट" />

              {/* Quick Mini E-Paper Card */}
              <div className="rounded-xl border border-border bg-surface p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-accent">
                  डिजिटल अख़बार
                </p>
                <h3 className="mt-1 font-serif text-lg font-bold text-foreground">
                  आज का ई-पेपर पढ़ें
                </h3>
                <p className="mt-1 text-xs text-muted">{epaper.editionName}</p>
                <Link
                  href="/epaper"
                  className="mt-3 inline-flex w-full items-center justify-center rounded-lg bg-accent px-4 py-2.5 text-xs font-bold text-white hover:opacity-95 transition-opacity"
                >
                  ई-पेपर खोलें →
                </Link>
              </div>
            </aside>
          </div>
        </section>

        {/* SECTION E — National News */}
        {nationalNews.length > 0 && (
          <section aria-labelledby="section-national" className="offscreen-section">
            <SectionHeader
              headingId="section-national"
              title="देश (National News)"
              subtitle="राष्ट्रीय नीति, संसद, रेलवे और भारत की प्रमुख खबरें"
              href="/category/desh"
              ctaLabel="देश की सभी खबरें"
            />
            <div
              className={`grid gap-4 ${
                nationalNews.length === 1
                  ? "grid-cols-1"
                  : nationalNews.length === 2
                    ? "grid-cols-1 sm:grid-cols-2"
                    : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
              }`}
            >
              {nationalNews.map((article) => (
                <NewsCard key={article.id} article={article} variant="grid" showSubheadline />
              ))}
            </div>
          </section>
        )}

        {/* SECTION F — Madhya Pradesh News (District-oriented) */}
        {mpNews.length > 0 && (
          <section
            aria-labelledby="section-mp"
            className="offscreen-section rounded-2xl border border-border bg-surface/60 p-4 sm:p-6"
          >
            <SectionHeader
              headingId="section-mp"
              title="मध्य प्रदेश (Madhya Pradesh)"
              subtitle="जिला-वार समाचार चयन — भोपाल, इंदौर, जबलपुर, ग्वालियर, उज्जैन व अन्य संभाग"
              href="/category/madhya-pradesh"
              ctaLabel="मध्य प्रदेश विशेष"
            />
            <DistrictFilterStrip articles={mpNews} />
          </section>
        )}

        {/* SECTION G — Politics & World */}
        {(politicsNews.length > 0 || worldNews.length > 0) && (
          <section aria-labelledby="section-politics" className="offscreen-section">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {politicsNews.length > 0 && (
                <div className={`${worldNews.length > 0 ? "lg:col-span-8" : "lg:col-span-12"} min-w-0`}>
                  <SectionHeader
                    headingId="section-politics"
                    title="राजनीति (Politics)"
                    subtitle="संसद, विधानसभा और राजनीतिक विश्लेषण"
                    href="/category/rajneeti"
                  />
                  <div
                    className={`grid gap-4 ${
                      politicsNews.length === 1 ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"
                    }`}
                  >
                    {politicsNews.map((article) => (
                      <NewsCard key={article.id} article={article} variant={politicsNews.length === 1 ? "horizontal" : "grid"} showSubheadline />
                    ))}
                  </div>
                </div>
              )}

              {worldNews.length > 0 && (
                <div className={`${politicsNews.length > 0 ? "lg:col-span-4" : "lg:col-span-12"} min-w-0`}>
                  <SectionHeader
                    title="दुनिया (World)"
                    subtitle="अंतरराष्ट्रीय घटनाक्रम"
                    href="/category/duniya"
                  />
                  <div className="space-y-4">
                    {worldNews.map((article) => (
                      <NewsCard key={article.id} article={article} variant="grid" showSubheadline />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* SECTION H — Business and Technology */}
        {businessAndTechNews.length > 0 && (
          <section aria-labelledby="section-biz-tech" className="offscreen-section">
            <SectionHeader
              headingId="section-biz-tech"
              title="बिजनेस और टेक्नोलॉजी (Business & Tech)"
              subtitle="बाज़ार, स्टार्टअप, एआई और डिजिटल नवाचार"
              href="/category/business"
              ctaLabel="बिजनेस व टेक"
            />
            <div className={`grid gap-4 ${businessAndTechNews.length === 1 ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2"}`}>
              {businessAndTechNews.map((article) => (
                <NewsCard key={article.id} article={article} variant="horizontal" />
              ))}
            </div>
          </section>
        )}

        {/* SECTION I — Entertainment and Religion */}
        {entertainmentAndReligionNews.length > 0 && (
          <section aria-labelledby="section-ent-rel" className="offscreen-section">
            <SectionHeader
              headingId="section-ent-rel"
              title="मनोरंजन और धर्म-अध्यात्म"
              subtitle="सिनेमा, ओटीटी, भारतीय संस्कृति, पंचांग और तीर्थ"
              href="/category/manoranjan"
              ctaLabel="और देखें"
            />
            <div className={`grid gap-4 ${entertainmentAndReligionNews.length === 1 ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2"}`}>
              {entertainmentAndReligionNews.map((article) => (
                <NewsCard key={article.id} article={article} variant="horizontal" />
              ))}
            </div>
          </section>
        )}

        {/* SECTION J — Sports & Education */}
        {sportsAndEducationNews.length > 0 && (
          <section aria-labelledby="section-sports" className="offscreen-section">
            <SectionHeader
              headingId="section-sports"
              title="खेल और शिक्षा (Sports & Education)"
              subtitle="क्रिकेट, एथलेटिक्स, परीक्षाएं और करियर अपडेट"
              href="/category/khel"
              ctaLabel="खेल जगत"
            />
            <div className={`grid gap-4 ${sportsAndEducationNews.length === 1 ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2"}`}>
              {sportsAndEducationNews.map((article) => (
                <NewsCard key={article.id} article={article} variant="horizontal" />
              ))}
            </div>
          </section>
        )}

        {/* SECTION K — Video News */}
        <section
          aria-labelledby="section-videos"
          className="offscreen-section rounded-2xl bg-[#081c3d] text-white p-4 sm:p-6"
        >
          <div className="flex items-end justify-between gap-4 border-b border-white/15 pb-3 mb-4">
            <div>
              <h2 id="section-videos" className="font-serif text-xl sm:text-2xl font-bold flex items-center gap-2">
                <span className="inline-block w-1.5 h-6 rounded-full bg-[#e30900]" aria-hidden="true" />
                वीडियो समाचार (Video News)
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm text-[#cbd5e1]">
                दैनिक बुलेटिन, ग्राउंड रिपोर्ट और विशेष चर्चा
              </p>
            </div>
            <Link href="/videos" className="text-xs sm:text-sm font-semibold text-[#cddefc] hover:underline shrink-0">
              सभी वीडियो →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {videos.map((video) => (
              <article
                key={video.id}
                className="group rounded-xl border border-white/10 bg-white/5 overflow-hidden hover:border-[#cddefc]/60 transition-colors"
              >
                <Link href="/videos" className="block">
                  <div className="aspect-video relative overflow-hidden bg-black">
                    <Image
                      src={video.thumbnailUrl}
                      alt={video.title}
                      width={800}
                      height={450}
                      className="w-full h-full object-cover opacity-90 group-hover:scale-[1.03] transition-transform duration-300"
                    />
                    <span className="absolute inset-0 flex items-center justify-center">
                      <span className="size-11 rounded-full bg-[#e30900]/90 text-white flex items-center justify-center shadow-lg">
                        <svg className="size-5 ml-0.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <path d="M8 5v14l11-7z" />
                        </svg>
                      </span>
                    </span>
                    <span className="absolute bottom-2 right-2 rounded bg-black/80 px-2 py-0.5 text-[11px] font-semibold">
                      {video.duration}
                    </span>
                  </div>
                  <div className="p-3.5">
                    <div className="flex items-center justify-between text-[11px] text-[#cddefc] mb-1">
                      <span>{video.categoryName}</span>
                      <span className="text-[#cbd5e1]">{video.publishedTimeLabel}</span>
                    </div>
                    <h3 className="font-serif text-sm sm:text-base font-bold leading-snug line-clamp-2 group-hover:text-[#cddefc] transition-colors">
                      {video.title}
                    </h3>
                  </div>
                </Link>
              </article>
            ))}
          </div>
        </section>

        {/* SECTION L — Photo Gallery */}
        <section aria-labelledby="section-photos" className="offscreen-section">
          <SectionHeader
            headingId="section-photos"
            title="फोटो गैलरी (Photo Gallery)"
            subtitle="तस्वीरों की जुबानी — प्रमुख घटनाएं और सांस्कृतिक झलकियां"
            href="/photos"
            ctaLabel="सभी एल्बम"
          />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {photos.map((album) => (
              <article
                key={album.id}
                className="group rounded-xl border border-border bg-surface overflow-hidden hover:border-accent/40 transition-colors"
              >
                <Link href="/photos" className="block">
                  <div className="aspect-video relative overflow-hidden bg-background">
                    <Image
                      src={album.coverUrl}
                      alt={album.title}
                      width={800}
                      height={450}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                    <span className="absolute bottom-2.5 right-2.5 rounded-md bg-black/80 px-2.5 py-1 text-xs font-semibold text-white">
                      {album.photoCount} तस्वीरें
                    </span>
                  </div>
                  <div className="p-4">
                    <p className="text-xs font-semibold text-accent mb-1">
                      {album.categoryName} • {album.publishedTimeLabel}
                    </p>
                    <h3 className="font-serif text-base font-bold text-foreground leading-snug group-hover:text-accent transition-colors line-clamp-2">
                      {album.title}
                    </h3>
                  </div>
                </Link>
              </article>
            ))}
          </div>
        </section>

        {/* SECTION M — E-Paper Preview */}
        <section
          aria-labelledby="section-epaper"
          className="offscreen-section rounded-2xl border border-border bg-surface p-5 sm:p-8"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-4 flex justify-center">
              <Link
                href="/epaper"
                className="block w-56 sm:w-64 aspect-[3/4] rounded-xl overflow-hidden border border-border shadow-md hover:shadow-xl transition-shadow bg-background"
              >
                <Image
                  src={epaper.coverUrl}
                  alt="अनमोल संदेश ई-पेपर प्रथम पृष्ठ पूर्वावलोकन"
                  width={600}
                  height={800}
                  className="w-full h-full object-cover"
                />
              </Link>
            </div>

            <div className="md:col-span-8">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-muted px-3 py-1 text-xs font-bold text-accent">
                दैनिक ई-पेपर (E-Paper)
              </span>
              <h2
                id="section-epaper"
                className="mt-3 font-serif text-2xl sm:text-3xl font-bold text-foreground"
              >
                {epaper.editionName}
              </h2>
              <p className="mt-1 text-sm font-medium text-muted">{epaper.dateLabel}</p>

              <ul className="mt-4 space-y-2 text-sm text-foreground">
                {epaper.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span className="text-accent font-bold" aria-hidden="true">
                      ✓
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-5 flex flex-wrap gap-2">
                {epaper.editionsAvailable.map((city) => (
                  <Link
                    key={city}
                    href={`/epaper?edition=${encodeURIComponent(city)}`}
                    className="rounded-md border border-border bg-background px-3 py-1 text-xs font-medium text-foreground hover:border-accent hover:text-accent transition-colors"
                  >
                    {city} संस्करण
                  </Link>
                ))}
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href={`/epaper/${epaper.publicationDate}`}
                  className="inline-flex items-center justify-center rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-white hover:opacity-95 transition-opacity"
                >
                  ई-पेपर पढ़ें →
                </Link>
                <Link
                  href="/epaper"
                  className="inline-flex items-center justify-center rounded-lg border border-border bg-background px-5 py-2.5 text-sm font-semibold text-foreground hover:border-accent hover:text-accent transition-colors"
                >
                  सभी पुराने अंक देखें
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-muted">
          ताज़ा समाचार लोड हो रहे हैं...
        </div>
      }
    >
      <HomePageContent />
    </Suspense>
  );
}
