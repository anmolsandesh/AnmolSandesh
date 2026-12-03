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
    const action = body.action;

    if (action !== "exclude" && action !== "restore" && action !== "extract") {
      throw new ApiDomainError(
        400,
        "VALIDATION_ERROR",
        "अमान्य क्रिया। 'exclude', 'restore' या 'extract' अपेक्षित है।",
      );
    }

    const repo = resolveNewsroomRepository();
    const article = await repo.updateImportedArticleAction(
      id,
      action,
      actor.userId,
    );
    return apiOk({ article });
  } catch (error) {
    return handleApiFailure(error);
  }
}
