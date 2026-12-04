import crypto from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { getDb, type AppDatabase } from "@/db/client";
import { getDatabaseRuntimeConfig } from "@/db/config";
import { siteSettings } from "@/db/schema/admin";
import { stableUuid } from "@/db/utils";
import { AuthConfigurationError } from "@/lib/auth/repository";
import { ApiDomainError } from "@/lib/api/response";
import type {
  AiPoolKeyPublicDTO,
  ApiPoolPersistedDoc,
  ApiPoolSnapshotDTO,
  PoolStrategy,
  ResolvedRuntimePoolKey,
  SocialApiConfigPublicDTO,
  SocialApiConfigStored,
  SocialApiPlatform,
} from "@/types/api-pool";
import type { AiProviderType } from "@/types/newsroom";

const POOL_SETTING_KEY = "api_pool_manager_v1";

export const SOCIAL_PLATFORM_DEFAULTS: Array<{
  platform: SocialApiPlatform;
  displayName: string;
  placeholderHandle: string;
  placeholderIdLabel: string;
}> = [
  {
    platform: "facebook",
    displayName: "Facebook Graph API",
    placeholderHandle: "@anmolsandesh",
    placeholderIdLabel: "Facebook Page ID",
  },
  {
    platform: "x_twitter",
    displayName: "X (Twitter) API v2",
    placeholderHandle: "@anmolsandesh",
    placeholderIdLabel: "Account / App User ID",
  },
  {
    platform: "instagram",
    displayName: "Instagram Graph API",
    placeholderHandle: "@anmolsandesh",
    placeholderIdLabel: "IG Business Account ID",
  },
  {
    platform: "linkedin",
    displayName: "LinkedIn Page / Share API",
    placeholderHandle: "Anmol Sandesh",
    placeholderIdLabel: "Organization URN / ID",
  },
  {
    platform: "whatsapp",
    displayName: "WhatsApp Business Cloud API",
    placeholderHandle: "+91-...",
    placeholderIdLabel: "Phone Number / Channel ID",
  },
  {
    platform: "telegram",
    displayName: "Telegram Bot & Channel API",
    placeholderHandle: "@anmolsandesh",
    placeholderIdLabel: "Channel Chat ID (@channel)",
  },
];

function getIstDateYmd(now = new Date()): string {
  const ist = new Date(now.getTime() + 330 * 60_000);
  return ist.toISOString().slice(0, 10);
}

function getPoolEncryptionKeyBytes(): Buffer {
  const rawSecret =
    process.env.API_POOL_ENCRYPTION_KEY ||
    process.env.AUTH_SESSION_SECRET ||
    process.env.NEWSROOM_CRON_SECRET ||
    process.env.GOOGLE_CLIENT_SECRET ||
    (process.env.NODE_ENV === "test" || process.env.npm_lifecycle_event?.startsWith("test")
      ? "anmol-sandesh-local-test-pool-secret"
      : "");

  if (!rawSecret) {
    throw new AuthConfigurationError(
      "API पूल एन्क्रिप्शन के लिए सर्वर सीक्रेट (AUTH_SESSION_SECRET) कॉन्फ़िगर नहीं है।",
    );
  }
  return crypto.createHash("sha256").update(`anmol-pool:${rawSecret}`).digest();
}

export function encryptPoolSecret(plaintext: string): string {
  const trimmed = plaintext.trim();
  if (!trimmed) return "";
  const key = getPoolEncryptionKeyBytes();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(trimmed, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptPoolSecret(encoded: string): string {
  if (!encoded || !encoded.startsWith("v1:")) return "";
  try {
    const [, ivHex, tagHex, dataHex] = encoded.split(":");
    if (!ivHex || !tagHex || !dataHex) return "";
    const key = getPoolEncryptionKeyBytes();
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(ivHex, "hex"),
    );
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(dataHex, "hex")),
      decipher.final(),
    ]);
    return plain.toString("utf8");
  } catch {
    return "";
  }
}

