import { ApiDomainError, apiOk, handleApiFailure } from "@/lib/api/response";
import { hasPermission } from "@/lib/admin/permissions";
import { parseJsonBody, requireNewsroomActor } from "@/lib/newsroom/api-auth";
import { discoverFeedsFromWebsiteUrl } from "@/lib/newsroom/feed-discovery";
import { resolveNewsroomRepository } from "@/lib/newsroom/repository";

export async function GET(request: Request) {
  try {
    await requireNewsroomActor(request, "newsroom:view", false);
    const repo = resolveNewsroomRepository();
    const sources = await repo.listSources();
    return apiOk({ sources });
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireNewsroomActor(request, "newsroom:sources", true);
    const body = await parseJsonBody(request);

    let name = typeof body.name === "string" ? body.name.trim() : "";
    const websiteUrl = typeof body.websiteUrl === "string" ? body.websiteUrl.trim() : "";
    let feedUrl = typeof body.feedUrl === "string" ? body.feedUrl.trim() : "";
    const autoFetch = body.autoFetch === true;

    if (!websiteUrl) {
      throw new ApiDomainError(
        400,
        "VALIDATION_ERROR",
        "वेबसाइट या श्रेणी वेब लिंक (URL) आवश्यक है।",
      );
    }

    if (!feedUrl || feedUrl.toLowerCase() === "auto") {
      try {
        const candidates = await discoverFeedsFromWebsiteUrl(websiteUrl);
        const categoryNative = candidates.find(
          (c) => c.sourceMethod !== "html_converter" && c.isCategorySpecific,
        );
        const htmlConverted = candidates.find((c) => c.sourceMethod === "html_converter");
        const chosen = htmlConverted ?? categoryNative ?? candidates[0];
        if (!chosen) {
          throw new Error(
            "इस वेब लिंक से न तो कोई RSS फ़ीड मिली और न ही श्रेणी समाचार निकाले जा सके।",
          );
        }
        feedUrl = chosen.feedUrl;
        if (!name) {
          name = chosen.title.replace(/\s*\(Web Link → RSS 2\.0\)$/i, "").slice(0, 140);
        }
      } catch (err) {
        throw new ApiDomainError(
          422,
          "CONVERSION_FAILED",
          err instanceof Error ? err.message : "वेब लिंक से RSS फ़ीड रूपांतरण विफल रहा।",
        );
      }
    }

    if (!name) {
      try {
        name = new URL(websiteUrl).hostname.replace(/^www\./, "");
      } catch {
        name = "समाचार स्रोत";
      }
    }

    const repo = resolveNewsroomRepository();
    const source = await repo.createSource(
      {
        name,
        websiteUrl,
        feedUrl,
        description: typeof body.description === "string" ? body.description : null,
        language: typeof body.language === "string" ? body.language : "hi",
        geographicCoverage:
          typeof body.geographicCoverage === "string" ? body.geographicCoverage : null,
        categorySlugs: Array.isArray(body.categorySlugs)
          ? body.categorySlugs.filter((s): s is string => typeof s === "string")
          : ["desh"],
        priority: typeof body.priority === "number" ? body.priority : 5,
        fetchIntervalMinutes:
          typeof body.fetchIntervalMinutes === "number" ? body.fetchIntervalMinutes : 60,
        isActive: typeof body.isActive === "boolean" ? body.isActive : true,
      },
      actor.userId,
    );

    let initialRun = null;
    let fetchError: string | null = null;
    if (autoFetch && hasPermission(actor.role, "newsroom:fetch")) {
      try {
        initialRun = await repo.fetchSourceNow(source.id, actor.userId, "manual");
      } catch (err) {
        fetchError = err instanceof Error ? err.message : "प्रारंभिक फेच विफल रहा।";
      }
    }

    return apiOk({ source, initialRun, fetchError }, 201);
  } catch (error) {
    return handleApiFailure(error);
  }
}
