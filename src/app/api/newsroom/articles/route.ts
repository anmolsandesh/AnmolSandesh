import { apiOk, handleApiFailure } from "@/lib/api/response";
import { requireNewsroomActor } from "@/lib/newsroom/api-auth";
import { resolveNewsroomRepository } from "@/lib/newsroom/repository";
import type { ImportedArticleStatus } from "@/types/newsroom";

export async function GET(request: Request) {
  try {
    await requireNewsroomActor(request, "newsroom:view", false);
    const url = new URL(request.url);
    const statusParam = url.searchParams.get("status")?.trim() || undefined;
    const repo = resolveNewsroomRepository();
    const articles = await repo.listImportedArticles(
      statusParam as ImportedArticleStatus | undefined,
    );
    return apiOk({ articles });
  } catch (error) {
    return handleApiFailure(error);
  }
}
