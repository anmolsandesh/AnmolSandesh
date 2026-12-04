import { NextResponse } from "next/server";
import { ApiDomainError, apiOk, handleApiFailure } from "@/lib/api/response";
import { parseJsonBody, requireNewsroomActor } from "@/lib/newsroom/api-auth";
import { discoverFeedsFromWebsiteUrl } from "@/lib/newsroom/feed-discovery";
import { convertWebLinkToRss } from "@/lib/newsroom/web-to-rss";

export async function GET(request: Request) {
  try {
    await requireNewsroomActor(request, "newsroom:view", false);
    const { searchParams } = new URL(request.url);
    const websiteUrl = searchParams.get("url")?.trim() ?? "";
    const titleOverride = searchParams.get("title")?.trim() || undefined;

    if (!websiteUrl) {
      throw new ApiDomainError(
        400,
        "VALIDATION_ERROR",
        "कृपया वैध 'url' क्वेरी पैरामीटर प्रदान करें।",
      );
    }

    const result = await convertWebLinkToRss(websiteUrl, { titleOverride, maxItems: 30 });
    return new NextResponse(result.rssXml, {
      status: 200,
      headers: {
        "Content-Type": "application/rss+xml; charset=utf-8",
        "Cache-Control": "no-store, private",
      },
    });
  } catch (error) {
    if (error instanceof ApiDomainError) {
      return handleApiFailure(error);
    }
    return handleApiFailure(
      new ApiDomainError(
        422,
        "CONVERSION_FAILED",
        error instanceof Error ? error.message : "वेब लिंक से RSS रूपांतरण विफल रहा।",
      ),
    );
  }
}

export async function POST(request: Request) {
  try {
    await requireNewsroomActor(request, "newsroom:sources", true);
    const body = await parseJsonBody(request);
    const websiteUrl =
      typeof body.websiteUrl === "string" ? body.websiteUrl.trim() : "";
    const titleOverride =
      typeof body.sourceName === "string" && body.sourceName.trim()
        ? body.sourceName.trim()
        : undefined;

    if (!websiteUrl) {
      throw new ApiDomainError(
        400,
        "VALIDATION_ERROR",
        "कृपया चैनल या कैटेगरी का वैध वेब लिंक (URL) दर्ज करें।",
      );
    }

    try {
      const [converted, candidates] = await Promise.all([
        convertWebLinkToRss(websiteUrl, { titleOverride, maxItems: 30 }).catch(() => null),
        discoverFeedsFromWebsiteUrl(websiteUrl),
      ]);

      const converterCandidate =
        candidates.find((c) => c.sourceMethod === "html_converter") ??
        candidates[0] ??
        null;

      if (!converted && candidates.length === 0) {
        throw new Error(
          "इस वेब लिंक पर न तो कोई RSS फ़ीड मिली और न ही श्रेणी समाचार सूची निकाली जा सकी।",
        );
      }

      return apiOk({
        websiteUrl: converted?.websiteUrl ?? converterCandidate?.sourceWebsiteUrl ?? websiteUrl,
        channelTitle:
          converted?.channelTitle ?? converterCandidate?.title ?? "वेब श्रेणी फ़ीड",
        converterFeedUrl:
          converted?.converterFeedUrl ?? converterCandidate?.feedUrl ?? websiteUrl,
        rssXml: converted?.rssXml ?? converterCandidate?.rssXml ?? null,
        items: converted?.items ?? converterCandidate?.previewItems ?? [],
        candidates,
      });
    } catch (err) {
      throw new ApiDomainError(
        422,
        "CONVERSION_FAILED",
        err instanceof Error ? err.message : "वेब लिंक को RSS में बदला नहीं जा सका।",
      );
    }
  } catch (error) {
    return handleApiFailure(error);
  }
}
