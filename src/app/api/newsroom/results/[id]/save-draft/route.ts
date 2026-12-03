import { ApiDomainError, apiOk, handleApiFailure } from "@/lib/api/response";
import { hasPermission } from "@/lib/admin/permissions";
import { parseJsonBody, requireNewsroomActor } from "@/lib/newsroom/api-auth";
import { resolveNewsroomRepository } from "@/lib/newsroom/repository";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireNewsroomActor(request, "newsroom:generate", true);
    if (!hasPermission(actor.role, "news:create")) {
      throw new ApiDomainError(
        403,
        "FORBIDDEN",
        "CMS ड्राफ्ट बनाने के लिए 'news:create' अनुमति आवश्यक है।",
      );
    }

    const { id } = await context.params;
    const body = await parseJsonBody(request);
    const submitForReview = body.submitForReview === true;
    if (submitForReview && !hasPermission(actor.role, "news:submit")) {
      throw new ApiDomainError(
        403,
        "FORBIDDEN",
        "समीक्षा हेतु प्रस्तुत करने की अनुमति नहीं है।",
      );
    }

    const repo = resolveNewsroomRepository();
    const saved = await repo.saveResultToCmsDraft(
      id,
      actor.userId,
      submitForReview,
    );
    return apiOk(saved, 201);
  } catch (error) {
    return handleApiFailure(error);
  }
}
