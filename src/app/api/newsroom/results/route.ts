import { apiOk, handleApiFailure } from "@/lib/api/response";
import { requireNewsroomActor } from "@/lib/newsroom/api-auth";
import { resolveNewsroomRepository } from "@/lib/newsroom/repository";

export async function GET(request: Request) {
  try {
    await requireNewsroomActor(request, "newsroom:view", false);
    const repo = resolveNewsroomRepository();
    const results = await repo.listResults();
    return apiOk({ results });
  } catch (error) {
    return handleApiFailure(error);
  }
}
