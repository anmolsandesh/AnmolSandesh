import { ApiDomainError, apiOk, handleApiFailure } from "@/lib/api/response";
import { parseJsonBody, requireNewsroomActor } from "@/lib/newsroom/api-auth";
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

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const websiteUrl = typeof body.websiteUrl === "string" ? body.websiteUrl.trim() : "";
    const feedUrl = typeof body.feedUrl === "string" ? body.feedUrl.trim() : "";

    if (!name || !websiteUrl || !feedUrl) {
      throw new ApiDomainError(
        400,
        "VALIDATION_ERROR",
        "स्रोत नाम, वेबसाइट URL और RSS फ़ीड URL आवश्यक हैं।",
      );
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

    return apiOk({ source }, 201);
  } catch (error) {
    return handleApiFailure(error);
  }
}