export function maskPoolSecret(secret: string): string {
  const s = secret.trim();
  if (!s) return "";
  if (s.length <= 8) return "••••••••";
  return `${s.slice(0, 4)}••••${s.slice(-4)}`;
}

// Runtime health cache for `.env` keys (resets cleanly on worker restart)
const envKeyRuntimeHealth = new Map<
  string,
  {
    requestsToday: number;
    requestsDateYmd: string;
    requestsTotal: number;
    errorCount: number;
    cooldownUntil: string | null;
    lastUsedAt: string | null;
    lastStatusCode: number | null;
    lastErrorMessage: string | null;
  }
>();

function readEnvAiKeys(): Array<{
  id: string;
  label: string;
  provider: AiProviderType;
  apiKey: string;
}> {
  const list: Array<{
    id: string;
    label: string;
    provider: AiProviderType;
    apiKey: string;
  }> = [];

  const geminiSingle = process.env.GEMINI_API_KEY?.trim();
  if (geminiSingle) {
    list.push({
      id: "env-gemini-primary",
      label: "सर्वर Env कुंजी (GEMINI_API_KEY)",
      provider: "gemini",
      apiKey: geminiSingle,
    });
  }

  const geminiMulti = (process.env.GEMINI_API_KEYS ?? "")
    .split(/[,\n]+/)
    .map((k) => k.trim())
    .filter(Boolean);
  geminiMulti.forEach((k, idx) => {
    if (k !== geminiSingle) {
      list.push({
        id: `env-gemini-extra-${idx + 1}`,
        label: `सर्वर Env कुंजी #${idx + 2} (GEMINI_API_KEYS)`,
        provider: "gemini",
        apiKey: k,
      });
    }
  });

  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey) {
    list.push({
      id: "env-openai-primary",
      label: "सर्वर Env कुंजी (OPENAI_API_KEY)",
      provider: "openai",
      apiKey: openaiKey,
    });
  }

  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (anthropicKey) {
    list.push({
      id: "env-anthropic-primary",
      label: "सर्वर Env कुंजी (ANTHROPIC_API_KEY)",
      provider: "anthropic",
      apiKey: anthropicKey,
    });
  }

  return list;
}

function computeHealthStatus(params: {
  isEnabled: boolean;
  cooldownUntil?: string | null;
  dailyQuotaLimit?: number | null;
  requestsToday: number;
  nowMs?: number;
}): AiPoolKeyPublicDTO["healthStatus"] {
  const nowMs = params.nowMs ?? Date.now();
  if (!params.isEnabled) return "disabled";
  if (params.cooldownUntil && new Date(params.cooldownUntil).getTime() > nowMs) {
    return "cooldown";
  }
  if (
    params.dailyQuotaLimit != null &&
    params.dailyQuotaLimit > 0 &&
    params.requestsToday >= params.dailyQuotaLimit
  ) {
    return "quota_full";
  }
  return "active";
}

function emptyPersistedDoc(): ApiPoolPersistedDoc {
  return {
    strategy: "priority_failover",
    roundRobinCursor: 0,
    aiKeys: [],
    socialApis: {},
    updatedAt: new Date().toISOString(),
  };
}

function normalizeDoc(raw: unknown): ApiPoolPersistedDoc {
  if (!raw || typeof raw !== "object") return emptyPersistedDoc();
  const obj = raw as Partial<ApiPoolPersistedDoc>;
  return {
    strategy: obj.strategy === "round_robin" ? "round_robin" : "priority_failover",
    roundRobinCursor:
      typeof obj.roundRobinCursor === "number" && obj.roundRobinCursor >= 0
        ? obj.roundRobinCursor
        : 0,
    aiKeys: Array.isArray(obj.aiKeys) ? obj.aiKeys : [],
    socialApis:
      obj.socialApis && typeof obj.socialApis === "object" ? obj.socialApis : {},
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : new Date().toISOString(),
  };
}

