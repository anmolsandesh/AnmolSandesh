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
    const modeRaw = body.mode;
    const mode = modeRaw === "manual_draft" ? "manual_draft" : "ai_rewrite";
    const targetCategoryId =
      typeof body.targetCategoryId === "string" && body.targetCategoryId.trim()
        ? body.targetCategoryId.trim()
        : null;
    const editorialInstructions =
      typeof body.editorialInstructions === "string" && body.editorialInstructions.trim()
        ? body.editorialInstructions.trim().slice(0, 800)
        : undefined;

    const repo = resolveNewsroomRepository();
    const prepared = await repo.prepareImportedArticleCmsDraft({
      importedArticleId: id,
      targetCategoryId,
      actorUserId: actor.userId,
      mode,
      editorialInstructions,
    });

    return apiOk(prepared, prepared.reusedExisting ? 200 : 201);
  } catch (error) {
    return handleApiFailure(error);
  }
}
