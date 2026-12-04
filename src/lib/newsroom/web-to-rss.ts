import type { WebConvertedArticlePreview } from "@/types/newsroom";
import { decodeXmlEntities, parseRssOrAtomFeed } from "./rss-parser";
import { safeFetchText, type SafeFetchOptions } from "./ssrf";
import { normalizeArticleUrl } from "./url-normalizer";

export const WEB_RSS_CONVERTER_HASH = "#anmol-web-rss";

const EXCLUDED_URL_SEGMENTS = new Set([
  "login",
  "signup",
  "register",
  "signin",
  "logout",
  "account",
  "profile",
  "privacy",
  "privacy-policy",
  "terms",
  "terms-of-use",
  "cookie-policy",
  "about",
  "about-us",
  "contact",
  "contact-us",
  "advertise",
  "careers",
  "epaper",
  "rss",
  "feed",
  "sitemap",
  "search",
  "tag",
  "tags",
  "topic",
  "topics",
  "author",
  "authors",
  "newsletter",
  "subscribe",
  "app-download",
  "web-stories",
]);

const SKIP_FILE_EXTENSIONS = /\.(?:jpg|jpeg|png|webp|gif|svg|ico|css|js|pdf|mp4|mp3|zip|xml|json)$/i;

export interface WebToRssConversionResult {
  channelTitle: string;
  websiteUrl: string;
  converterFeedUrl: string;
  rssXml: string;
  items: WebConvertedArticlePreview[];
}

export function isConvertedWebFeedUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.hash === WEB_RSS_CONVERTER_HASH;
  } catch {
    return rawUrl.trim().endsWith(WEB_RSS_CONVERTER_HASH);
  }
}

export function stripConverterMarker(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.hash === WEB_RSS_CONVERTER_HASH) {
      parsed.hash = "";
    }
    return parsed.toString();
  } catch {
    return rawUrl.trim().replace(/#anmol-web-rss$/i, "");
  }
}

export function toConvertedWebFeedUrl(websiteUrl: string): string {
  const parsed = new URL(websiteUrl.trim());
  parsed.hash = WEB_RSS_CONVERTER_HASH;
  return parsed.toString();
}

function escapeXmlCdata(value: string): string {
  return value.replace(/\]\]>/g, "]]]]><![CDATA[>");
}

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function stripTags(html: string): string {
  return decodeXmlEntities(html)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseIsoOrNull(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const ts = Date.parse(raw.trim());
  if (Number.isNaN(ts)) return null;
  return new Date(ts).toISOString();
}

function resolveSafeHttpUrl(rawHref: string, baseUrl: string): string | null {
  const trimmed = rawHref.trim();
  if (!trimmed || trimmed.startsWith("#") || /^(javascript|mailto|tel|data):/i.test(trimmed)) {
    return null;
  }
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
      return null;
    }
    resolved.hash = "";
    return resolved.toString();
  } catch {
    return null;
  }
}

function getNormalizedDomain(hostname: string): string {
  return hostname.toLowerCase().replace(/^(?:www|m|amp)\./, "");
}

function isLikelyNewsArticleUrl(candidateUrl: string, basePageUrl: string): boolean {
  let candidate: URL;
  let base: URL;
  try {
    candidate = new URL(candidateUrl);
    base = new URL(basePageUrl);
  } catch {
    return false;
  }

  // Keep articles on same publisher domain (or immediate subdomain)
  const candDomain = getNormalizedDomain(candidate.hostname);
  const baseDomain = getNormalizedDomain(base.hostname);
  if (candDomain !== baseDomain && !candDomain.endsWith(`.${baseDomain}`)) {
    return false;
  }

  const candNorm = candidate.pathname.replace(/\/+$/, "") || "/";
  const baseNorm = base.pathname.replace(/\/+$/, "") || "/";
  if (candNorm === "/" || candNorm === baseNorm) {
    return false;
  }
  if (SKIP_FILE_EXTENSIONS.test(candNorm)) {
    return false;
  }

  const segments = candNorm.split("/").filter(Boolean);
  if (segments.length === 0) return false;

  const firstSeg = segments[0].toLowerCase();
  const lastSeg = segments[segments.length - 1].toLowerCase();
  if (EXCLUDED_URL_SEGMENTS.has(firstSeg) || EXCLUDED_URL_SEGMENTS.has(lastSeg)) {
    return false;
  }

  // Category index sub-pages without story slug/id usually have 1 short segment
  if (segments.length === 1 && !/\d{4,}|[-_].*[-_]/.test(lastSeg)) {
    return false;
  }

  // Must look like an article slug: contains hyphenated slug words, numeric story id, or .html/.cms/.ece
  const hasStorySlugShape =
    /[-_]/.test(lastSeg) ||
    /\d{4,}/.test(lastSeg) ||
    /\.(?:html|htm|cms|ece|php)$/i.test(lastSeg) ||
    segments.length >= 2;

  return hasStorySlugShape;
}

