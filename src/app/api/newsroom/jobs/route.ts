import { ApiDomainError, apiOk, handleApiFailure } from "@/lib/api/response";
import { parseJsonBody, requireNewsroomActor } from "@/lib/newsroom/api-auth";
import { resolveNewsroomRepository } from "@/lib/newsroom/repository";
import type { AiJobStatus } from "@/types/newsroom";

export async function GET(request: Request) {
  try {
    await requireNewsroomActor(request, "newsroom:view", false);
    const url = new URL(request.url);
    const statusParam = url.searchParams.get("status")?.trim() || undefined;
    const repo = resolveNewsroomRepository();
    const jobs = await repo.listJobs(statusParam as AiJobStatus | undefined);
    return apiOk({ jobs });
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireNewsroomActor(request, "newsroom:generate", true);
    const body = await parseJsonBody(request);

    const importedArticleId =
      typeof body.importedArticleId === "string" ? body.importedArticleId.trim() : "";
    const targetCategoryId =
      typeof body.targetCategoryId === "string" ? body.targetCategoryId.trim() : "";

    if (!importedArticleId || !targetCategoryId) {
      throw new ApiDomainError(
        400,
        "VALIDATION_ERROR",
        "आयातित लेख ID और लक्ष्य श्रेणी ID आवश्यक हैं।",
      );
    }

    const repo = resolveNewsroomRepository();
    const job = await repo.createAiJob(
      {
        importedArticleId,
        targetCategoryId,
        editorialInstructions:
          typeof body.editorialInstructions === "string"
            ? body.editorialInstructions
            : null,
        executeImmediately: body.executeImmediately !== false,
      },
      actor.userId,
    );

    return apiOk({ job }, 201);
  } catch (error) {
    return handleApiFailure(error);
  }
}
