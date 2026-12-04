"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/admin/admin-context";
import { hasPermission } from "@/lib/admin/permissions";
import type {
  ApiPoolSnapshotDTO,
  PoolStrategy,
  SocialApiConfigPublicDTO,
  SocialApiPlatform,
} from "@/types/api-pool";
import type { AiProviderType } from "@/types/newsroom";

async function safeReadJson(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(
      `सर्वर से अमान्य प्रतिक्रिया प्राप्त हुई (HTTP ${res.status})। कृपया पुनः प्रयास करें।`,
    );
  }
}

async function apiPoolRequest<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const json = await safeReadJson(res);
  if (!res.ok || !json.ok) {
    const err = json.error as { message?: string } | undefined;
    throw new Error(err?.message ?? `अनुरोध विफल (HTTP ${res.status})।`);
  }
  return json.data as T;
}

const HEALTH_BADGE_MAP: Record<
  "active" | "cooldown" | "quota_full" | "disabled",
  { label: string; cls: string }
> = {
  active: { label: "सक्रिय (उपलब्ध)", cls: "bg-emerald-100 text-emerald-800 border-emerald-200" },
  cooldown: { label: "कूलडाउन (प्रतीक्षारत)", cls: "bg-amber-100 text-amber-900 border-amber-200" },
  quota_full: { label: "दैनिक सीमा पूर्ण", cls: "bg-orange-100 text-orange-900 border-orange-200" },
  disabled: { label: "निष्क्रिय", cls: "bg-slate-100 text-slate-700 border-slate-200" },
};

const SOCIAL_PLACEHOLDERS: Record<
  SocialApiPlatform,
  { handle: string; pageLabel: string; appLabel: string }
> = {
  facebook: { handle: "@anmolsandesh", pageLabel: "Facebook Page ID", appLabel: "Meta App ID" },
  x_twitter: { handle: "@anmolsandesh", pageLabel: "X User ID", appLabel: "API Consumer Key" },
  instagram: { handle: "@anmolsandesh", pageLabel: "IG Business Account ID", appLabel: "Meta App ID" },
  linkedin: { handle: "Anmol Sandesh", pageLabel: "Organization URN", appLabel: "Client ID" },
  whatsapp: { handle: "+91-XXXXXXXXXX", pageLabel: "Phone Number / Channel ID", appLabel: "Business WABA ID" },
  telegram: { handle: "@anmolsandesh", pageLabel: "Channel Chat ID (@name)", appLabel: "Bot Username / ID" },
};

