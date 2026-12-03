import { apiOk, handleApiFailure } from "@/lib/api/response";
import { requireNewsroomActor } from "@/lib/newsroom/api-auth";
import { resolveNewsroomRepository } from "@/lib/newsroom/repository";

export async function POST(request: Request) {
  try {
    const actor = await requireNewsroomActor(request, "newsroom:fetch", true);
    const repo = resolveNewsroomRepository();
    const summary = await repo.fetchAllActiveSources(actor.userId, "manual", false);
    return apiOk(summary);
  } catch (error) {
    return handleApiFailure(error);
  }
}