export interface AddAiPoolKeyInput {
  label: string;
  provider: AiProviderType;
  apiKey: string;
  modelOverride?: string | null;
  baseUrl?: string | null;
  priority?: number;
  dailyQuotaLimit?: number | null;
  isEnabled?: boolean;
}

export interface UpdateAiPoolKeyInput {
  label?: string;
  modelOverride?: string | null;
  baseUrl?: string | null;
  priority?: number;
  dailyQuotaLimit?: number | null;
  isEnabled?: boolean;
  resetHealth?: boolean;
  apiKey?: string;
}

export interface UpsertSocialApiInput {
  platform: SocialApiPlatform;
  isEnabled: boolean;
  accountHandle?: string;
  pageOrChannelId?: string;
  appId?: string;
  accessToken?: string;
  apiSecret?: string;
  notes?: string;
}

export interface ApiPoolStoreAdapter {
  readDoc(): Promise<ApiPoolPersistedDoc>;
  writeDoc(doc: ApiPoolPersistedDoc, actorUserId: string | null): Promise<void>;
}

export class ApiPoolService {
  constructor(private readonly store: ApiPoolStoreAdapter) {}

  async getSnapshot(): Promise<ApiPoolSnapshotDTO> {
    const doc = await this.store.readDoc();
    const today = getIstDateYmd();
    const nowMs = Date.now();

    const storedDtos: AiPoolKeyPublicDTO[] = doc.aiKeys
      .map((entry) => {
        const reqToday = entry.requestsDateYmd === today ? entry.requestsToday : 0;
        return {
          id: entry.id,
          label: entry.label,
          provider: entry.provider,
          maskedKey: entry.maskedKey,
          isEnvKey: false,
          modelOverride: entry.modelOverride ?? null,
          baseUrl: entry.baseUrl ?? null,
          priority: entry.priority,
          isEnabled: entry.isEnabled,
          dailyQuotaLimit: entry.dailyQuotaLimit ?? null,
          requestsToday: reqToday,
          requestsTotal: entry.requestsTotal,
          errorCount: entry.errorCount,
          cooldownUntil: entry.cooldownUntil ?? null,
          lastUsedAt: entry.lastUsedAt ?? null,
          lastStatusCode: entry.lastStatusCode ?? null,
          lastErrorMessage: entry.lastErrorMessage ?? null,
          healthStatus: computeHealthStatus({
            isEnabled: entry.isEnabled,
            cooldownUntil: entry.cooldownUntil,
            dailyQuotaLimit: entry.dailyQuotaLimit,
            requestsToday: reqToday,
            nowMs,
          }),
          updatedAt: entry.updatedAt,
        };
      })
      .sort((a, b) => a.priority - b.priority);

    const envDtos: AiPoolKeyPublicDTO[] = readEnvAiKeys().map((envEntry, idx) => {
      const mem = envKeyRuntimeHealth.get(envEntry.id);
      const reqToday = mem && mem.requestsDateYmd === today ? mem.requestsToday : 0;
      const cooldown = mem?.cooldownUntil ?? null;
      return {
        id: envEntry.id,
        label: envEntry.label,
        provider: envEntry.provider,
        maskedKey: maskPoolSecret(envEntry.apiKey),
        isEnvKey: true,
        modelOverride: null,
        baseUrl: null,
        priority: 900 + idx,
        isEnabled: true,
        dailyQuotaLimit: null,
        requestsToday: reqToday,
        requestsTotal: mem?.requestsTotal ?? 0,
        errorCount: mem?.errorCount ?? 0,
        cooldownUntil: cooldown,
        lastUsedAt: mem?.lastUsedAt ?? null,
        lastStatusCode: mem?.lastStatusCode ?? null,
        lastErrorMessage: mem?.lastErrorMessage ?? null,
        healthStatus: computeHealthStatus({
          isEnabled: true,
          cooldownUntil: cooldown,
          dailyQuotaLimit: null,
          requestsToday: reqToday,
          nowMs,
        }),
        updatedAt: doc.updatedAt,
      };
    });

    const aiKeys = [...storedDtos, ...envDtos];
    const socialApis: SocialApiConfigPublicDTO[] = SOCIAL_PLATFORM_DEFAULTS.map((meta) => {
      const saved = doc.socialApis[meta.platform] as SocialApiConfigStored | undefined;
      return {
        platform: meta.platform,
        displayName: meta.displayName,
        isEnabled: saved?.isEnabled ?? false,
        accountHandle: saved?.accountHandle ?? "",
        pageOrChannelId: saved?.pageOrChannelId ?? "",
        appId: saved?.appId ?? "",
        hasAccessToken: Boolean(saved?.encryptedAccessToken),
        maskedAccessToken: saved?.maskedAccessToken ?? "",
        hasApiSecret: Boolean(saved?.encryptedApiSecret),
        maskedApiSecret: saved?.maskedApiSecret ?? "",
        notes: saved?.notes ?? "",
        updatedAt: saved?.updatedAt ?? doc.updatedAt,
      };
    });

    const availableGeminiKeys = aiKeys.filter(
      (k) => k.provider === "gemini" && k.healthStatus === "active",
    ).length;
    const cooldownKeys = aiKeys.filter((k) => k.healthStatus === "cooldown").length;
    const enabledSocialCount = socialApis.filter((s) => s.isEnabled).length;

    return {
      strategy: doc.strategy,
      aiKeys,
      socialApis,
      summary: {
        totalAiKeys: aiKeys.length,
        availableGeminiKeys,
        cooldownKeys,
        enabledSocialCount,
      },
      updatedAt: doc.updatedAt,
    };
  }

