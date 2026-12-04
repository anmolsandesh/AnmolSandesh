import type { DiscoveredFeedCandidate } from "@/types/newsroom";
import { parseRssOrAtomFeed } from "./rss-parser";
import { safeFetchText, type SafeFetchOptions } from "./ssrf";
import { convertWebHtmlToRss, stripConverterMarker } from "./web-to-rss";

const COMMON_FEED_PATHS = [
  "/feed",
  "/rss",
  "/rss.xml",
  "/atom.xml",
  "/feed.xml",
  "/feeds/posts/default",
];

function extractAlternateFeedLinks(html: string, baseUrl: string): string[] {
  const urls = new Set<string>();
  const linkTags = html.match(/<link\b[^>]*>/gi) ?? [];
  for (const tag of linkTags) {
    const relMatch = tag.match(/\brel=["']([^"']+)["']/i);
    const typeMatch = tag.match(/\btype=["']([^"']+)["']/i);
    const hrefMatch = tag.match(/\bhref=["']([^"']+)["']/i);
    if (!hrefMatch) continue;

    const rel = relMatch?.[1]?.toLowerCase() ?? "";
    const type = typeMatch?.[1]?.toLowerCase() ?? "";
    if (
      rel.includes("alternate") &&
      (type.includes("rss") || type.includes("atom") || type.includes("xml"))
    ) {
      try {
        urls.add(new URL(hrefMatch[1], baseUrl).toString());
      } catch {
        // Ignore malformed relative href
      }
    }
  }
  return Array.from(urls);
}

function isFeedRelatedToCategoryUrl(feedUrl: string, categoryPageUrl: string): boolean {
  try {
    const feed = new URL(feedUrl);
    const page = new URL(categoryPageUrl);
    const pageSegments = page.pathname.split("/").filter(Boolean);
    if (pageSegments.length === 0) return true;
    const feedPath = feed.pathname.toLowerCase();
    return pageSegments.some((seg) => seg.length >= 3 && feedPath.includes(seg.toLowerCase()));
  } catch {
    return false;
  }
}

async function validateCandidateFeed(
  candidateUrl: string,
  method: DiscoveredFeedCandidate["sourceMethod"],
  categoryPageUrl: string,
  fetchOptions: SafeFetchOptions,
): Promise<DiscoveredFeedCandidate | null> {
  try {
    const res = await safeFetchText(candidateUrl, {
      ...fetchOptions,
      timeoutMs: fetchOptions.timeoutMs ?? 8_000,
    });
    if (res.status < 200 || res.status >= 400 || !res.text.trim()) {
      return null;
    }
    const parsed = parseRssOrAtomFeed(res.text, res.finalUrl);
    return {
      feedUrl: res.finalUrl,
      title: parsed.title,
      format: parsed.format,
      itemCount: parsed.items.length,
      sampleTitle: parsed.items[0]?.title,
      sourceMethod: method,
      isCategorySpecific: isFeedRelatedToCategoryUrl(res.finalUrl, categoryPageUrl),
      sourceWebsiteUrl: categoryPageUrl,
    };
  } catch {
    return null;
  }
}

