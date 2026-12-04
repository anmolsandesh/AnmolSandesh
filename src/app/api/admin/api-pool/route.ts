import { ApiDomainError, apiOk, handleApiFailure } from "@/lib/api/response";
import { parseJsonBody, requireNewsroomActor } from "@/lib/newsroom/api-auth";
import { testPoolKeyConnectivity } from "@/lib/newsroom/ai-generator";
import {
  resolveApiPoolService,
  SOCIAL_PLATFORM_DEFAULTS,
} from "@/lib/newsroom/api-pool";
import type { PoolStrategy, SocialApiPlatform } from "@/types/api-pool";
import type { AiProviderType } from "@/types/newsroom";

const VALID_PROVIDERS = new Set<AiProviderType>([
  "gemini",
  "openai",
  "anthropic",
  "custom_openai",
]);
const VALID_PLATFORMS = new Set<SocialApiPlatform>(
  SOCIAL_PLATFORM_DEFAULTS.map((p) => p.platform),
);

export async function GET(request: Request) {
  try {
    await requireNewsroomActor(request, "api_pool:manage", false);
    const pool = resolveApiPoolService();
    const snapshot = await pool.getSnapshot();
    return apiOk(snapshot);
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireNewsroomActor(request, "api_pool:manage", true);
    const body = await parseJsonBody(request);
    const action = typeof body.action === "string" ? body.action.trim() : "add_ai_key";
    const pool = resolveApiPoolService();

    if (action === "set_strategy") {
      const strategy: PoolStrategy =
        body.strategy === "round_robin" ? "round_robin" : "priority_failover";
      const snapshot = await pool.setStrategy(strategy, actor.userId);
      return apiOk(snapshot);
    }

    if (action === "upsert_social") {
      const platform =
        typeof body.platform === "string" ? (body.platform.trim() as SocialApiPlatform) : null;
      if (!platform || !VALID_PLATFORMS.has(platform)) {
        throw new ApiDomainError(400, "VALIDATION_ERROR", "अमान्य सोशल मीडिया प्लेटफ़ॉर्म।");
      }
      const snapshot = await pool.upsertSocialApi(
        {
          platform,
          isEnabled: Boolean(body.isEnabled),
          accountHandle: typeof body.accountHandle === "string" ? body.accountHandle : undefined,
          pageOrChannelId:
            typeof body.pageOrChannelId === "string" ? body.pageOrChannelId : undefined,
          appId: typeof body.appId === "string" ? body.appId : undefined,
          accessToken: typeof body.accessToken === "string" ? body.accessToken : undefined,
          apiSecret: typeof body.apiSecret === "string" ? body.apiSecret : undefined,
          notes: typeof body.notes === "string" ? body.notes : undefined,
        },
        actor.userId,
      );
      return apiOk(snapshot);
    }

    if (action === "test_key") {
      const keyId = typeof body.keyId === "string" ? body.keyId.trim() : "";
      const inlineKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
      let provider: AiProviderType =
        typeof body.provider === "string" && VALID_PROVIDERS.has(body.provider as AiProviderType)
          ? (body.provider as AiProviderType)
          : "gemini";
      let modelName =
        typeof body.modelOverride === "string" ? body.modelOverride.trim() : null;
      let baseUrl = typeof body.baseUrl === "string" ? body.baseUrl.trim() : null;
      let rawKey = inlineKey;

      if (keyId && !rawKey) {
        const resolved = await pool.getDecryptedKeyById(keyId);
        if (!resolved) {
          throw new ApiDomainError(404, "NOT_FOUND", "API पूल कुंजी नहीं मिली।");
        }
        provider = resolved.provider;
        modelName = resolved.modelOverride || modelName;
        baseUrl = resolved.baseUrl || baseUrl;
        rawKey = resolved.apiKey;
      }

      if (!rawKey) {
        throw new ApiDomainError(400, "VALIDATION_ERROR", "परीक्षण के लिए API कुंजी आवश्यक है।");
      }

      const testResult = await testPoolKeyConnectivity({
        provider,
        apiKey: rawKey,
        modelName,
        baseUrl,
      });

      if (keyId) {
        if (testResult.ok) {
          await pool.recordKeySuccess(keyId);
        } else {
          await pool.recordKeyFailure(keyId, testResult.statusCode, testResult.message);
        }
      }

      const snapshot = await pool.getSnapshot();
      return apiOk({ testResult, snapshot });
    }

    // Default: add_ai_key
    const provider =
      typeof body.provider === "string" && VALID_PROVIDERS.has(body.provider as AiProviderType)
        ? (body.provider as AiProviderType)
        : "gemini";
    const label = typeof body.label === "string" ? body.label : "";
    const apiKey = typeof body.apiKey === "string" ? body.apiKey : "";
    const priority =
      typeof body.priority === "number" && Number.isFinite(body.priority)
        ? body.priority
        : undefined;
    const dailyQuotaLimit =
      typeof body.dailyQuotaLimit === "number" && Number.isFinite(body.dailyQuotaLimit)
        ? body.dailyQuotaLimit
        : null;

    const snapshot = await pool.addAiKey(
      {
        label,
        provider,
        apiKey,
        modelOverride:
          typeof body.modelOverride === "string" ? body.modelOverride : null,
        baseUrl: typeof body.baseUrl === "string" ? body.baseUrl : null,
        priority,
        dailyQuotaLimit,
        isEnabled: body.isEnabled === undefined ? true : Boolean(body.isEnabled),
      },
      actor.userId,
    );
    return apiOk(snapshot, 201);
  } catch (error) {
    return handleApiFailure(error);
  }
}