function isCleanHeadline(text: string): boolean {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length < 18 || clean.length > 260) return false;
  // Require at least 3 word-like tokens (works for both Devanagari and Latin)
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length < 3) return false;
  if (/^(read more|more news|और पढ़ें|यहाँ क्लिक करें|home|menu|login)$/i.test(clean)) {
    return false;
  }
  return true;
}

function extractPageTitle(html: string, fallbackUrl: string): string {
  const ogMatch =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i);
  if (ogMatch?.[1]) {
    const clean = stripTags(ogMatch[1]);
    if (clean.length >= 3) return clean.slice(0, 140);
  }
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch?.[1]) {
    const clean = stripTags(titleMatch[1]);
    if (clean.length >= 3) return clean.slice(0, 140);
  }
  return new URL(fallbackUrl).hostname.replace(/^www\./, "");
}

function extractImageFromObject(imgField: unknown, baseUrl: string): string | null {
  if (typeof imgField === "string") {
    return resolveSafeHttpUrl(imgField, baseUrl);
  }
  if (Array.isArray(imgField) && imgField.length > 0) {
    return extractImageFromObject(imgField[0], baseUrl);
  }
  if (imgField && typeof imgField === "object") {
    const rec = imgField as Record<string, unknown>;
    const urlVal = rec.url ?? rec.contentUrl ?? rec.src;
    if (typeof urlVal === "string") {
      return resolveSafeHttpUrl(urlVal, baseUrl);
    }
  }
  return null;
}

function extractAuthorFromObject(authorField: unknown): string | null {
  if (typeof authorField === "string" && authorField.trim()) {
    return authorField.trim().slice(0, 120);
  }
  if (Array.isArray(authorField) && authorField.length > 0) {
    return extractAuthorFromObject(authorField[0]);
  }
  if (authorField && typeof authorField === "object") {
    const name = (authorField as Record<string, unknown>).name;
    if (typeof name === "string" && name.trim()) {
      return name.trim().slice(0, 120);
    }
  }
  return null;
}

