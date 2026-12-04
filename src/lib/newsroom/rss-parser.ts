import type { RssFeedFormat } from "@/types/newsroom";

export interface ParsedFeedItem {
  guid: string | null;
  title: string;
  link: string;
  description: string | null;
  contentHtml: string | null;
  author: string | null;
  imageUrl?: string | null;
  publishedAt: Date | null;
}

export interface ParsedFeed {
  format: RssFeedFormat;
  title: string;
  link: string | null;
  description: string | null;
  items: ParsedFeedItem[];
}

export function decodeXmlEntities(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .trim();
}

export function stripHtmlTags(html: string): string {
  return decodeXmlEntities(html)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractFirstTag(block: string, tagNames: string[]): string | null {
  for (const tag of tagNames) {
    const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(
      `<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`,
      "i",
    );
    const m = block.match(re);
    if (m && m[1] !== undefined) {
      return decodeXmlEntities(m[1]);
    }
  }
  return null;
}

function extractAtomLink(block: string): string | null {
  const linkTags = block.match(/<link\b[^>]*>/gi) ?? [];
  let fallbackHref: string | null = null;
  for (const tag of linkTags) {
    const relMatch = tag.match(/\brel=["']([^"']+)["']/i);
    const hrefMatch = tag.match(/\bhref=["']([^"']+)["']/i);
    if (!hrefMatch) continue;
    const href = decodeXmlEntities(hrefMatch[1]);
    const rel = relMatch?.[1]?.toLowerCase() ?? "alternate";
    if (rel === "alternate") {
      return href;
    }
    if (!fallbackHref) {
      fallbackHref = href;
    }
  }
  return fallbackHref;
}

function extractItemImageUrl(block: string, baseUrl?: string): string | null {
  const mediaMatch =
    block.match(/<enclosure\b[^>]*\burl=["']([^"']+)["']/i) ??
    block.match(/<media:(?:content|thumbnail)\b[^>]*\burl=["']([^"']+)["']/i);
  const rawUrl = mediaMatch?.[1] ? decodeXmlEntities(mediaMatch[1]) : null;
  if (!rawUrl) return null;
  try {
    const resolved = baseUrl ? new URL(rawUrl, baseUrl) : new URL(rawUrl);
    return resolved.protocol === "http:" || resolved.protocol === "https:"
      ? resolved.toString()
      : null;
  } catch {
    return null;
  }
}

function parseSafeDate(raw: string | null): Date | null {
  if (!raw) return null;
  const ts = Date.parse(raw);
  if (Number.isNaN(ts)) return null;
  return new Date(ts);
}

export function parseRssOrAtomFeed(xml: string, baseUrl?: string): ParsedFeed {
  const trimmed = xml.trim();
  if (!trimmed || !trimmed.startsWith("<")) {
    throw new Error("अमान्य XML फ़ीड सामग्री।");
  }

  const isAtom = /<feed(?:\s[^>]*)?>/i.test(trimmed);
  const isRss = /<rss(?:\s[^>]*)?>/i.test(trimmed) || /<channel(?:\s[^>]*)?>/i.test(trimmed);

  if (!isAtom && !isRss) {
    throw new Error("समर्थित RSS 2.0 या Atom फ़ीड प्रारूप नहीं मिला।");
  }

  if (isAtom) {
    const feedTitle = stripHtmlTags(extractFirstTag(trimmed, ["title"]) ?? "Atom Feed");
    const feedLink = extractAtomLink(trimmed);
    const feedDesc = extractFirstTag(trimmed, ["subtitle"]);
    const entries = trimmed.match(/<entry(?:\s[^>]*)?>[\s\S]*?<\/entry>/gi) ?? [];

    const items: ParsedFeedItem[] = [];
    for (const entry of entries) {
      const title = stripHtmlTags(extractFirstTag(entry, ["title"]) ?? "");
      const rawLink = extractAtomLink(entry);
      if (!title || !rawLink) continue;

      let resolvedLink = rawLink;
      if (baseUrl) {
        try {
          resolvedLink = new URL(rawLink, baseUrl).toString();
        } catch {
          continue;
        }
      }

      const contentHtml = extractFirstTag(entry, ["content", "summary"]);
      const summaryText = contentHtml ? stripHtmlTags(contentHtml) : null;
      const authorBlock = extractFirstTag(entry, ["author"]);
      const authorName = authorBlock
        ? stripHtmlTags(extractFirstTag(authorBlock, ["name"]) ?? authorBlock)
        : null;

      items.push({
        guid: extractFirstTag(entry, ["id"]) ?? resolvedLink,
        title,
        link: resolvedLink,
        description: summaryText,
        contentHtml,
        author: authorName || null,
        imageUrl: extractItemImageUrl(entry, baseUrl),
        publishedAt: parseSafeDate(extractFirstTag(entry, ["published", "updated"])),
      });
    }

    return {
      format: "atom",
      title: feedTitle,
      link: feedLink,
      description: feedDesc ? stripHtmlTags(feedDesc) : null,
      items,
    };
  }

  // RSS 2.0
  const channelMatch = trimmed.match(/<channel(?:\s[^>]*)?>([\s\S]*?)<\/channel>/i);
  const channelBody = channelMatch ? channelMatch[1] : trimmed;
  const headerPart = channelBody.split(/<item(?:\s[^>]*)?>/i)[0] ?? channelBody;

  const feedTitle = stripHtmlTags(extractFirstTag(headerPart, ["title"]) ?? "RSS Feed");
  const feedLink = extractFirstTag(headerPart, ["link"]);
  const feedDesc = extractFirstTag(headerPart, ["description"]);

  const itemBlocks = channelBody.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) ?? [];
  const items: ParsedFeedItem[] = [];

  for (const item of itemBlocks) {
    const title = stripHtmlTags(extractFirstTag(item, ["title"]) ?? "");
    const rawLink = extractFirstTag(item, ["link", "guid"]);
    if (!title || !rawLink) continue;

    let resolvedLink = rawLink;
    if (baseUrl) {
      try {
        resolvedLink = new URL(rawLink, baseUrl).toString();
      } catch {
        continue;
      }
    }

    const contentHtml = extractFirstTag(item, ["content:encoded", "description"]);
    const descText = contentHtml ? stripHtmlTags(contentHtml) : null;

    items.push({
      guid: extractFirstTag(item, ["guid"]) ?? resolvedLink,
      title,
      link: resolvedLink,
      description: descText,
      contentHtml,
      author: (() => {
        const a = extractFirstTag(item, ["dc:creator", "author"]);
        return a ? stripHtmlTags(a) : null;
      })(),
      imageUrl: extractItemImageUrl(item, baseUrl),
      publishedAt: parseSafeDate(extractFirstTag(item, ["pubDate", "dc:date"])),
    });
  }

  return {
    format: "rss2",
    title: feedTitle,
    link: feedLink,
    description: feedDesc ? stripHtmlTags(feedDesc) : null,
    items,
  };
}
