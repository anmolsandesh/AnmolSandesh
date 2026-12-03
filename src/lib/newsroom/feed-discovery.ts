import type { DiscoveredFeedCandidate } from "@/types/newsroom";
import { parseRssOrAtomFeed } from "./rss-parser";
import { safeFetchText, type SafeFetchOptions } from "./ssrf";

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

async function validateCandidateFeed(
  candidateUrl: string,
  method: DiscoveredFeedCandidate["sourceMethod"],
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
    };
  } catch {
    return null;
  }
}

export async function discoverFeedsFromWebsiteUrl(
  websiteUrl: string,
  fetchOptions: SafeFetchOptions = {},
): Promise<DiscoveredFeedCandidate[]> {
  const initial = await safeFetchText(websiteUrl, {
    ...fetchOptions,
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
      },
    ];
  } catch {
    // Not a direct XML feed; continue with HTML inspection
  }

  const seenUrls = new Set<string>();
  const discovered: DiscoveredFeedCandidate[] = [];

  const htmlLinks = extractAlternateFeedLinks(initial.text, initial.finalUrl);
  for (const candidateUrl of htmlLinks.slice(0, 6)) {
    if (seenUrls.has(candidateUrl)) continue;
    seenUrls.add(candidateUrl);
    const valid = await validateCandidateFeed(candidateUrl, "html_link", fetchOptions);
    if (valid && !discovered.some((d) => d.feedUrl === valid.feedUrl)) {
      discovered.push(valid);
    }
  }

  // Probe common paths if HTML didn't yield any feeds
  if (discovered.length === 0) {
    const origin = new URL(initial.finalUrl).origin;
    for (const path of COMMON_FEED_PATHS) {
      const candidateUrl = `${origin}${path}`;
      if (seenUrls.has(candidateUrl)) continue;
      seenUrls.add(candidateUrl);
      const valid = await validateCandidateFeed(candidateUrl, "common_path", fetchOptions);
      if (valid && !discovered.some((d) => d.feedUrl === valid.feedUrl)) {
        discovered.push(valid);
      }
    }
  }

  return discovered;
}