function collectFromJsonLd(html: string, baseUrl: string): WebConvertedArticlePreview[] {
  const results: WebConvertedArticlePreview[] = [];
  const scriptMatches =
    html.match(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) ??
    [];

  const visitNode = (node: unknown, depth = 0) => {
    if (!node || depth > 6 || results.length >= 40) return;
    if (Array.isArray(node)) {
      for (const item of node) visitNode(item, depth + 1);
      return;
    }
    if (typeof node !== "object") return;
    const rec = node as Record<string, unknown>;

    const rawType = Array.isArray(rec["@type"])
      ? rec["@type"].join(",")
      : String(rec["@type"] ?? "");
    const isArticleType = /Article|NewsArticle|ReportageNewsArticle|WebPage|ListItem/i.test(
      rawType,
    );

    if (isArticleType) {
      const target =
        rec.item && typeof rec.item === "object" && !Array.isArray(rec.item)
          ? (rec.item as Record<string, unknown>)
          : rec;
      const rawUrl =
        (typeof target.url === "string" && target.url) ||
        (typeof target["@id"] === "string" && target["@id"]) ||
        (typeof rec.url === "string" && rec.url) ||
        "";
      const rawTitle =
        (typeof target.headline === "string" && target.headline) ||
        (typeof target.name === "string" && target.name) ||
        (typeof rec.name === "string" && rec.name) ||
        "";

      if (rawUrl && rawTitle) {
        const resolved = resolveSafeHttpUrl(rawUrl, baseUrl);
        const title = decodeXmlEntities(rawTitle).replace(/\s+/g, " ").trim();
        if (resolved && isCleanHeadline(title) && isLikelyNewsArticleUrl(resolved, baseUrl)) {
          const summary =
            typeof target.description === "string" && target.description.trim()
              ? stripTags(target.description).slice(0, 400)
              : null;
          results.push({
            title,
            link: resolved,
            summary,
            publishedAt: parseIsoOrNull(target.datePublished ?? target.dateModified),
            imageUrl: extractImageFromObject(target.image ?? target.thumbnailUrl, baseUrl),
            author: extractAuthorFromObject(target.author),
          });
        }
      }
    }

    if (rec["@graph"]) visitNode(rec["@graph"], depth + 1);
    if (rec.mainEntity) visitNode(rec.mainEntity, depth + 1);
    if (rec.itemListElement) visitNode(rec.itemListElement, depth + 1);
  };

  for (const tag of scriptMatches.slice(0, 12)) {
    const inner = tag.replace(/^<script[^>]*>/i, "").replace(/<\/script>$/i, "").trim();
    if (!inner || inner.length > 500_000) continue;
    try {
      visitNode(JSON.parse(inner));
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }

  return results;
}

function collectFromEmbeddedAppState(html: string, baseUrl: string): WebConvertedArticlePreview[] {
  const results: WebConvertedArticlePreview[] = [];
  const nextDataMatch = html.match(
    /<script\b[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i,
  );
  if (!nextDataMatch?.[1] || nextDataMatch[1].length > 1_200_000) {
    return results;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(nextDataMatch[1]);
  } catch {
    return results;
  }

  let visitedNodes = 0;
  const walk = (node: unknown, depth: number) => {
    if (!node || depth > 9 || visitedNodes > 4000 || results.length >= 40) return;
    visitedNodes += 1;

    if (Array.isArray(node)) {
      for (const item of node) walk(item, depth + 1);
      return;
    }
    if (typeof node !== "object") return;
    const rec = node as Record<string, unknown>;

    const rawTitle =
      (typeof rec.headline === "string" && rec.headline) ||
      (typeof rec.title === "string" && rec.title) ||
      (typeof rec.webTitle === "string" && rec.webTitle) ||
      "";
    const rawLink =
      (typeof rec.url === "string" && rec.url) ||
      (typeof rec.canonicalUrl === "string" && rec.canonicalUrl) ||
      (typeof rec.webUrl === "string" && rec.webUrl) ||
      (typeof rec.permalink === "string" && rec.permalink) ||
      (typeof rec.slug === "string" && rec.slug.startsWith("/") ? rec.slug : "");

    if (rawTitle && rawLink) {
      const resolved = resolveSafeHttpUrl(rawLink, baseUrl);
      const title = decodeXmlEntities(rawTitle).replace(/\s+/g, " ").trim();
      if (resolved && isCleanHeadline(title) && isLikelyNewsArticleUrl(resolved, baseUrl)) {
        const summaryRaw =
          typeof rec.summary === "string"
            ? rec.summary
            : typeof rec.description === "string"
              ? rec.description
              : typeof rec.excerpt === "string"
                ? rec.excerpt
                : null;
        results.push({
          title,
          link: resolved,
          summary: summaryRaw ? stripTags(summaryRaw).slice(0, 400) : null,
          publishedAt: parseIsoOrNull(
            rec.publishedAt ?? rec.publishDate ?? rec.datePublished ?? rec.createdAt,
          ),
          imageUrl: extractImageFromObject(
            rec.imageUrl ?? rec.image ?? rec.thumbnail ?? rec.thumb,
            baseUrl,
          ),
          author: extractAuthorFromObject(rec.author ?? rec.byline),
        });
      }
    }

    for (const val of Object.values(rec)) {
      if (val && typeof val === "object") {
        walk(val, depth + 1);
      }
    }
  };

  walk(parsed, 0);
  return results;
}

function extractFirstImgSrc(fragment: string, baseUrl: string): string | null {
  const imgTag = fragment.match(/<img\b[^>]*>/i)?.[0];
  if (!imgTag) return null;
  const srcMatch =
    imgTag.match(/\bdata-src=["']([^"']+)["']/i) ??
    imgTag.match(/\bdata-original=["']([^"']+)["']/i) ??
    imgTag.match(/\bsrc=["']([^"']+)["']/i);
  if (!srcMatch?.[1]) return null;
  return resolveSafeHttpUrl(srcMatch[1], baseUrl);
}

function extractTimeIso(fragment: string): string | null {
  const timeMatch = fragment.match(/<time\b[^>]*\bdatetime=["']([^"']+)["']/i);
  if (timeMatch?.[1]) {
    return parseIsoOrNull(timeMatch[1]);
  }
  return null;
}

function collectFromHtmlCards(html: string, baseUrl: string): WebConvertedArticlePreview[] {
  const cleanedHtml = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, " ")
    .replace(/<(nav|footer|aside|form)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");

  const mainScopeMatch = cleanedHtml.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const scope = mainScopeMatch ? mainScopeMatch[1] : cleanedHtml;

  const candidates: WebConvertedArticlePreview[] = [];

  // Pass A: <article> cards
  const articleBlocks = scope.match(/<article\b[^>]*>[\s\S]*?<\/article>/gi) ?? [];
  for (const block of articleBlocks) {
    const anchorMatch =
      block.match(/<h[1-4]\b[^>]*>[\s\S]*?<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>[\s\S]*?<\/h[1-4]>/i) ??
      block.match(/<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    if (!anchorMatch) continue;

    const resolved = resolveSafeHttpUrl(anchorMatch[1], baseUrl);
    if (!resolved || !isLikelyNewsArticleUrl(resolved, baseUrl)) continue;

    const headingFallback = block.match(/<h[1-4]\b[^>]*>([\s\S]*?)<\/h[1-4]>/i)?.[1] ?? "";
    const anchorTitle = stripTags(anchorMatch[2]);
    const title = isCleanHeadline(anchorTitle)
      ? anchorTitle
      : stripTags(headingFallback);
    if (!isCleanHeadline(title)) continue;

    const pMatch = block.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i);
    const summary = pMatch ? stripTags(pMatch[1]).slice(0, 400) : null;

    candidates.push({
      title,
      link: resolved,
      summary: summary && summary.length >= 20 ? summary : null,
      publishedAt: extractTimeIso(block),
      imageUrl: extractFirstImgSrc(block, baseUrl),
      author: null,
    });
  }

  // Pass B: Heading links (<h2><a href="...">...</a></h2> or <a><h2>...</h2></a>)
  const headingAnchorRegex =
    /<(?:h[1-4]\b[^>]*>[\s\S]{0,120}?<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>[\s\S]{0,120}?<\/h[1-4]>|<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>[\s\S]{0,160}?<h[1-4]\b[^>]*>([\s\S]*?)<\/h[1-4]>[\s\S]{0,160}?<\/a>)/gi;

  for (const match of scope.matchAll(headingAnchorRegex)) {
    const rawHref = match[1] ?? match[3] ?? "";
    const rawTitle = match[2] ?? match[4] ?? "";
    const resolved = resolveSafeHttpUrl(rawHref, baseUrl);
    if (!resolved || !isLikelyNewsArticleUrl(resolved, baseUrl)) continue;
    const title = stripTags(rawTitle);
    if (!isCleanHeadline(title)) continue;
    candidates.push({
      title,
      link: resolved,
      summary: null,
      publishedAt: null,
      imageUrl: extractFirstImgSrc(match[0], baseUrl),
      author: null,
    });
  }

  // Pass C: General anchor tags inside main/listing scope with story-shaped URLs & headline text
  const generalAnchorRegex =
    /<a\b([^>]*\bhref=["']([^"']+)["'][^>]*)>([\s\S]*?)<\/a>/gi;

  for (const match of scope.matchAll(generalAnchorRegex)) {
    const attrs = match[1] ?? "";
    const rawHref = match[2] ?? "";
    const innerHtml = match[3] ?? "";
    const resolved = resolveSafeHttpUrl(rawHref, baseUrl);
    if (!resolved || !isLikelyNewsArticleUrl(resolved, baseUrl)) continue;

    const attrTitle = attrs.match(/\btitle=["']([^"']+)["']/i)?.[1];
    const cleanInner = stripTags(innerHtml);
    const title = isCleanHeadline(cleanInner)
      ? cleanInner
      : attrTitle
        ? decodeXmlEntities(attrTitle).replace(/\s+/g, " ").trim()
        : "";
    if (!isCleanHeadline(title)) continue;

    candidates.push({
      title,
      link: resolved,
      summary: null,
      publishedAt: null,
      imageUrl: extractFirstImgSrc(innerHtml, baseUrl),
      author: null,
    });
  }

  return candidates;
}

export function buildRss2Xml(
  channel: {
    title: string;
    link: string;
    description?: string | null;
    language?: string;
  },
  items: WebConvertedArticlePreview[],
): string {
  const safeChannelTitle = escapeXmlCdata(channel.title || "Anmol Sandesh Converted RSS");
  const safeChannelLink = escapeXmlAttr(stripConverterMarker(channel.link));
  const safeChannelDesc = escapeXmlCdata(
    channel.description?.trim() || `${channel.title} — Web Link to RSS 2.0 Feed`,
  );
  const lang = escapeXmlAttr(channel.language || "hi");
  const nowRfc = new Date().toUTCString();

  const itemBlocks = items
    .map((item) => {
      const pubDateRfc = item.publishedAt
        ? new Date(item.publishedAt).toUTCString()
        : nowRfc;
      const cleanSummary =
        item.summary?.trim() ||
        item.title;
      const enclosureXml = item.imageUrl
        ? `\n      <enclosure url="${escapeXmlAttr(item.imageUrl)}" length="0" type="image/jpeg" />`
        : "";
      const authorXml = item.author
        ? `\n      <author><![CDATA[${escapeXmlCdata(item.author)}]]></author>`
        : "";

      return [
        "    <item>",
        `      <title><![CDATA[${escapeXmlCdata(item.title)}]]></title>`,
        `      <link>${escapeXmlAttr(item.link)}</link>`,
        `      <guid isPermaLink="true">${escapeXmlAttr(item.link)}</guid>`,
        `      <pubDate>${pubDateRfc}</pubDate>`,
        `      <description><![CDATA[${escapeXmlCdata(cleanSummary)}]]></description>${authorXml}${enclosureXml}`,
        "    </item>",
      ].join("\n");
    })
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0">',
    "  <channel>",
    `    <title><![CDATA[${safeChannelTitle}]]></title>`,
    `    <link>${safeChannelLink}</link>`,
    `    <description><![CDATA[${safeChannelDesc}]]></description>`,
    `    <language>${lang}</language>`,
    `    <lastBuildDate>${nowRfc}</lastBuildDate>`,
    "    <generator>Anmol Sandesh Web-to-RSS Converter</generator>",
    itemBlocks,
    "  </channel>",
    "</rss>",
  ].join("\n");
}

function mergeArticleCandidates(
  groups: WebConvertedArticlePreview[][],
  maxItems: number,
): WebConvertedArticlePreview[] {
  const byCanonicalUrl = new Map<string, WebConvertedArticlePreview>();

  for (const group of groups) {
    for (const candidate of group) {
      let canonical: string;
      try {
        canonical = normalizeArticleUrl(candidate.link);
      } catch {
        continue;
      }

      const existing = byCanonicalUrl.get(canonical);
      if (!existing) {
        if (byCanonicalUrl.size >= maxItems) continue;
        byCanonicalUrl.set(canonical, candidate);
      } else {
        // Enrich existing entry with richer metadata from later passes without replacing order
        byCanonicalUrl.set(canonical, {
          title:
            existing.title.length >= candidate.title.length
              ? existing.title
              : candidate.title,
          link: existing.link,
          summary: existing.summary ?? candidate.summary,
          publishedAt: existing.publishedAt ?? candidate.publishedAt,
          imageUrl: existing.imageUrl ?? candidate.imageUrl,
          author: existing.author ?? candidate.author,
        });
      }
    }
  }

  return Array.from(byCanonicalUrl.values());
}

export function convertWebHtmlToRss(
  rawHtml: string,
  pageUrl: string,
  options: { titleOverride?: string; maxItems?: number } = {},
): WebToRssConversionResult {
  const cleanPageUrl = stripConverterMarker(pageUrl);
  const channelTitle =
    options.titleOverride?.trim() || extractPageTitle(rawHtml, cleanPageUrl);
  const maxItems = Math.max(1, Math.min(50, options.maxItems ?? 30));

  const jsonLdItems = collectFromJsonLd(rawHtml, cleanPageUrl);
  const appStateItems = collectFromEmbeddedAppState(rawHtml, cleanPageUrl);
  const cardItems = collectFromHtmlCards(rawHtml, cleanPageUrl);

  const items = mergeArticleCandidates([jsonLdItems, appStateItems, cardItems], maxItems);
  const rssXml = buildRss2Xml(
    {
      title: channelTitle,
      link: cleanPageUrl,
      description: `${channelTitle} श्रेणी से स्वचालित RSS 2.0 फ़ीड`,
    },
    items,
  );

  // Verify generated RSS XML parses cleanly through the platform's parser
  parseRssOrAtomFeed(rssXml, cleanPageUrl);

  return {
    channelTitle,
    websiteUrl: cleanPageUrl,
    converterFeedUrl: toConvertedWebFeedUrl(cleanPageUrl),
    rssXml,
    items,
  };
}

export async function convertWebLinkToRss(
  websiteUrl: string,
  options: SafeFetchOptions & { titleOverride?: string; maxItems?: number } = {},
): Promise<WebToRssConversionResult> {
  const targetUrl = stripConverterMarker(websiteUrl);
  const res = await safeFetchText(targetUrl, {
    ...options,
    maxBytes: options.maxBytes ?? 4 * 1024 * 1024,
    timeoutMs: options.timeoutMs ?? 12_000,
    headers: {
      "Accept-Language": "hi-IN,hi;q=0.9,en-US;q=0.8,en;q=0.7",
      ...options.headers,
    },
  });

  if (res.status < 200 || res.status >= 400 || !res.text.trim()) {
    throw new Error(`वेब पेज लोड नहीं हो सका (HTTP ${res.status})।`);
  }

  // If the pasted web link is already an RSS/Atom XML feed, normalize it cleanly
  try {
    const parsedDirect = parseRssOrAtomFeed(res.text, res.finalUrl);
    const previewItems: WebConvertedArticlePreview[] = parsedDirect.items
      .slice(0, options.maxItems ?? 30)
      .map((item) => ({
        title: item.title,
        link: item.link,
        summary: item.description,
        publishedAt: item.publishedAt ? item.publishedAt.toISOString() : null,
        imageUrl: null,
        author: item.author,
      }));
    const rssXml = buildRss2Xml(
      {
        title: options.titleOverride?.trim() || parsedDirect.title,
        link: res.finalUrl,
        description: parsedDirect.description,
      },
      previewItems,
    );
    return {
      channelTitle: options.titleOverride?.trim() || parsedDirect.title,
      websiteUrl: res.finalUrl,
      converterFeedUrl: res.finalUrl,
      rssXml,
      items: previewItems,
    };
  } catch {
    // HTML page -> extract category stories and convert to RSS 2.0 XML
  }

  const converted = convertWebHtmlToRss(res.text, res.finalUrl, options);
  if (converted.items.length === 0) {
    throw new Error(
      "इस वेब लिंक से कोई समाचार लेख सूची नहीं निकाली जा सकी। संभव है कि पृष्ठ जावास्क्रिप्ट से रेंडर होता हो या लॉगिन/बॉट सुरक्षा लगी हो।",
    );
  }

  return converted;
}
