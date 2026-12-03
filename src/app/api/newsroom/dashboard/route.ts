import { apiOk, handleApiFailure } from "@/lib/api/response";
import { requireNewsroomActor } from "@/lib/newsroom/api-auth";
import { resolveNewsroomRepository } from "@/lib/newsroom/repository";

export async function GET(request: Request) {
  try {
    await requireNewsroomActor(request, "newsroom:view", false);
    const repo = resolveNewsroomRepository();
    const [metrics, fetchRuns] = await Promise.all([
      repo.getDashboardMetrics(),
      repo.listFetchRuns(),
    ]);
    return apiOk({ metrics, fetchRuns: fetchRuns.slice(0, 15) });
  } catch (error) {
    return handleApiFailure(error);
  }
}