  async hasAnyAvailableKey(provider: AiProviderType): Promise<boolean> {
    const keys = await this.selectRuntimeKeys(provider);
    return keys.length > 0;
  }

  async selectRuntimeKeys(provider: AiProviderType): Promise<ResolvedRuntimePoolKey[]> {
    const doc = await this.store.readDoc();
    const today = getIstDateYmd();
    const nowMs = Date.now();

    const activeStored = doc.aiKeys
      .filter((entry) => entry.provider === provider && entry.isEnabled)
      .filter((entry) => {
        if (entry.cooldownUntil && new Date(entry.cooldownUntil).getTime() > nowMs) {
          return false;
        }
        const reqToday = entry.requestsDateYmd === today ? entry.requestsToday : 0;
        if (
          entry.dailyQuotaLimit != null &&
          entry.dailyQuotaLimit > 0 &&
          reqToday >= entry.dailyQuotaLimit
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.priority - b.priority);

    const decrypted: ResolvedRuntimePoolKey[] = [];
    for (const entry of activeStored) {
      const apiKey = decryptPoolSecret(entry.encryptedKey);
      if (!apiKey) continue;
      decrypted.push({
        id: entry.id,
        label: entry.label,
        provider: entry.provider,
        apiKey,
        modelOverride: entry.modelOverride ?? null,
        baseUrl: entry.baseUrl ?? null,
        isEnvKey: false,
      });
    }

    if (doc.strategy === "round_robin" && decrypted.length > 1) {
      const startIdx = doc.roundRobinCursor % decrypted.length;
      const rotated = [...decrypted.slice(startIdx), ...decrypted.slice(0, startIdx)];
      decrypted.splice(0, decrypted.length, ...rotated);
    }

    // Add environment keys as fallback (skipping keys in active cooldown)
    const seenKeys = new Set(decrypted.map((k) => k.apiKey));
    for (const envEntry of readEnvAiKeys()) {
      if (envEntry.provider !== provider) continue;
      if (seenKeys.has(envEntry.apiKey)) continue;
      const mem = envKeyRuntimeHealth.get(envEntry.id);
      if (mem?.cooldownUntil && new Date(mem.cooldownUntil).getTime() > nowMs) {
        continue;
      }
      decrypted.push({
        id: envEntry.id,
        label: envEntry.label,
        provider: envEntry.provider,
        apiKey: envEntry.apiKey,
        modelOverride: null,
        baseUrl: null,
        isEnvKey: true,
      });
    }

    // If all keys happened to be in cooldown, still return env/enabled keys as last-resort fallback
    // so an accidental brief cooldown never permanently bricks manual retries.
    if (decrypted.length === 0) {
      for (const entry of doc.aiKeys.filter((e) => e.provider === provider && e.isEnabled)) {
        const apiKey = decryptPoolSecret(entry.encryptedKey);
        if (apiKey) {
          decrypted.push({
            id: entry.id,
            label: entry.label,
            provider: entry.provider,
            apiKey,
            modelOverride: entry.modelOverride ?? null,
            baseUrl: entry.baseUrl ?? null,
            isEnvKey: false,
          });
        }
      }
      for (const envEntry of readEnvAiKeys()) {
        if (envEntry.provider === provider && !seenKeys.has(envEntry.apiKey)) {
          decrypted.push({
            id: envEntry.id,
            label: envEntry.label,
            provider: envEntry.provider,
            apiKey: envEntry.apiKey,
            modelOverride: null,
            baseUrl: null,
            isEnvKey: true,
          });
        }
      }
    }

    return decrypted;
  }

  async recordKeySuccess(keyId: string): Promise<void> {
    const now = new Date();
    const today = getIstDateYmd(now);

    if (keyId.startsWith("env-")) {
      const prev = envKeyRuntimeHealth.get(keyId);
      envKeyRuntimeHealth.set(keyId, {
        requestsToday: prev && prev.requestsDateYmd === today ? prev.requestsToday + 1 : 1,
        requestsDateYmd: today,
        requestsTotal: (prev?.requestsTotal ?? 0) + 1,
        errorCount: prev?.errorCount ?? 0,
        cooldownUntil: null,
        lastUsedAt: now.toISOString(),
        lastStatusCode: 200,
        lastErrorMessage: null,
      });
      return;
    }

    const doc = await this.store.readDoc();
    let changed = false;
    doc.aiKeys = doc.aiKeys.map((entry) => {
      if (entry.id !== keyId) return entry;
      changed = true;
      const reqToday = entry.requestsDateYmd === today ? entry.requestsToday + 1 : 1;
      return {
        ...entry,
        requestsToday: reqToday,
        requestsDateYmd: today,
        requestsTotal: entry.requestsTotal + 1,
        cooldownUntil: null,
        lastUsedAt: now.toISOString(),
        lastStatusCode: 200,
        lastErrorMessage: null,
        updatedAt: now.toISOString(),
      };
    });
    if (changed) {
      doc.roundRobinCursor = (doc.roundRobinCursor + 1) % 10_000;
      doc.updatedAt = now.toISOString();
      await this.store.writeDoc(doc, null);
    }
  }

  async recordKeyFailure(
    keyId: string,
    statusCode: number,
    message: string,
  ): Promise<void> {
    const now = new Date();
    const today = getIstDateYmd(now);
    const cooldownMinutes =
      statusCode === 429
        ? 30
        : statusCode === 401 || statusCode === 403
          ? 720
          : 3;
    const cooldownUntil = new Date(now.getTime() + cooldownMinutes * 60_000).toISOString();
    const shortMsg = message.slice(0, 220);

    if (keyId.startsWith("env-")) {
      const prev = envKeyRuntimeHealth.get(keyId);
      envKeyRuntimeHealth.set(keyId, {
        requestsToday: prev && prev.requestsDateYmd === today ? prev.requestsToday : 0,
        requestsDateYmd: today,
        requestsTotal: prev?.requestsTotal ?? 0,
        errorCount: (prev?.errorCount ?? 0) + 1,
        cooldownUntil,
        lastUsedAt: now.toISOString(),
        lastStatusCode: statusCode,
        lastErrorMessage: shortMsg,
      });
      return;
    }

    const doc = await this.store.readDoc();
    let changed = false;
    doc.aiKeys = doc.aiKeys.map((entry) => {
      if (entry.id !== keyId) return entry;
      changed = true;
      return {
        ...entry,
        errorCount: entry.errorCount + 1,
        cooldownUntil,
        lastUsedAt: now.toISOString(),
        lastStatusCode: statusCode,
        lastErrorMessage: shortMsg,
        updatedAt: now.toISOString(),
      };
    });
    if (changed) {
      doc.updatedAt = now.toISOString();
      await this.store.writeDoc(doc, null);
    }
  }

  async addAiKey(input: AddAiPoolKeyInput, actorUserId: string): Promise<ApiPoolSnapshotDTO> {
    const trimmedKey = input.apiKey.trim();
    if (trimmedKey.length < 10) {
      throw new ApiDomainError(400, "VALIDATION_ERROR", "कृपया मान्य API कुंजी दर्ज करें।");
    }
    const label = input.label.trim();
    if (label.length < 2) {
      throw new ApiDomainError(400, "VALIDATION_ERROR", "API कुंजी का नाम/लेबल कम से कम 2 अक्षरों का हो।");
    }

    const doc = await this.store.readDoc();
    const nowIso = new Date().toISOString();
    const encryptedKey = encryptPoolSecret(trimmedKey);

    doc.aiKeys.push({
      id: crypto.randomUUID(),
      label: label.slice(0, 80),
      provider: input.provider,
      encryptedKey,
      maskedKey: maskPoolSecret(trimmedKey),
      modelOverride: input.modelOverride?.trim() || null,
      baseUrl: input.baseUrl?.trim() || null,
      priority: Math.max(1, Math.min(999, Math.round(input.priority ?? doc.aiKeys.length + 1))),
      isEnabled: input.isEnabled ?? true,
      dailyQuotaLimit:
        input.dailyQuotaLimit != null && input.dailyQuotaLimit > 0
          ? Math.round(input.dailyQuotaLimit)
          : null,
      requestsToday: 0,
      requestsDateYmd: getIstDateYmd(),
      requestsTotal: 0,
      errorCount: 0,
      cooldownUntil: null,
      lastUsedAt: null,
      lastStatusCode: null,
      lastErrorMessage: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    doc.updatedAt = nowIso;
    await this.store.writeDoc(doc, actorUserId);
    return this.getSnapshot();
  }

  async updateAiKey(
    keyId: string,
    patch: UpdateAiPoolKeyInput,
    actorUserId: string,
  ): Promise<ApiPoolSnapshotDTO> {
    if (keyId.startsWith("env-") && patch.resetHealth) {
      envKeyRuntimeHealth.delete(keyId);
      return this.getSnapshot();
    }

    const doc = await this.store.readDoc();
    const idx = doc.aiKeys.findIndex((k) => k.id === keyId);
    if (idx < 0) {
      throw new ApiDomainError(404, "NOT_FOUND", "API पूल कुंजी नहीं मिली।");
    }

    const current = doc.aiKeys[idx];
    const nowIso = new Date().toISOString();
    const nextEncrypted =
      patch.apiKey && patch.apiKey.trim().length >= 10
        ? encryptPoolSecret(patch.apiKey.trim())
        : current.encryptedKey;
    const nextMasked =
      patch.apiKey && patch.apiKey.trim().length >= 10
        ? maskPoolSecret(patch.apiKey.trim())
        : current.maskedKey;

    doc.aiKeys[idx] = {
      ...current,
      label: patch.label?.trim() ? patch.label.trim().slice(0, 80) : current.label,
      encryptedKey: nextEncrypted,
      maskedKey: nextMasked,
      modelOverride:
        patch.modelOverride !== undefined
          ? patch.modelOverride?.trim() || null
          : current.modelOverride,
      baseUrl: patch.baseUrl !== undefined ? patch.baseUrl?.trim() || null : current.baseUrl,
      priority:
        typeof patch.priority === "number"
          ? Math.max(1, Math.min(999, Math.round(patch.priority)))
          : current.priority,
      isEnabled: typeof patch.isEnabled === "boolean" ? patch.isEnabled : current.isEnabled,
      dailyQuotaLimit:
        patch.dailyQuotaLimit !== undefined
          ? patch.dailyQuotaLimit != null && patch.dailyQuotaLimit > 0
            ? Math.round(patch.dailyQuotaLimit)
            : null
          : current.dailyQuotaLimit,
      cooldownUntil: patch.resetHealth ? null : current.cooldownUntil,
      lastErrorMessage: patch.resetHealth ? null : current.lastErrorMessage,
      lastStatusCode: patch.resetHealth ? null : current.lastStatusCode,
      updatedAt: nowIso,
    };
    doc.updatedAt = nowIso;
    await this.store.writeDoc(doc, actorUserId);
    return this.getSnapshot();
  }

  async deleteAiKey(keyId: string, actorUserId: string): Promise<ApiPoolSnapshotDTO> {
    if (keyId.startsWith("env-")) {
      throw new ApiDomainError(
        400,
        "ENV_KEY_READONLY",
        "पर्यावरण (.env) कुंजी यहाँ से हटाई नहीं जा सकती; कूलडाउन रीसेट कर सकते हैं।",
      );
    }
    const doc = await this.store.readDoc();
    const next = doc.aiKeys.filter((k) => k.id !== keyId);
    if (next.length === doc.aiKeys.length) {
      throw new ApiDomainError(404, "NOT_FOUND", "API पूल कुंजी नहीं मिली।");
    }
    doc.aiKeys = next;
    doc.updatedAt = new Date().toISOString();
    await this.store.writeDoc(doc, actorUserId);
    return this.getSnapshot();
  }

  async setStrategy(strategy: PoolStrategy, actorUserId: string): Promise<ApiPoolSnapshotDTO> {
    const doc = await this.store.readDoc();
    doc.strategy = strategy;
    doc.updatedAt = new Date().toISOString();
    await this.store.writeDoc(doc, actorUserId);
    return this.getSnapshot();
  }

  async upsertSocialApi(
    input: UpsertSocialApiInput,
    actorUserId: string,
  ): Promise<ApiPoolSnapshotDTO> {
    const meta = SOCIAL_PLATFORM_DEFAULTS.find((m) => m.platform === input.platform);
    if (!meta) {
      throw new ApiDomainError(400, "VALIDATION_ERROR", "अमान्य सोशल मीडिया प्लेटफ़ॉर्म।");
    }

    const doc = await this.store.readDoc();
    const existing = doc.socialApis[input.platform];
    const nowIso = new Date().toISOString();

    const nextAccessToken = input.accessToken?.trim();
    const nextApiSecret = input.apiSecret?.trim();

    doc.socialApis[input.platform] = {
      platform: input.platform,
      displayName: meta.displayName,
      isEnabled: input.isEnabled,
      accountHandle: (input.accountHandle ?? existing?.accountHandle ?? "").trim().slice(0, 120),
      pageOrChannelId: (input.pageOrChannelId ?? existing?.pageOrChannelId ?? "")
        .trim()
        .slice(0, 160),
      appId: (input.appId ?? existing?.appId ?? "").trim().slice(0, 160),
      encryptedAccessToken: nextAccessToken
        ? encryptPoolSecret(nextAccessToken)
        : existing?.encryptedAccessToken ?? "",
      maskedAccessToken: nextAccessToken
        ? maskPoolSecret(nextAccessToken)
        : existing?.maskedAccessToken ?? "",
      encryptedApiSecret: nextApiSecret
        ? encryptPoolSecret(nextApiSecret)
        : existing?.encryptedApiSecret ?? "",
      maskedApiSecret: nextApiSecret
        ? maskPoolSecret(nextApiSecret)
        : existing?.maskedApiSecret ?? "",
      notes: (input.notes ?? existing?.notes ?? "").trim().slice(0, 400),
      updatedAt: nowIso,
    };
    doc.updatedAt = nowIso;
    await this.store.writeDoc(doc, actorUserId);
    return this.getSnapshot();
  }

  async getDecryptedKeyById(keyId: string): Promise<ResolvedRuntimePoolKey | null> {
    if (keyId.startsWith("env-")) {
      const env = readEnvAiKeys().find((e) => e.id === keyId);
      if (!env) return null;
      return {
        id: env.id,
        label: env.label,
        provider: env.provider,
        apiKey: env.apiKey,
        modelOverride: null,
        baseUrl: null,
        isEnvKey: true,
      };
    }

    const doc = await this.store.readDoc();
    const entry = doc.aiKeys.find((k) => k.id === keyId);
    if (!entry) return null;
    const apiKey = decryptPoolSecret(entry.encryptedKey);
    if (!apiKey) return null;
    return {
      id: entry.id,
      label: entry.label,
      provider: entry.provider,
      apiKey,
      modelOverride: entry.modelOverride ?? null,
      baseUrl: entry.baseUrl ?? null,
      isEnvKey: false,
    };
  }
}

function createDrizzleApiPoolStore(db: AppDatabase): ApiPoolStoreAdapter {
  return {
    async readDoc(): Promise<ApiPoolPersistedDoc> {
      const [row] = await db
        .select({ extraConfigJson: siteSettings.extraConfigJson })
        .from(siteSettings)
        .where(eq(siteSettings.settingKey, POOL_SETTING_KEY))
        .limit(1);
      return normalizeDoc(row?.extraConfigJson);
    },

    async writeDoc(doc: ApiPoolPersistedDoc, actorUserId: string | null): Promise<void> {
      await db
        .insert(siteSettings)
        .values({
          id: stableUuid(`site-settings:${POOL_SETTING_KEY}`),
          settingKey: POOL_SETTING_KEY,
          siteName: "Anmol Sandesh API Pool",
          tagline: "Encrypted AI & Social API Pool Manager",
          contactEmail: "internal@anmolsandesh.org",
          editorialDeskPhone: "0000000000",
          defaultSeoTitle: "API Pool Config",
          defaultSeoDescription: "Server-managed encrypted API pool state",
          extraConfigJson: doc as unknown as Record<string, unknown>,
          updatedBy: actorUserId,
        })
        .onDuplicateKeyUpdate({
          set: {
            extraConfigJson: sql`VALUES(extra_config_json)`,
            updatedBy: actorUserId,
          },
        });
    },
  };
}

export function createInMemoryApiPoolService(
  initialDoc?: ApiPoolPersistedDoc,
): ApiPoolService {
  let memDoc = initialDoc ? normalizeDoc(initialDoc) : emptyPersistedDoc();
  return new ApiPoolService({
    async readDoc() {
      return memDoc;
    },
    async writeDoc(next) {
      memDoc = next;
    },
  });
}

let testOverridePoolService: ApiPoolService | null = null;

export function setTestApiPoolService(service: ApiPoolService | null): void {
  testOverridePoolService = service;
}

export function resolveApiPoolService(): ApiPoolService {
  if (testOverridePoolService) {
    return testOverridePoolService;
  }
  const dbCfg = getDatabaseRuntimeConfig();
  const db = getDb();
  if (!dbCfg.configured || !db) {
    throw new AuthConfigurationError(
      "MySQL डेटाबेस कॉन्फ़िगरेशन उपलब्ध नहीं है; API पूल संचालित नहीं हो सकता।",
    );
  }
  return new ApiPoolService(createDrizzleApiPoolStore(db));
}
