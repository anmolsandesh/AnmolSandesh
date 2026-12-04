import { decodeXmlEntities } from "./rss-parser";
import { safeFetchText, type SafeFetchOptions } from "./ssrf";
import { sha256Hex } from "./url-normalizer";

export interface ExtractedArticleContent {
  status: "extracted" | "failed" | "skipped";
  text: string | null;
  contentHash: string | null;
  imageUrl?: string | null;
  error: string | null;
}

export function extractMetaImageFromHtml(html: string, baseUrl: string): string | null {
  const metaMatch =
    html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i) ??
    html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image["']/i);
  const raw = metaMatch?.[1] ? decodeXmlEntities(metaMatch[1]).trim() : "";
  if (!raw) return null;
  try {
    const resolved = new URL(raw, baseUrl);
    return resolved.protocol === "http:" || resolved.protocol === "https:"
      ? resolved.toString().slice(0, 500)
      : null;
  } catch {
    return null;
  }
}

export function extractCleanTextFromHtml(html: string): string {
  const withoutNoise = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, " ")
    .replace(/<(nav|header|footer|aside|form)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");

  // Prefer <article> or <main> container if present
  const articleMatch =
    withoutNoise.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i) ??
    withoutNoise.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const scope = articleMatch ? articleMatch[1] : withoutNoise;

  const paragraphs: string[] = [];
  const pMatches = scope.match(/<(p|h2|h3|li)\b[^>]*>([\s\S]*?)<\/\1>/gi) ?? [];

  for (const block of pMatches) {
    const clean = decodeXmlEntities(block.replace(/<[^>]+>/g, " "))
      .replace(/\s+/g, " ")
      .trim();
    if (clean.length >= 25) {
      paragraphs.push(clean);
    }
  }

  if (paragraphs.length > 0) {
    return paragraphs.join("\n\n").slice(0, 20_000);
  }

  const fallback = decodeXmlEntities(scope.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

  return fallback.slice(0, 20_000);
}

export async function extractArticleContentFromUrl(
  articleUrl: string,
  fallbackHtmlOrText?: string | null,
  fetchOptions: SafeFetchOptions = {},
): Promise<ExtractedArticleContent> {
  try {
    const res = await safeFetchText(articleUrl, {
      ...fetchOptions,
      timeoutMs: fetchOptions.timeoutMs ?? 8_000,
    });

    if (res.status >= 200 && res.status < 400 && res.text.trim()) {
      const extracted = extractCleanTextFromHtml(res.text);
      const imageUrl = extractMetaImageFromHtml(res.text, res.finalUrl);
      if (extracted.length >= 80) {
        return {
          status: "extracted",
          text: extracted,
          contentHash: sha256Hex(extracted),
          imageUrl,
          error: null,
        };
      }
    }

    if (fallbackHtmlOrText && fallbackHtmlOrText.trim().length >= 40) {
      const fallbackText = extractCleanTextFromHtml(fallbackHtmlOrText);
      if (fallbackText.length >= 40) {
        return {
          status: "extracted",
          text: fallbackText,
          contentHash: sha256Hex(fallbackText),
          error: `HTTP ${res.status} के बाद RSS विवरण से पाठ निकाला गया।`,
        };
      }
    }

    return {
      status: "failed",
      text: null,
      contentHash: null,
      error: `लेख सामग्री निकाली नहीं जा सकी (HTTP ${res.status})।`,
    };
  } catch (error) {
    if (fallbackHtmlOrText && fallbackHtmlOrText.trim().length >= 40) {
      const fallbackText = extractCleanTextFromHtml(fallbackHtmlOrText);
      if (fallbackText.length >= 40) {
        return {
          status: "extracted",
          text: fallbackText,
          contentHash: sha256Hex(fallbackText),
          error: `मूल URL विफल रहा; RSS पाठ उपयोग किया गया: ${error instanceof Error ? error.message : "त्रुटि"}`,
        };
      }
    }

    return {
      status: "failed",
      text: null,
      contentHash: null,
      error: error instanceof Error ? error.message : "लेख निष्कर्षण विफल रहा।",
    };
  }
}
