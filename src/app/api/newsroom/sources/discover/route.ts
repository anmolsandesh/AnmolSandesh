import { ApiDomainError, apiOk, handleApiFailure } from "@/lib/api/response";
import { parseJsonBody, requireNewsroomActor } from "@/lib/newsroom/api-auth";
import { discoverFeedsFromWebsiteUrl } from "@/lib/newsroom/feed-discovery";

export async function POST(request: Request) {
  try {
    await requireNewsroomActor(request, "newsroom:sources", true);
    const body = await parseJsonBody(request);
    const websiteUrl =
      typeof body.websiteUrl === "string" ? body.websiteUrl.trim() : "";

    if (!websiteUrl) {
      throw new ApiDomainError(
        400,
        "VALIDATION_ERROR",
        "कृपया वैध वेबसाइट या फ़ीड URL दर्ज करें।",
      );
    }

    try {
      const candidates = await discoverFeedsFromWebsiteUrl(websiteUrl);
      return apiOk({ websiteUrl, candidates });
    } catch (err) {
      throw new ApiDomainError(
        422,
        "DISCOVERY_FAILED",
        err instanceof Error ? err.message : "फ़ीड खोज विफल रही।",
      );
    }
  } catch (error) {
    return handleApiFailure(error);
  }
}
