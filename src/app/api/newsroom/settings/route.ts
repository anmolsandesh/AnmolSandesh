import { ApiDomainError, apiOk, handleApiFailure } from "@/lib/api/response";
import { parseJsonBody, requireNewsroomActor } from "@/lib/newsroom/api-auth";
import { resolveNewsroomRepository } from "@/lib/newsroom/repository";
import type { AiProviderType } from "@/types/newsroom";

const VALID_PROVIDERS: AiProviderType[] = [
  "gemini",
  "openai",
  "anthropic",
  "custom_openai",
];

export async function GET(request: Request) {
  try {
    await requireNewsroomActor(request, "newsroom:ai_settings", false);
    const repo = resolveNewsroomRepository();
    const config = await repo.getAiProviderConfig();
    return apiOk({ config });
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requireNewsroomActor(request, "newsroom:ai_settings", true);
    const body = await parseJsonBody(request);
    const provider = body.provider as AiProviderType;
    const modelName = typeof body.modelName === "string" ? body.modelName.trim() : "";

    if (!VALID_PROVIDERS.includes(provider) || !modelName) {
      throw new ApiDomainError(
        400,
        "VALIDATION_ERROR",
        "वैध AI प्रदाता और मॉडल नाम आवश्यक है।",
      );
    }

    const repo = resolveNewsroomRepository();
    const config = await repo.updateAiProviderConfig(
      {
        provider,
        modelName,
        baseUrl: typeof body.baseUrl === "string" ? body.baseUrl : null,
        temperature:
          typeof body.temperature === "number" ? body.temperature : undefined,
        maxTokens: typeof body.maxTokens === "number" ? body.maxTokens : undefined,
        editorialInstructions:
          typeof body.editorialInstructions === "string"
            ? body.editorialInstructions
            : null,
      },
      actor.userId,
    );

    return apiOk({ config });
  } catch (error) {
    return handleApiFailure(error);
  }
}
