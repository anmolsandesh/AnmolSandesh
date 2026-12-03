import { apiError, apiOk, handleApiFailure } from "@/lib/api/response";
import { resolveNewsroomRepository } from "@/lib/newsroom/repository";
import { verifyCronRequest } from "@/lib/newsroom/scheduler";

export async function POST(request: Request) {
  try {
    const auth = verifyCronRequest(request);
    if (!auth.ok) {
      return apiError(
        auth.code === "CRON_NOT_CONFIGURED" ? 503 : 401,
        auth.code ?? "UNAUTHORIZED",
        auth.message ?? "अमान्य क्रॉन अनुरोध।",
      );
    }

    const repo = resolveNewsroomRepository();
    const summary = await repo.runDueScheduledWork();
    return apiOk({
      executedAt: new Date().toISOString(),
      ...summary,
    });
  } catch (error) {
    return handleApiFailure(error);
  }
}
