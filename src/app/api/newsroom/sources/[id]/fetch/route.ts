import { apiOk, handleApiFailure } from "@/lib/api/response";
import { requireNewsroomActor } from "@/lib/newsroom/api-auth";
import { resolveNewsroomRepository } from "@/lib/newsroom/repository";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireNewsroomActor(request, "newsroom:fetch", true);
    const { id } = await context.params;
    const repo = resolveNewsroomRepository();
    const run = await repo.fetchSourceNow(id, actor.userId, "manual");
    return apiOk({ run });
  } catch (error) {
    return handleApiFailure(error);
  }
}