export default function AdminApiManagerPage() {
  const { activeRole } = useAdmin();
  const canManage = hasPermission(activeRole, "api_pool:manage");

  const [tab, setTab] = useState<"ai_pool" | "social_apis">("ai_pool");
  const [snapshot, setSnapshot] = useState<ApiPoolSnapshotDTO | null>(null);
  const [loading, setLoading] = useState(canManage);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Add AI Key Form
  const [newLabel, setNewLabel] = useState("");
  const [newProvider, setNewProvider] = useState<AiProviderType>("gemini");
  const [newApiKey, setNewApiKey] = useState("");
  const [newModelOverride, setNewModelOverride] = useState("gemini-2.5-flash");
  const [newBaseUrl, setNewBaseUrl] = useState("");
  const [newPriority, setNewPriority] = useState(1);
  const [newDailyQuota, setNewDailyQuota] = useState("");

  // Social APIs draft map keyed by platform
  const [socialDrafts, setSocialDrafts] = useState<
    Record<
      string,
      {
        isEnabled: boolean;
        accountHandle: string;
        pageOrChannelId: string;
        appId: string;
        accessToken: string;
        apiSecret: string;
        notes: string;
      }
    >
  >({});

  const hydrateSnapshot = useCallback((data: ApiPoolSnapshotDTO) => {
    setSnapshot(data);
    const nextSocial: typeof socialDrafts = {};
    for (const s of data.socialApis) {
      nextSocial[s.platform] = {
        isEnabled: s.isEnabled,
        accountHandle: s.accountHandle,
        pageOrChannelId: s.pageOrChannelId,
        appId: s.appId,
        accessToken: "",
        apiSecret: "",
        notes: s.notes,
      };
    }
    setSocialDrafts(nextSocial);
  }, []);

  const loadSnapshot = useCallback(async () => {
    try {
      const data = await apiPoolRequest<ApiPoolSnapshotDTO>("/api/admin/api-pool");
      hydrateSnapshot(data);
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "API पूल लोड नहीं हो सका।",
      });
    } finally {
      setLoading(false);
    }
  }, [hydrateSnapshot]);

  useEffect(() => {
    if (!canManage) return;
    let active = true;
    const timer = setTimeout(() => {
      if (active) void loadSnapshot();
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [canManage, loadSnapshot]);

  async function handleAddAiKey(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setBusyId("add-key");
    try {
      const parsedQuota = Number(newDailyQuota);
      const data = await apiPoolRequest<ApiPoolSnapshotDTO>("/api/admin/api-pool", "POST", {
        action: "add_ai_key",
        label: newLabel.trim(),
        provider: newProvider,
        apiKey: newApiKey.trim(),
        modelOverride: newModelOverride.trim() || null,
        baseUrl: newBaseUrl.trim() || null,
        priority: newPriority,
        dailyQuotaLimit:
          Number.isFinite(parsedQuota) && parsedQuota > 0 ? parsedQuota : null,
      });
      hydrateSnapshot(data);
      setNewLabel("");
      setNewApiKey("");
      setNewDailyQuota("");
      setNotice({
        type: "success",
        text: "नई API कुंजी एन्क्रिप्ट करके API पूल में जोड़ दी गई है। आप नीचे 'कुंजी जाँचें' से तुरंत टेस्ट कर सकते हैं।",
      });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "कुंजी सहेजने में त्रुटि हुई।",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleStrategyChange(nextStrategy: PoolStrategy) {
    setNotice(null);
    setBusyId("strategy");
    try {
      const data = await apiPoolRequest<ApiPoolSnapshotDTO>("/api/admin/api-pool", "POST", {
        action: "set_strategy",
        strategy: nextStrategy,
      });
      hydrateSnapshot(data);
      setNotice({
        type: "success",
        text:
          nextStrategy === "round_robin"
            ? "रोटेशन नीति: राउंड-रॉबिन लोड बैलेंसिंग सक्रिय।"
            : "रोटेशन नीति: प्राथमिकता आधारित ऑटो-फ़ेलओवर सक्रिय।",
      });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "रणनीति अपडेट विफल।",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleKeyAction(
    keyId: string,
    payload: Record<string, unknown>,
    method: "PATCH" | "DELETE" = "PATCH",
    successMsg?: string,
  ) {
    setNotice(null);
    setBusyId(keyId);
    try {
      const data = await apiPoolRequest<ApiPoolSnapshotDTO>(
        `/api/admin/api-pool/${encodeURIComponent(keyId)}`,
        method,
        method === "PATCH" ? payload : undefined,
      );
      hydrateSnapshot(data);
      if (successMsg) setNotice({ type: "success", text: successMsg });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "कार्रवाई विफल रही।",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleTestKey(keyId: string) {
    setNotice(null);
    setBusyId(`test-${keyId}`);
    try {
      const res = await apiPoolRequest<{
        testResult: { ok: boolean; statusCode: number; modelTested: string; message: string };
        snapshot: ApiPoolSnapshotDTO;
      }>("/api/admin/api-pool", "POST", {
        action: "test_key",
        keyId,
      });
      hydrateSnapshot(res.snapshot);
      setNotice({
        type: res.testResult.ok ? "success" : "error",
        text: res.testResult.message,
      });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "कुंजी परीक्षण विफल रहा।",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveSocial(platform: SocialApiPlatform) {
    const draft = socialDrafts[platform];
    if (!draft) return;
    setNotice(null);
    setBusyId(`social-${platform}`);
    try {
      const data = await apiPoolRequest<ApiPoolSnapshotDTO>("/api/admin/api-pool", "POST", {
        action: "upsert_social",
        platform,
        isEnabled: draft.isEnabled,
        accountHandle: draft.accountHandle,
        pageOrChannelId: draft.pageOrChannelId,
        appId: draft.appId,
        accessToken: draft.accessToken || undefined,
        apiSecret: draft.apiSecret || undefined,
        notes: draft.notes,
      });
      hydrateSnapshot(data);
      setNotice({
        type: "success",
        text: `${platform.toUpperCase()} API कॉन्फ़िगरेशन एन्क्रिप्ट करके सहेजा गया।`,
      });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "सोशल API सहेजने में त्रुटि।",
      });
    } finally {
      setBusyId(null);
    }
  }

  if (!canManage) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-red-300 bg-red-50 p-6 text-sm text-red-900"
      >
        <strong>पहुँच अस्वीकृत:</strong> API Manager व पूल नियंत्रण केवल{" "}
        <strong>Master Admin (Super Admin)</strong> के लिए उपलब्ध है।
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border bg-surface p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-foreground">
            API Manager व मल्टी-कुंजी पूल (Master Admin)
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-muted">
            एकाधिक निःशुल्क Google Gemini API कुंजियाँ जोड़ें — जब किसी कुंजी की सीमा (429/503) पूरी हो तो पूल स्वचालित रूप से अगली उपलब्ध कुंजी पर स्विच करके समाचार अनुवाद, रीराइट व RSS कार्य जारी रखेगा।
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/ai-newsroom"
            className="rounded-lg bg-[#0c306a] px-4 py-2 text-xs font-bold text-white hover:opacity-95"
          >
            AI न्यूज़रूम खोलें →
          </Link>
          <Link
            href="/admin/dashboard"
            className="rounded-lg border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:border-accent"
          >
            ← डैशबोर्ड
          </Link>
        </div>
      </div>

      {notice && (
        <div
          role={notice.type === "error" ? "alert" : "status"}
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-semibold ${
            notice.type === "error"
              ? "border-red-300 bg-red-50 text-red-900"
              : "border-emerald-300 bg-emerald-50 text-emerald-900"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-xs text-muted">कुल AI कुंजियाँ</p>
          <p className="mt-1 font-serif text-2xl font-bold text-[#0c306a]">
            {loading ? "…" : snapshot?.summary.totalAiKeys ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-xs text-muted">उपलब्ध Gemini कुंजियाँ</p>
          <p className="mt-1 font-serif text-2xl font-bold text-emerald-700">
            {loading ? "…" : snapshot?.summary.availableGeminiKeys ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-xs text-muted">कूलडाउन में कुंजियाँ</p>
          <p className="mt-1 font-serif text-2xl font-bold text-amber-700">
            {loading ? "…" : snapshot?.summary.cooldownKeys ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-xs text-muted">सक्रिय सोशल मीडिया API</p>
          <p className="mt-1 font-serif text-2xl font-bold text-[#0c306a]">
            {loading ? "…" : snapshot?.summary.enabledSocialCount ?? 0} / 6
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => setTab("ai_pool")}
          className={`rounded-lg px-4 py-2 text-xs font-bold cursor-pointer ${
            tab === "ai_pool"
              ? "bg-[#0c306a] text-white"
              : "border border-border bg-surface text-foreground hover:border-[#0c306a]"
          }`}
        >
          🤖 Google Gemini व AI API पूल
        </button>
        <button
          type="button"
          onClick={() => setTab("social_apis")}
          className={`rounded-lg px-4 py-2 text-xs font-bold cursor-pointer ${
            tab === "social_apis"
              ? "bg-[#0c306a] text-white"
              : "border border-border bg-surface text-foreground hover:border-[#0c306a]"
          }`}
        >
          📣 सोशल मीडिया व WhatsApp APIs (Facebook, X, Instagram, LinkedIn)
        </button>
      </div>

      {tab === "ai_pool" && (
        <div className="space-y-6">
          {/* Rotation Strategy + Add New Free Gemini Key */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleAddAiKey}
              className="lg:col-span-7 rounded-2xl border border-border bg-surface p-5 space-y-4"
            >
              <div>
                <h2 className="font-serif text-lg font-bold text-foreground">
                  नई Gemini / AI API कुंजी पूल में जोड़ें
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  सभी कुंजियाँ AES-256-GCM एन्क्रिप्शन से सुरक्षित रहती हैं और सेव के बाद कभी सादे पाठ में नहीं दिखतीं।
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pool-label" className="block text-xs font-semibold mb-1">
                    कुंजी लेबल (पहचान नाम) *
                  </label>
                  <input
                    id="pool-label"
                    required
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="जैसे: Gemini Free Key #1"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="pool-provider" className="block text-xs font-semibold mb-1">
                    AI प्रदाता (Provider)
                  </label>
                  <select
                    id="pool-provider"
                    value={newProvider}
                    onChange={(e) => {
                      const next = e.target.value as AiProviderType;
                      setNewProvider(next);
                      setNewModelOverride(
                        next === "gemini"
                          ? "gemini-2.5-flash"
                          : next === "openai"
                            ? "gpt-4o-mini"
                            : next === "anthropic"
                              ? "claude-3-5-haiku-latest"
                              : "llama-3.3-70b-versatile",
                      );
                    }}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm"
                  >
                    <option value="gemini">Google Gemini (Free / Pro Pool)</option>
                    <option value="openai">OpenAI</option>
                    <option value="anthropic">Anthropic Claude</option>
                    <option value="custom_openai">Custom OpenAI / Groq / OpenRouter</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="pool-apikey" className="block text-xs font-semibold mb-1">
                  API Key / Secret *
                </label>
                <input
                  id="pool-apikey"
                  type="password"
                  required
                  value={newApiKey}
                  onChange={(e) => setNewApiKey(e.target.value)}
                  placeholder="AIzaSy... या sk-..."
                  autoComplete="off"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm font-mono"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="pool-model" className="block text-xs font-semibold mb-1">
                    मॉडल ओवरराइड
                  </label>
                  <input
                    id="pool-model"
                    value={newModelOverride}
                    onChange={(e) => setNewModelOverride(e.target.value)}
                    placeholder="gemini-2.5-flash"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="pool-prio" className="block text-xs font-semibold mb-1">
                    प्राथमिकता (1 = पहले)
                  </label>
                  <input
                    id="pool-prio"
                    type="number"
                    min={1}
                    max={900}
                    value={newPriority}
                    onChange={(e) => setNewPriority(Number(e.target.value) || 1)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="pool-quota" className="block text-xs font-semibold mb-1">
                    दैनिक सीमा (वैकल्पिक)
                  </label>
                  <input
                    id="pool-quota"
                    type="number"
                    min={1}
                    value={newDailyQuota}
                    onChange={(e) => setNewDailyQuota(e.target.value)}
                    placeholder="जैसे: 1500"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {newProvider === "custom_openai" && (
                <div>
                  <label htmlFor="pool-baseurl" className="block text-xs font-semibold mb-1">
                    Custom Base URL (जैसे Groq / Together / OpenRouter)
                  </label>
                  <input
                    id="pool-baseurl"
                    type="url"
                    value={newBaseUrl}
                    onChange={(e) => setNewBaseUrl(e.target.value)}
                    placeholder="https://api.groq.com/openai/v1"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={busyId === "add-key"}
                className="rounded-lg bg-[#e30900] px-5 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer disabled:opacity-60"
              >
                {busyId === "add-key" ? "सहेजा जा रहा..." : "+ API पूल में जोड़ें"}
              </button>
            </form>

            {/* Pool Strategy Card */}
            <div className="lg:col-span-5 rounded-2xl border border-border bg-surface p-5 space-y-4">
              <h2 className="font-serif text-lg font-bold text-foreground">
                पूल लोड-बैलेंसिंग व फ़ेलओवर नीति
              </h2>
              <p className="text-xs text-muted leading-relaxed">
                जब AI न्यूज़रूम या लेख संपादक &ldquo;AI से रीराइट करें&rdquo; चलाता है, तो सर्वर पूल से सक्रिय कुंजी चुनता है। यदि किसी मुफ्त कुंजी पर <strong>429 (Quota)</strong> या <strong>503 (Busy)</strong> आए, तो तुरंत अगली स्वस्थ कुंजी से लेख पूरा किया जाता है।
              </p>

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={busyId === "strategy"}
                  onClick={() => void handleStrategyChange("priority_failover")}
                  className={`w-full text-left rounded-xl border p-3 text-xs cursor-pointer ${
                    snapshot?.strategy !== "round_robin"
                      ? "border-[#0c306a] bg-[#eef4ff]"
                      : "border-border bg-background"
                  }`}
                >
                  <p className="font-bold text-[#0c306a]">
                    प्राथमिकता आधारित फ़ेलओवर (Priority Failover)
                  </p>
                  <p className="text-muted mt-0.5">
                    हमेशा सबसे कम Priority अंक वाली स्वस्थ कुंजी पहले उपयोग करें; सीमा भरने पर अगली कुंजी पर जाएँ।
                  </p>
                </button>
                <button
                  type="button"
                  disabled={busyId === "strategy"}
                  onClick={() => void handleStrategyChange("round_robin")}
                  className={`w-full text-left rounded-xl border p-3 text-xs cursor-pointer ${
                    snapshot?.strategy === "round_robin"
                      ? "border-[#0c306a] bg-[#eef4ff]"
                      : "border-border bg-background"
                  }`}
                >
                  <p className="font-bold text-[#0c306a]">
                    राउंड-रॉबिन रोटेशन (Round-Robin Pool)
                  </p>
                  <p className="text-muted mt-0.5">
                    प्रत्येक नए लेख व अनुवाद के साथ सभी सक्रिय मुफ्त कुंजियों के बीच बारी-बारी से लोड बाँटें।
                  </p>
                </button>
              </div>
            </div>
          </div>

          {/* Registered Pool Keys List */}
          <div className="rounded-2xl border border-border bg-surface p-5 space-y-4">
            <h2 className="font-serif text-lg font-bold text-foreground">
              पंजीकृत AI API कुंजियाँ ({snapshot?.aiKeys.length ?? 0})
            </h2>

            {loading ? (
              <p className="text-xs text-muted py-4">कुंजियाँ लोड हो रही हैं...</p>
            ) : !snapshot || snapshot.aiKeys.length === 0 ? (
              <p className="text-xs text-muted py-4">
                अभी पूल में कोई AI कुंजी नहीं है। ऊपर फॉर्म से कम से कम 1–3 निःशुल्क Google Gemini API कुंजियाँ जोड़ें।
              </p>
            ) : (
              <div className="space-y-3">
                {snapshot.aiKeys.map((k) => {
                  const badge = HEALTH_BADGE_MAP[k.healthStatus];
                  return (
                    <div
                      key={k.id}
                      className="rounded-xl border border-border bg-background p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-foreground">{k.label}</span>
                          <span className="rounded bg-[#eef4ff] text-[#0c306a] px-2 py-0.5 text-[11px] font-bold uppercase">
                            {k.provider}
                          </span>
                          <span className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                            {badge.label}
                          </span>
                          {k.isEnvKey && (
                            <span className="rounded border border-border px-2 py-0.5 text-[11px] text-muted">
                              Env Fallback
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-mono text-muted">
                          कुंजी: {k.maskedKey} • प्राथमिकता: #{k.priority} • मॉडल:{" "}
                          {k.modelOverride || "पूल डिफ़ॉल्ट"}
                        </p>
                        <p className="text-[11px] text-muted">
                          आज उपयोग: <strong>{k.requestsToday}</strong>
                          {k.dailyQuotaLimit ? ` / ${k.dailyQuotaLimit}` : ""} • कुल अनुरोध:{" "}
                          <strong>{k.requestsTotal}</strong> • त्रुटियाँ: <strong>{k.errorCount}</strong>
                          {k.lastErrorMessage ? ` • अंतिम स्थिति: ${k.lastErrorMessage}` : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyId === `test-${k.id}`}
                          onClick={() => void handleTestKey(k.id)}
                          className="rounded-lg bg-[#0c306a] px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
                        >
                          {busyId === `test-${k.id}` ? "जाँच हो रही..." : "कुंजी जाँचें (Test)"}
                        </button>
                        {(k.healthStatus === "cooldown" || k.lastErrorMessage) && (
                          <button
                            type="button"
                            disabled={busyId === k.id}
                            onClick={() =>
                              void handleKeyAction(
                                k.id,
                                { resetHealth: true },
                                "PATCH",
                                "कुंजी का कूलडाउन रीसेट कर दिया गया।",
                              )
                            }
                            className="rounded-lg border border-amber-400 px-3 py-1.5 text-xs font-semibold text-amber-800 cursor-pointer"
                          >
                            कूलडाउन रीसेट
                          </button>
                        )}
                        {!k.isEnvKey && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === k.id}
                              onClick={() =>
                                void handleKeyAction(
                                  k.id,
                                  { isEnabled: !k.isEnabled },
                                  "PATCH",
                                  k.isEnabled ? "कुंजी निष्क्रिय की गई।" : "कुंजी सक्रिय की गई।",
                                )
                              }
                              className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold cursor-pointer"
                            >
                              {k.isEnabled ? "रोकें (Disable)" : "सक्रिय करें"}
                            </button>
                            <button
                              type="button"
                              disabled={busyId === k.id}
                              onClick={() =>
                                void handleKeyAction(
                                  k.id,
                                  {},
                                  "DELETE",
                                  "कुंजी पूल से हटा दी गई।",
                                )
                              }
                              className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700 cursor-pointer"
                            >
                              हटाएं
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "social_apis" && snapshot && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {snapshot.socialApis.map((soc: SocialApiConfigPublicDTO) => {
            const draft = socialDrafts[soc.platform];
            const meta = SOCIAL_PLACEHOLDERS[soc.platform];
            if (!draft) return null;

            return (
              <div
                key={soc.platform}
                className="rounded-2xl border border-border bg-surface p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 border-b border-border pb-2.5">
                  <div>
                    <h2 className="font-serif text-base font-bold text-foreground">
                      {soc.displayName}
                    </h2>
                    <p className="text-[11px] text-muted">
                      {soc.hasAccessToken
                        ? `टोकन सहेजा गया (${soc.maskedAccessToken})`
                        : "अभी टोकन कॉन्फ़िगर नहीं है"}
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.isEnabled}
                      onChange={(e) =>
                        setSocialDrafts((prev) => ({
                          ...prev,
                          [soc.platform]: { ...draft, isEnabled: e.target.checked },
                        }))
                      }
                    />
                    सक्रिय
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <label className="block font-semibold mb-1">हैंडल / पेज नाम</label>
                    <input
                      value={draft.accountHandle}
                      onChange={(e) =>
                        setSocialDrafts((prev) => ({
                          ...prev,
                          [soc.platform]: { ...draft, accountHandle: e.target.value },
                        }))
                      }
                      placeholder={meta.handle}
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">{meta.pageLabel}</label>
                    <input
                      value={draft.pageOrChannelId}
                      onChange={(e) =>
                        setSocialDrafts((prev) => ({
                          ...prev,
                          [soc.platform]: { ...draft, pageOrChannelId: e.target.value },
                        }))
                      }
                      placeholder={meta.pageLabel}
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">{meta.appLabel}</label>
                    <input
                      value={draft.appId}
                      onChange={(e) =>
                        setSocialDrafts((prev) => ({
                          ...prev,
                          [soc.platform]: { ...draft, appId: e.target.value },
                        }))
                      }
                      placeholder={meta.appLabel}
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">
                      Access Token {soc.hasAccessToken ? "(नया बदलने हेतु भरें)" : ""}
                    </label>
                    <input
                      type="password"
                      value={draft.accessToken}
                      onChange={(e) =>
                        setSocialDrafts((prev) => ({
                          ...prev,
                          [soc.platform]: { ...draft, accessToken: e.target.value },
                        }))
                      }
                      placeholder={soc.maskedAccessToken || "Bearer / Access Token"}
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">
                      API Secret / Webhook Key (वैकल्पिक)
                    </label>
                    <input
                      type="password"
                      value={draft.apiSecret}
                      onChange={(e) =>
                        setSocialDrafts((prev) => ({
                          ...prev,
                          [soc.platform]: { ...draft, apiSecret: e.target.value },
                        }))
                      }
                      placeholder={soc.maskedApiSecret || "App Secret"}
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">नोट्स</label>
                    <input
                      value={draft.notes}
                      onChange={(e) =>
                        setSocialDrafts((prev) => ({
                          ...prev,
                          [soc.platform]: { ...draft, notes: e.target.value },
                        }))
                      }
                      placeholder="ऑटो-शेयर / फ़ीड नोट"
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busyId === `social-${soc.platform}`}
                  onClick={() => void handleSaveSocial(soc.platform)}
                  className="rounded-lg bg-[#0c306a] px-4 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
                >
                  {busyId === `social-${soc.platform}` ? "सहेज रहा..." : "सहेजें"}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
