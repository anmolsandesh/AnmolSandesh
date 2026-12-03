import { ApiDomainError, apiOk, handleApiFailure } from "@/lib/api/response";
import { parseJsonBody, requireNewsroomActor } from "@/lib/newsroom/api-auth";
import { resolveNewsroomRepository } from "@/lib/newsroom/repository";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireNewsroomActor(request, "newsroom:generate", true);
    const { id } = await context.params;
    const body = await parseJsonBody(request);
    const decision = body.decision;

    if (decision !== "confirmed_duplicate" && decision !== "marked_distinct") {
      throw new ApiDomainError(
        400,
        "VALIDATION_ERROR",
        "अमान्य डुप्लीकेट निर्णय।",
      );
    }

    const repo = resolveNewsroomRepository();
    await repo.reviewDuplicate(id, decision, actor.userId);
    return apiOk({ updated: true, id, decision });
  } catch (error) {
    return handleApiFailure(error);
  }
}
