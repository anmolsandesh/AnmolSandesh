import { ApiDomainError, apiOk, handleApiFailure } from "@/lib/api/response";
import { parseJsonBody, requireNewsroomActor } from "@/lib/newsroom/api-auth";
import { resolveApiPoolService } from "@/lib/newsroom/api-pool";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireNewsroomActor(request, "api_pool:manage", true);
    const { id } = await context.params;
    if (!id.trim()) {
      throw new ApiDomainError(400, "VALIDATION_ERROR", "अमान्य कुंजी आईडी।");
    }

    const body = await parseJsonBody(request);
    const pool = resolveApiPoolService();
    const snapshot = await pool.updateAiKey(
      id.trim(),
      {
        label: typeof body.label === "string" ? body.label : undefined,
        modelOverride:
          body.modelOverride === null
            ? null
            : typeof body.modelOverride === "string"
              ? body.modelOverride
              : undefined,
        baseUrl:
          body.baseUrl === null
            ? null
            : typeof body.baseUrl === "string"
              ? body.baseUrl
              : undefined,
        priority:
          typeof body.priority === "number" && Number.isFinite(body.priority)
            ? body.priority
            : undefined,
        dailyQuotaLimit:
          body.dailyQuotaLimit === null
            ? null
            : typeof body.dailyQuotaLimit === "number" && Number.isFinite(body.dailyQuotaLimit)
              ? body.dailyQuotaLimit
              : undefined,
        isEnabled: typeof body.isEnabled === "boolean" ? body.isEnabled : undefined,
        resetHealth: typeof body.resetHealth === "boolean" ? body.resetHealth : undefined,
        apiKey: typeof body.apiKey === "string" ? body.apiKey : undefined,
      },
      actor.userId,
    );
    return apiOk(snapshot);
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireNewsroomActor(request, "api_pool:manage", true);
    const { id } = await context.params;
    const pool = resolveApiPoolService();
    const snapshot = await pool.deleteAiKey(id.trim(), actor.userId);
    return apiOk(snapshot);
  } catch (error) {
    return handleApiFailure(error);
  }
}
