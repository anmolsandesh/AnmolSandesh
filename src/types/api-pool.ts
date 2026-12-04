import type { AiProviderType } from "./newsroom";

export type PoolStrategy = "priority_failover" | "round_robin";

export type SocialApiPlatform =
  | "facebook"
  | "x_twitter"
  | "instagram"
  | "linkedin"
  | "whatsapp"
  | "telegram";

export interface AiPoolKeyStored {
  id: string;
  label: string;
  provider: AiProviderType;
  encryptedKey: string;
  maskedKey: string;
  modelOverride?: string | null;
  baseUrl?: string | null;
  priority: number;
  isEnabled: boolean;
  dailyQuotaLimit?: number | null;
  requestsToday: number;
  requestsDateYmd: string;
  requestsTotal: number;
  errorCount: number;
  cooldownUntil?: string | null;
  lastUsedAt?: string | null;
  lastStatusCode?: number | null;
  lastErrorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AiPoolKeyPublicDTO {
  id: string;
  label: string;
  provider: AiProviderType;
  maskedKey: string;
  isEnvKey: boolean;
  modelOverride: string | null;
  baseUrl: string | null;
  priority: number;
  isEnabled: boolean;
  dailyQuotaLimit: number | null;
  requestsToday: number;
  requestsTotal: number;
  errorCount: number;
  cooldownUntil: string | null;
  lastUsedAt: string | null;
  lastStatusCode: number | null;
  lastErrorMessage: string | null;
  healthStatus: "active" | "cooldown" | "quota_full" | "disabled";
  updatedAt: string;
}

export interface SocialApiConfigStored {
  platform: SocialApiPlatform;
  displayName: string;
  isEnabled: boolean;
  accountHandle: string;
  pageOrChannelId: string;
  appId: string;
  encryptedAccessToken: string;
  maskedAccessToken: string;
  encryptedApiSecret: string;
  maskedApiSecret: string;
  notes: string;
  updatedAt: string;
}

export interface SocialApiConfigPublicDTO {
  platform: SocialApiPlatform;
  displayName: string;
  isEnabled: boolean;
  accountHandle: string;
  pageOrChannelId: string;
  appId: string;
  hasAccessToken: boolean;
  maskedAccessToken: string;
  hasApiSecret: boolean;
  maskedApiSecret: string;
  notes: string;
  updatedAt: string;
}

export interface ApiPoolPersistedDoc {
  strategy: PoolStrategy;
  roundRobinCursor: number;
  aiKeys: AiPoolKeyStored[];
  socialApis: Partial<Record<SocialApiPlatform, SocialApiConfigStored>>;
  updatedAt: string;
}

export interface ApiPoolSnapshotDTO {
  strategy: PoolStrategy;
  aiKeys: AiPoolKeyPublicDTO[];
  socialApis: SocialApiConfigPublicDTO[];
  summary: {
    totalAiKeys: number;
    availableGeminiKeys: number;
    cooldownKeys: number;
    enabledSocialCount: number;
  };
  updatedAt: string;
}

export interface ResolvedRuntimePoolKey {
  id: string;
  label: string;
  provider: AiProviderType;
  apiKey: string;
  modelOverride: string | null;
  baseUrl: string | null;
  isEnvKey: boolean;
}
