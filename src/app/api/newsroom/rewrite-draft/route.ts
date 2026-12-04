import { ApiDomainError, apiOk, handleApiFailure } from "@/lib/api/response";
import { hasPermission } from "@/lib/admin/permissions";
import { generateHindiNewsWithApiPool } from "@/lib/newsroom/ai-generator";
import { parseJsonBody, requireNewsroomActor } from "@/lib/newsroom/api-auth";
import { resolveApiPoolService } from "@/lib/newsroom/api-pool";
import { resolveNewsroomRepository } from "@/lib/newsroom/repository";

export async function POST(request: Request) {
  try {
    const actor = await requireNewsroomActor(request, "newsroom:generate", true);
    const canEdit =
      hasPermission(actor.role, "news:create") ||
      hasPermission(actor.role, "news:edit_any") ||
      hasPermission(actor.role, "news:edit_own");

    if (!canEdit) {
      throw new ApiDomainError(
        403,
        "FORBIDDEN",
        "लेख रीराइट करने की अनुमति नहीं है।",
      );
    }

    const body = await parseJsonBody(request);
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const content = typeof body.content === "string" ? body.content.trim() : "";
    const summary = typeof body.summary === "string" ? body.summary.trim() : "";
    const supportingNotes =
      typeof body.supportingNotes === "string" ? body.supportingNotes.trim() : "";
    const sourceUrl =
      typeof body.sourceUrl === "string" && body.sourceUrl.trim()
        ? body.sourceUrl.trim()
        : "https://anmolsandesh.org";
    const sourceName =
      typeof body.sourceName === "string" && body.sourceName.trim()
        ? body.sourceName.trim()
        : "अनमोल संदेश डेस्क";
    const categorySlug =
      typeof body.categorySlug === "string" && body.categorySlug.trim()
        ? body.categorySlug.trim()
        : "desh";
    const categoryName =
      typeof body.categoryName === "string" && body.categoryName.trim()
        ? body.categoryName.trim()
        : "देश";
    const editorialInstructions =
      typeof body.editorialInstructions === "string" && body.editorialInstructions.trim()
        ? body.editorialInstructions.trim()
        : undefined;

    const combinedText = [summary, content, supportingNotes].filter(Boolean).join("\n\n");
    if (!title && combinedText.length < 40) {
      throw new ApiDomainError(
        400,
        "VALIDATION_ERROR",
        "AI रीराइट के लिए शीर्षक या कम से कम 40 अक्षरों की समाचार सामग्री आवश्यक है।",
      );
    }

    const repo = resolveNewsroomRepository();
    const config = await repo.getAiProviderConfig();
    const pool = resolveApiPoolService();
    const poolKeys = await pool.selectRuntimeKeys(config.provider);

    if (poolKeys.length === 0) {
      throw new ApiDomainError(
        503,
        "AI_NOT_CONFIGURED",
        `प्रदाता '${config.provider}' के लिए API Pool Manager या सर्वर env में कोई सक्रिय कुंजी कॉन्फ़िगर नहीं है।`,
      );
    }

    try {
      const { output: rewritten, usedKeyLabel } = await generateHindiNewsWithApiPool({
        input: {
          originalTitle: title || combinedText.slice(0, 120),
          extractedContent: combinedText || title,
          sourceUrl,
          sourceName,
          publishedAt: null,
          author: null,
          targetCategorySlug: categorySlug,
          targetCategoryName: categoryName,
          editorialInstructions:
            editorialInstructions ?? config.editorialInstructions,
        },
        config: {
          provider: config.provider,
          modelName: config.modelName,
          baseUrl: config.baseUrl,
          temperature: config.temperature,
          maxTokens: config.maxTokens,
        },
        keys: poolKeys,
        onSuccess: (keyId) => pool.recordKeySuccess(keyId),
        onFailure: (keyId, status, msg) => pool.recordKeyFailure(keyId, status, msg),
      });

      return apiOk({ rewritten, usedKeyLabel });
    } catch (aiErr) {
      throw new ApiDomainError(
        422,
        "AI_GENERATION_FAILED",
        aiErr instanceof Error
          ? aiErr.message
          : "AI रीराइट पूर्ण नहीं हो सका।",
      );
    }
  } catch (error) {
    return handleApiFailure(error);
  }
}