export async function discoverFeedsFromWebsiteUrl(
  websiteUrl: string,
  fetchOptions: SafeFetchOptions = {},
): Promise<DiscoveredFeedCandidate[]> {
  const cleanWebsiteUrl = stripConverterMarker(websiteUrl);
  const initial = await safeFetchText(cleanWebsiteUrl, {
    ...fetchOptions,
    maxBytes: fetchOptions.maxBytes ?? 4 * 1024 * 1024,
    timeoutMs: fetchOptions.timeoutMs ?? 10_000,
  });

  if (initial.status < 200 || initial.status >= 400) {
    throw new Error(`वेबसाइट से प्रतिक्रिया प्राप्त नहीं हुई (HTTP ${initial.status})।`);
  }

  // Case 1: User pasted a direct RSS/Atom feed URL
  try {
    const directParsed = parseRssOrAtomFeed(initial.text, initial.finalUrl);
    return [
      {
        feedUrl: initial.finalUrl,
        title: directParsed.title,
        format: directParsed.format,
        itemCount: directParsed.items.length,
        sampleTitle: directParsed.items[0]?.title,
        sourceMethod: "direct_feed",
        isCategorySpecific: true,
        sourceWebsiteUrl: initial.finalUrl,
        previewItems: directParsed.items.slice(0, 15).map((item) => ({
          title: item.title,
          link: item.link,
          summary: item.description,
          publishedAt: item.publishedAt ? item.publishedAt.toISOString() : null,
          imageUrl: null,
          author: item.author,
        })),
      },
    ];
  } catch {
    // Not a direct XML feed; continue with HTML inspection + Web-to-RSS conversion
  }

  const seenUrls = new Set<string>();
  const discovered: DiscoveredFeedCandidate[] = [];

  // 1. Check HTML <link rel="alternate"> RSS/Atom links
  const htmlLinks = extractAlternateFeedLinks(initial.text, initial.finalUrl);
  for (const candidateUrl of htmlLinks.slice(0, 6)) {
    if (seenUrls.has(candidateUrl)) continue;
    seenUrls.add(candidateUrl);
    const valid = await validateCandidateFeed(
      candidateUrl,
      "html_link",
      initial.finalUrl,
      fetchOptions,
    );
    if (valid && !discovered.some((d) => d.feedUrl === valid.feedUrl)) {
      discovered.push(valid);
    }
  }

  // 2. Also probe category-local feed suffix (e.g. /category/rss or /category/feed)
  const pageUrlObj = new URL(initial.finalUrl);
  const trimmedPath = pageUrlObj.pathname.replace(/\/+$/, "");
  if (trimmedPath && trimmedPath !== "/") {
    for (const suffix of ["/feed", "/rss", ".xml"]) {
      const catFeedCandidate = `${pageUrlObj.origin}${trimmedPath}${suffix}`;
      if (seenUrls.has(catFeedCandidate)) continue;
      seenUrls.add(catFeedCandidate);
      const valid = await validateCandidateFeed(
        catFeedCandidate,
        "common_path",
        initial.finalUrl,
        fetchOptions,
      );
      if (valid && !discovered.some((d) => d.feedUrl === valid.feedUrl)) {
        discovered.push(valid);
      }
    }
  }

  // 3. Always build an HTML Category Web-to-RSS 2.0 candidate for the exact category link
  try {
    const converted = convertWebHtmlToRss(initial.text, initial.finalUrl, { maxItems: 30 });
    if (converted.items.length > 0) {
      const converterCandidate: DiscoveredFeedCandidate = {
        feedUrl: converted.converterFeedUrl,
        title: `${converted.channelTitle} (Web Link → RSS 2.0)`,
        format: "rss2",
        itemCount: converted.items.length,
        sampleTitle: converted.items[0]?.title,
        sourceMethod: "html_converter",
        isCategorySpecific: true,
        sourceWebsiteUrl: converted.websiteUrl,
        previewItems: converted.items,
        rssXml: converted.rssXml,
      };
      // Prefer category-matched native RSS first if one exists; otherwise put HTML converter first
      const hasCategoryMatchedNative = discovered.some((d) => d.isCategorySpecific);
      if (hasCategoryMatchedNative) {
        discovered.push(converterCandidate);
      } else {
        discovered.unshift(converterCandidate);
      }
    }
  } catch {
    // HTML conversion yielded no extractable stories; fall through to root paths if needed
  }

  // 4. Probe common root feed paths only if neither HTML links nor converter yielded anything
  if (discovered.length === 0) {
    const origin = pageUrlObj.origin;
    for (const path of COMMON_FEED_PATHS) {
      const candidateUrl = `${origin}${path}`;
      if (seenUrls.has(candidateUrl)) continue;
      seenUrls.add(candidateUrl);
      const valid = await validateCandidateFeed(
        candidateUrl,
        "common_path",
        initial.finalUrl,
        fetchOptions,
      );
      if (valid && !discovered.some((d) => d.feedUrl === valid.feedUrl)) {
        discovered.push(valid);
      }
    }
  }

  return discovered;
}
