import { ApiDomainError, apiOk, handleApiFailure } from "@/lib/api/response";
import { requireNewsroomActor } from "@/lib/newsroom/api-auth";
import { resolveNewsroomRepository } from "@/lib/newsroom/repository";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; action: string }> },
) {
  try {
    await requireNewsroomActor(request, "newsroom:generate", true);
    const { id, action } = await context.params;
    const repo = resolveNewsroomRepository();

    if (action === "retry") {
      const job = await repo.retryJob(id);
      return apiOk({ job });
    }
    if (action === "cancel") {
      const job = await repo.cancelJob(id);
      return apiOk({ job });
    }

    throw new ApiDomainError(400, "INVALID_ACTION", "अमान्य जॉब क्रिया।");
  } catch (error) {
    return handleApiFailure(error);
  }
}
