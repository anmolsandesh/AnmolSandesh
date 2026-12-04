"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAdmin } from "@/lib/admin/admin-context";
import { hasPermission } from "@/lib/admin/permissions";
import type {
  AiGenerationJobDTO,
  AiGenerationResultDTO,
  AiProviderConfigDTO,
  AiProviderType,
  DiscoveredFeedCandidate,
  DuplicateMatchDTO,
  ImportedArticleDTO,
  NewsroomDashboardMetrics,
  RssFetchRunDTO,
  RssSourceDTO,
  WebConvertedArticlePreview,
} from "@/types/newsroom";

type NewsroomTab =
  | "overview"
  | "sources"
  | "discovery"
  | "articles"
  | "duplicates"
  | "jobs"
  | "review"
  | "settings";

interface CategoryOption {
  id: string;
  nameHi: string;
  slug: string;
}

export default function AiNewsroomPage() {
  const router = useRouter();
  const { activeRole: currentRole, refreshCmsData } = useAdmin();
  const canManageSources = hasPermission(currentRole, "newsroom:sources");
  const canFetch = hasPermission(currentRole, "newsroom:fetch");
  const canGenerate = hasPermission(currentRole, "newsroom:generate");
  const canAiSettings = hasPermission(currentRole, "newsroom:ai_settings");
  const canCreateNews = hasPermission(currentRole, "news:create");
  const canSubmitNews = hasPermission(currentRole, "news:submit");

  const [tab, setTab] = useState<NewsroomTab>("overview");
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [metrics, setMetrics] = useState<NewsroomDashboardMetrics | null>(null);
  const [fetchRuns, setFetchRuns] = useState<RssFetchRunDTO[]>([]);
  const [sources, setSources] = useState<RssSourceDTO[]>([]);
  const [articles, setArticles] = useState<ImportedArticleDTO[]>([]);
  const [duplicates, setDuplicates] = useState<DuplicateMatchDTO[]>([]);
  const [jobs, setJobs] = useState<AiGenerationJobDTO[]>([]);
  const [results, setResults] = useState<AiGenerationResultDTO[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [aiConfig, setAiConfig] = useState<AiProviderConfigDTO | null>(null);

  // Discovery & Web-to-RSS converter form
  const [discoverUrl, setDiscoverUrl] = useState("");
  const [discovered, setDiscovered] = useState<DiscoveredFeedCandidate[]>([]);
  const [convertedPreview, setConvertedPreview] = useState<{
    websiteUrl: string;
    channelTitle: string;
    converterFeedUrl: string;
    rssXml: string | null;
    items: WebConvertedArticlePreview[];
  } | null>(null);
  const [copiedXml, setCopiedXml] = useState(false);
  const [confirmName, setConfirmName] = useState("");
  const [confirmInterval, setConfirmInterval] = useState(60);
  const [confirmCategorySlug, setConfirmCategorySlug] = useState("desh");

  // Manual / Web-link add source form
  const [newSrcName, setNewSrcName] = useState("");
  const [newSrcWebsite, setNewSrcWebsite] = useState("");
  const [newSrcFeed, setNewSrcFeed] = useState("");
  const [newSrcCategorySlug, setNewSrcCategorySlug] = useState("desh");
  const [newSrcRegion, setNewSrcRegion] = useState("मध्य प्रदेश / भारत");

  // Imported articles filter & AI generation selection
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [selectedCatByArticle, setSelectedCatByArticle] = useState<Record<string, string>>({});
  const [expandedArticleId, setExpandedArticleId] = useState<string | null>(null);

  // Auto-sync RSS configuration (persisted in localStorage)
  const [autoSyncMinutes, setAutoSyncMinutes] = useState<number>(0);
  const [lastSyncedLabel, setLastSyncedLabel] = useState<string>("");

  // AI provider settings form
  const [cfgProvider, setCfgProvider] = useState<AiProviderType>("gemini");
  const [cfgModel, setCfgModel] = useState("gemini-3.8-flash");
  const [cfgBaseUrl, setCfgBaseUrl] = useState("");
  const [cfgTemp, setCfgTemp] = useState(0.3);
  const [cfgMaxTokens, setCfgMaxTokens] = useState(2200);
  const [cfgInstructions, setCfgInstructions] = useState("");

  const loadAll = useCallback(async () => {
    try {
      const [dashRes, srcRes, artRes, dupRes, jobRes, resRes, catRes] = await Promise.all([
        fetch("/api/newsroom/dashboard"),
        fetch("/api/newsroom/sources"),
        fetch("/api/newsroom/articles"),
        fetch("/api/newsroom/duplicates"),
        fetch("/api/newsroom/jobs"),
        fetch("/api/newsroom/results"),
        fetch("/api/categories"),
      ]);

      if (dashRes.ok) {
        const d = await dashRes.json();
        setMetrics(d.data.metrics);
        setFetchRuns(d.data.fetchRuns ?? []);
      }
      if (srcRes.ok) {
        const s = await srcRes.json();
        setSources(s.data.sources ?? []);
      }
      if (artRes.ok) {
        const a = await artRes.json();
        setArticles(a.data.articles ?? []);
      }
      if (dupRes.ok) {
        const dp = await dupRes.json();
        setDuplicates(dp.data.duplicates ?? []);
      }
      if (jobRes.ok) {
        const j = await jobRes.json();
        setJobs(j.data.jobs ?? []);
      }
      if (resRes.ok) {
        const r = await resRes.json();
        setResults(r.data.results ?? []);
      }
      if (catRes.ok) {
        const c = await catRes.json();
        const rawCats = Array.isArray(c.data?.categories)
          ? c.data.categories
          : Array.isArray(c.data)
            ? c.data
            : [];
        setCategories(
          rawCats.map((item: { id: string; nameHi?: string; name?: string; slug: string }) => ({
            id: item.id,
            nameHi: item.nameHi ?? item.name ?? item.slug,
            slug: item.slug,
          })),
        );
      }

      if (canAiSettings) {
        const setRes = await fetch("/api/newsroom/settings");
        if (setRes.ok) {
          const st = await setRes.json();
          const cfg: AiProviderConfigDTO = st.data.config;
          setAiConfig(cfg);
          setCfgProvider(cfg.provider);
          setCfgModel(cfg.modelName);
          setCfgBaseUrl(cfg.baseUrl ?? "");
          setCfgTemp(cfg.temperature);
          setCfgMaxTokens(cfg.maxTokens);
          setCfgInstructions(cfg.editorialInstructions ?? "");
        }
      }
    } catch {
      setNotice({ type: "error", text: "AI न्यूज़रूम डेटा लोड करने में समस्या हुई।" });
    } finally {
      setLoading(false);
    }
  }, [canAiSettings]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (!active) return;
      const params = new URLSearchParams(window.location.search);
      const qTab = params.get("tab") as NewsroomTab | null;
      if (
        qTab &&
        ["overview", "sources", "discovery", "articles", "duplicates", "jobs", "review", "settings"].includes(qTab)
      ) {
        setTab(qTab);
      }
      const savedInterval = Number(window.localStorage.getItem("anmol_rss_autosync_min") ?? "0");
      if ([5, 15, 30].includes(savedInterval)) {
        setAutoSyncMinutes(savedInterval);
      }
      void loadAll();
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [loadAll]);

  useEffect(() => {
    if (!canFetch || autoSyncMinutes <= 0) return;
    let active = true;
    const ms = autoSyncMinutes * 60_000;
    const timer = setInterval(async () => {
      if (!active) return;
      try {
        const res = await fetch("/api/newsroom/sources/fetch-all", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });
        if (res.ok && active) {
          setLastSyncedLabel(
            new Intl.DateTimeFormat("hi-IN", { timeStyle: "short" }).format(new Date()),
          );
          await loadAll();
        }
      } catch {
        // Ignore transient auto-sync network hiccups cleanly
      }
    }, ms);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [canFetch, autoSyncMinutes, loadAll]);

  async function runAction(key: string, fn: () => Promise<void>) {
    setBusyAction(key);
    setNotice(null);
    try {
      await fn();
      await loadAll();
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "कार्रवाई विफल रही।",
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function apiJson(url: string, method: string, body?: unknown) {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json: Record<string, unknown>;
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new Error(
        `सर्वर या प्रॉक्सी से अमान्य प्रतिक्रिया प्राप्त हुई (HTTP ${res.status})।`,
      );
    }
    if (!res.ok || !json.ok) {
      const errObj = json.error as { message?: string } | undefined;
      throw new Error(errObj?.message ?? `अनुरोध विफल रहा (HTTP ${res.status})।`);
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return json.data as any;
  }

  const tabs: Array<{ id: NewsroomTab; label: string; show: boolean }> = [
    { id: "overview", label: "डैशबोर्ड", show: true },
    { id: "sources", label: `RSS स्रोत (${sources.length})`, show: true },
    { id: "discovery", label: "वेब लिंक → RSS कनवर्टर", show: canManageSources },
    { id: "articles", label: `आयातित लेख (${articles.length})`, show: true },
    {
      id: "duplicates",
      label: `डुप्लीकेट (${duplicates.filter((d) => d.reviewStatus === "pending").length})`,
      show: true,
    },
    { id: "jobs", label: `AI कतार व विफल जॉब्स (${jobs.length})`, show: true },
    { id: "review", label: `संपादकीय समीक्षा (${results.length})`, show: true },
    { id: "settings", label: "AI सेटिंग्स", show: canAiSettings },
  ];

  const selectableCategories =
    categories.filter((c) => c.slug !== "home").length > 0
      ? categories.filter((c) => c.slug !== "home")
      : categories;

  function resolveCategoryMetaForSource(src?: RssSourceDTO): CategoryOption | undefined {
    const slug = src?.categorySlugs?.[0];
    return (
      selectableCategories.find((c) => c.slug === slug) ??
      categories.find((c) => c.slug === slug) ??
      selectableCategories[0]
    );
  }

  function resolveArticleDefaultCategory(art: ImportedArticleDTO): CategoryOption | undefined {
    const chosenId = selectedCatByArticle[art.id];
    if (chosenId) {
      const explicit = categories.find((c) => c.id === chosenId);
      if (explicit) return explicit;
    }
    const parentSource = sources.find((s) => s.id === art.sourceId);
    return resolveCategoryMetaForSource(parentSource);
  }

  const filteredImportedArticles = articles.filter((art) => {
    if (sourceFilter !== "all" && art.sourceId !== sourceFilter) {
      return false;
    }
    if (categoryFilter !== "all") {
      const parentSource = sources.find((s) => s.id === art.sourceId);
      const effectiveCat = resolveArticleDefaultCategory(art);
      const sourceHasCat = parentSource?.categorySlugs?.includes(categoryFilter) ?? false;
      if (effectiveCat?.slug !== categoryFilter && !sourceHasCat) {
        return false;
      }
    }
    return true;
  });

  const metricCards = metrics
    ? [
        { label: "सक्रिय RSS स्रोत", value: metrics.activeRssSources, accent: "text-[#0c306a]" },
        { label: "कुल आयातित लेख", value: metrics.totalFetchedArticles, accent: "text-foreground" },
        { label: "आज के नए लेख", value: metrics.newArticlesToday, accent: "text-[#0c306a]" },
        { label: "डुप्लीकेट लेख", value: metrics.duplicateArticles, accent: "text-amber-600" },
        { label: "निष्कर्षण विफलताएं", value: metrics.extractionFailures, accent: "text-[#e30900]" },
        { label: "लंबित AI जॉब्स", value: metrics.aiJobsPending, accent: "text-[#0c306a]" },
        { label: "पूर्ण AI जॉब्स", value: metrics.aiJobsCompleted, accent: "text-emerald-600" },
        { label: "समीक्षा हेतु प्रतीक्षारत", value: metrics.awaitingEditorialApproval, accent: "text-[#e30900]" },
        { label: "प्रकाशित AI लेख", value: metrics.publishedAiArticles, accent: "text-emerald-700" },
      ]
    : [];

  const newImportedNotifCount = articles.filter(
    (a) => a.status === "new" && !a.isExcluded,
  ).length;

  return (
      <div className="space-y-6">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4 sm:p-5 shadow-2xs">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-serif text-xl sm:text-2xl font-bold text-foreground">
                RSS ऑटोमेशन और AI न्यूज़रूम
              </h1>
              {newImportedNotifCount > 0 && (
                <button
                  type="button"
                  onClick={() => setTab("articles")}
                  className="inline-flex items-center gap-1 rounded-full bg-[#e30900] px-2.5 py-0.5 text-[11px] font-bold text-white cursor-pointer"
                >
                  🔔 {newImportedNotifCount} नई आयातित खबरें
                </button>
              )}
              {(metrics?.awaitingEditorialApproval ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => setTab("review")}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-2.5 py-0.5 text-[11px] font-bold text-white cursor-pointer"
                >
                  {metrics?.awaitingEditorialApproval} समीक्षा प्रतीक्षारत
                </button>
              )}
            </div>
            <p className="mt-1 text-xs sm:text-sm text-muted">
              स्रोत फ़ीड खोज, स्वचालित लेख निष्कर्षण, लाइव ऑटो-सिंक और हिंदी समाचार ड्राफ्ट निर्माण।
            </p>
            {lastSyncedLabel && (
              <p className="mt-0.5 text-[11px] font-semibold text-emerald-700">
                ✓ अंतिम ऑटो-सिंक: {lastSyncedLabel}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canFetch && (
              <>
                <select
                  aria-label="RSS लाइव ऑटो-सिंक अंतराल"
                  value={autoSyncMinutes}
                  onChange={(e) => {
                    const mins = Number(e.target.value) || 0;
                    setAutoSyncMinutes(mins);
                    if (typeof window !== "undefined") {
                      window.localStorage.setItem("anmol_rss_autosync_min", String(mins));
                    }
                    setNotice({
                      type: "success",
                      text:
                        mins > 0
                          ? `RSS लाइव ऑटो-सिंक हर ${mins} मिनट के लिए सक्रिय हो गया।`
                          : "RSS लाइव ऑटो-सिंक बंद किया गया।",
                    });
                  }}
                  className="rounded-lg border border-[#cddefc] bg-[#eef4ff] px-3 py-2 text-xs font-bold text-[#0c306a]"
                >
                  <option value={0}>ऑटो-सिंक: बंद (Manual)</option>
                  <option value={5}>ऑटो-सिंक: हर 5 मिनट</option>
                  <option value={15}>ऑटो-सिंक: हर 15 मिनट</option>
                  <option value={30}>ऑटो-सिंक: हर 30 मिनट</option>
                </select>
                <button
                  type="button"
                  disabled={busyAction === "fetch-all"}
                  onClick={() =>
                    runAction("fetch-all", async () => {
                      const data = await apiJson("/api/newsroom/sources/fetch-all", "POST", {});
                      setLastSyncedLabel(
                        new Intl.DateTimeFormat("hi-IN", { timeStyle: "short" }).format(
                          new Date(),
                        ),
                      );
                      setNotice({
                        type: "success",
                        text: `${data.attempted} सक्रिय स्रोतों से फ़ीड सिंक पूर्ण हुआ।`,
                      });
                    })
                  }
                  className="rounded-lg bg-[#0c306a] px-4 py-2 text-xs sm:text-sm font-bold text-white hover:opacity-95 disabled:opacity-60 cursor-pointer"
                >
                  {busyAction === "fetch-all" ? "फ़ीड सिंक हो रहा..." : "सभी सक्रिय स्रोत सिंक करें"}
                </button>
              </>
            )}
            <Link
              href="/admin/news/create"
              className="rounded-lg border border-[#0c306a] px-4 py-2 text-xs sm:text-sm font-semibold text-[#0c306a] hover:bg-[#eef4ff]"
            >
              मैनुअल समाचार लिखें
            </Link>
          </div>
        </div>

        {notice && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-medium ${
              notice.type === "success"
                ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                : "border-red-300 bg-red-50 text-red-900"
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-border pb-2">
          {tabs
            .filter((t) => t.show)
            .map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  tab === t.id
                    ? "bg-[#0c306a] text-white border-b-2 border-[#e30900]"
                    : "bg-surface text-muted hover:bg-[#eef4ff] hover:text-[#0c306a]"
                }`}
              >
                {t.label}
              </button>
            ))}
        </div>

        {loading && !metrics ? (
          <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted">
            डेटाबेस से AI न्यूज़रूम स्थिति लोड हो रही है...
          </div>
        ) : null}

        {/* TAB 1: OVERVIEW */}
        {tab === "overview" && metrics && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {metricCards.map((m) => (
                <div
                  key={m.label}
                  className="rounded-xl border border-border bg-surface p-4 shadow-2xs"
                >
                  <p className="text-xs text-muted font-medium">{m.label}</p>
                  <p className={`mt-1.5 text-2xl font-extrabold ${m.accent}`}>{m.value}</p>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
              <h2 className="font-serif text-lg font-bold text-foreground mb-3">
                हालिया RSS फेच इतिहास (Fetch Runs)
              </h2>
              {fetchRuns.length === 0 ? (
                <p className="text-xs text-muted">अभी तक कोई RSS फेच रन दर्ज नहीं हुआ है।</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="border-b border-border text-muted">
                      <tr>
                        <th className="py-2 pr-3">स्रोत</th>
                        <th className="py-2 pr-3">प्रकार</th>
                        <th className="py-2 pr-3">स्थिति</th>
                        <th className="py-2 pr-3">मिले / नए / डुप्लीकेट</th>
                        <th className="py-2 pr-3">समय</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {fetchRuns.map((run) => (
                        <tr key={run.id}>
                          <td className="py-2 pr-3 font-medium">{run.sourceName ?? run.sourceId}</td>
                          <td className="py-2 pr-3">{run.triggerType === "scheduled" ? "शेड्यूल्ड" : "मैनुअल"}</td>
                          <td className="py-2 pr-3">
                            <span
                              className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                                run.status === "completed"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : run.status === "failed"
                                    ? "bg-red-100 text-red-800"
                                    : "bg-blue-100 text-blue-800"
                              }`}
                            >
                              {run.status}
                            </span>
                            {run.errorMessage && (
                              <span className="block text-[11px] text-[#e30900] mt-0.5">
                                {run.errorMessage}
                              </span>
                            )}
                          </td>
                          <td className="py-2 pr-3">
                            {run.itemsDiscovered} / {run.itemsNew} / {run.itemsDuplicate}
                          </td>
                          <td className="py-2 pr-3 text-xs text-muted">
                            {new Date(run.startedAt).toLocaleString("hi-IN")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: RSS SOURCES */}
        {tab === "sources" && (
          <div className="space-y-6">
            {canManageSources && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runAction("create-src", async () => {
                    const data = await apiJson("/api/newsroom/sources", "POST", {
                      name: newSrcName,
                      websiteUrl: newSrcWebsite,
                      feedUrl: newSrcFeed || undefined,
                      categorySlugs: [newSrcCategorySlug || "desh"],
                      geographicCoverage: newSrcRegion,
                      autoFetch: true,
                    });
                    setNewSrcName("");
                    setNewSrcWebsite("");
                    setNewSrcFeed("");
                    if (data.source?.id) {
                      setSourceFilter(data.source.id);
                      setCategoryFilter(newSrcCategorySlug || "all");
                      setTab("articles");
                    }
                    setNotice({
                      type: data.fetchError ? "error" : "success",
                      text: data.fetchError
                        ? `स्रोत सहेजा गया, लेकिन प्रारंभिक फेच में त्रुटि रही: ${data.fetchError}`
                        : data.initialRun
                          ? `RSS स्रोत सहेजा गया और ${data.initialRun.itemsDiscovered} श्रेणी समाचार (${data.initialRun.itemsNew} नए) सूची में आ गए!`
                          : "नया RSS स्रोत सफलतापूर्वक सहेजा गया।",
                    });
                  });
                }}
                className="rounded-2xl border border-border bg-surface p-4 sm:p-5 space-y-3"
              >
                <div>
                  <h2 className="font-serif text-lg font-bold text-foreground">
                    नया RSS स्रोत या चैनल कैटेगरी वेब लिंक जोड़ें
                  </h2>
                  <p className="text-xs text-muted mt-0.5">
                    किसी समाचार चैनल की कैटेगरी का वेब लिंक डालें — यदि RSS फ़ीड URL खाली छोड़ेंगे तो हमारा कनवर्टर स्वतः उस कैटेगरी लिंक को RSS फ़ीड में बदलकर खबरें ले आएगा।
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <input
                    value={newSrcName}
                    onChange={(e) => setNewSrcName(e.target.value)}
                    placeholder="स्रोत नाम (जैसे: नईदुनिया म.प्र.)"
                    className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  />
                  <input
                    required
                    type="url"
                    value={newSrcWebsite}
                    onChange={(e) => setNewSrcWebsite(e.target.value)}
                    placeholder="कैटेगरी वेब लिंक (https://...)"
                    className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  />
                  <input
                    type="url"
                    value={newSrcFeed}
                    onChange={(e) => setNewSrcFeed(e.target.value)}
                    placeholder="RSS URL (वैकल्पिक — खाली छोड़ें)"
                    className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  />
                  <select
                    aria-label="अनमोल संदेश लक्ष्य श्रेणी"
                    value={newSrcCategorySlug}
                    onChange={(e) => setNewSrcCategorySlug(e.target.value)}
                    className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  >
                    {selectableCategories.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        श्रेणी: {c.nameHi}
                      </option>
                    ))}
                  </select>
                  <input
                    value={newSrcRegion}
                    onChange={(e) => setNewSrcRegion(e.target.value)}
                    placeholder="भौगोलिक क्षेत्र"
                    className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={busyAction === "create-src"}
                    className="rounded-lg bg-[#0c306a] px-4 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer disabled:opacity-60"
                  >
                    {busyAction === "create-src"
                      ? "RSS कनवर्ट व फेच हो रहा है..."
                      : "RSS में बदलें, सहेजें व खबरें लाएँ"}
                  </button>
                  <button
                    type="button"
                    disabled={!newSrcWebsite.trim() || busyAction === "preview-convert"}
                    onClick={() =>
                      runAction("preview-convert", async () => {
                        const data = await apiJson("/api/newsroom/convert-rss", "POST", {
                          websiteUrl: newSrcWebsite.trim(),
                          sourceName: newSrcName.trim() || undefined,
                        });
                        setDiscoverUrl(data.websiteUrl ?? newSrcWebsite.trim());
                        setConfirmName(newSrcName.trim() || data.channelTitle || "");
                        setConfirmCategorySlug(newSrcCategorySlug);
                        setConvertedPreview({
                          websiteUrl: data.websiteUrl,
                          channelTitle: data.channelTitle,
                          converterFeedUrl: data.converterFeedUrl,
                          rssXml: data.rssXml,
                          items: data.items ?? [],
                        });
                        setDiscovered(data.candidates ?? []);
                        setTab("discovery");
                        setNotice({
                          type: "success",
                          text: `वेब लिंक से ${data.items?.length ?? 0} खबरें और वैध RSS 2.0 फ़ीड तैयार हो गई।`,
                        });
                      })
                    }
                    className="rounded-lg border border-[#0c306a] px-4 py-2 text-xs sm:text-sm font-semibold text-[#0c306a] hover:bg-[#eef4ff] cursor-pointer disabled:opacity-50"
                  >
                    {busyAction === "preview-convert"
                      ? "कनवर्ट हो रहा है..."
                      : "RSS XML व खबरें प्रीव्यू देखें"}
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-3">
              {sources.length === 0 ? (
                <div className="rounded-xl border border-border bg-surface p-6 text-center text-sm text-muted">
                  कोई RSS स्रोत पंजीकृत नहीं है।
                </div>
              ) : (
                sources.map((src) => (
                  <div
                    key={src.id}
                    className="rounded-xl border border-border bg-surface p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-base text-foreground">{src.name}</h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            src.isActive
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {src.isActive ? "सक्रिय" : "निष्क्रिय"}
                        </span>
                        {src.feedUrl.includes("#anmol-web-rss") && (
                          <span className="rounded-full bg-[#eef4ff] px-2 py-0.5 text-[11px] font-bold text-[#0c306a]">
                            वेब→RSS कनवर्टर
                          </span>
                        )}
                        {(() => {
                          const srcCat = resolveCategoryMetaForSource(src);
                          return srcCat ? (
                            <span className="rounded-full border border-[#cddefc] bg-white px-2 py-0.5 text-[11px] font-bold text-[#0c306a]">
                              श्रेणी: {srcCat.nameHi}
                            </span>
                          ) : null;
                        })()}
                        <span className="text-xs text-muted">
                          अंतराल: {src.fetchIntervalMinutes} मिनट • कुल लेख: {src.totalFetched}
                        </span>
                      </div>
                      <p className="text-xs text-muted truncate">{src.feedUrl}</p>
                      {src.lastError && (
                        <p className="text-xs text-[#e30900]">अंतिम त्रुटि: {src.lastError}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSourceFilter(src.id);
                          setCategoryFilter(src.categorySlugs?.[0] ?? "all");
                          setTab("articles");
                        }}
                        className="rounded-lg border border-[#0c306a] px-3 py-1.5 text-xs font-semibold text-[#0c306a] hover:bg-[#eef4ff] cursor-pointer"
                      >
                        खबरें देखें →
                      </button>
                      <a
                        href={`/api/newsroom/sources/${src.id}/feed.xml`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-[#eef4ff]"
                      >
                        RSS XML ↗
                      </a>
                      {canFetch && (
                        <button
                          type="button"
                          disabled={busyAction === `fetch-${src.id}`}
                          onClick={() =>
                            runAction(`fetch-${src.id}`, async () => {
                              const data = await apiJson(
                                `/api/newsroom/sources/${src.id}/fetch`,
                                "POST",
                                {},
                              );
                              setNotice({
                                type: "success",
                                text: `${src.name}: ${data.run.itemsNew} नए, ${data.run.itemsDuplicate} डुप्लीकेट।`,
                              });
                            })
                          }
                          className="rounded-lg bg-[#0c306a] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          अभी फेच करें
                        </button>
                      )}
                      {canManageSources && (
                        <>
                          <select
                            aria-label={`${src.name} ऑटो-सिंक अंतराल`}
                            value={src.fetchIntervalMinutes}
                            onChange={(e) => {
                              const nextInt = Number(e.target.value) || 60;
                              void runAction(`int-${src.id}`, async () => {
                                await apiJson(`/api/newsroom/sources/${src.id}`, "PATCH", {
                                  fetchIntervalMinutes: nextInt,
                                });
                                setNotice({
                                  type: "success",
                                  text: `${src.name}: ऑटो-सिंक अंतराल ${nextInt} मिनट सेट किया गया।`,
                                });
                              });
                            }}
                            className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-semibold"
                          >
                            <option value={15}>ऑटो-सिंक: 15 मिनट</option>
                            <option value={30}>ऑटो-सिंक: 30 मिनट</option>
                            <option value={60}>ऑटो-सिंक: 60 मिनट</option>
                            <option value={180}>ऑटो-सिंक: 3 घंटे</option>
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(`toggle-${src.id}`, async () => {
                                await apiJson(`/api/newsroom/sources/${src.id}`, "PATCH", {
                                  isActive: !src.isActive,
                                });
                              })
                            }
                            className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-[#eef4ff] cursor-pointer"
                          >
                            {src.isActive ? "ऑटो-सिंक रोकें" : "ऑटो-सिंक चालू करें"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(`del-${src.id}`, async () => {
                                await apiJson(`/api/newsroom/sources/${src.id}`, "DELETE");
                                setNotice({ type: "success", text: "RSS स्रोत हटाया गया।" });
                              })
                            }
                            className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-[#e30900] hover:bg-red-50 cursor-pointer"
                          >
                            हटाएं
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 3: WEB LINK -> RSS CONVERTER & DISCOVERY */}
        {tab === "discovery" && canManageSources && (
          <div className="rounded-2xl border border-border bg-surface p-4 sm:p-6 space-y-5">
            <div>
              <h2 className="font-serif text-lg font-bold text-foreground">
                वेब लिंक से RSS फ़ीड कनवर्टर (Web Link → RSS 2.0 Converter)
              </h2>
              <p className="text-xs sm:text-sm text-muted mt-1">
                किसी भी न्यूज़ चैनल की कैटेगरी का वेब लिंक दर्ज करें (जैसे: <code>https://www.naidunia.com/madhya-pradesh</code>)। सिस्टम उसे वैध RSS 2.0 फ़ीड में बदल देगा और उस कैटेगरी की ताज़ा खबरें निकालकर सूची में दिखाएगा।
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setCopiedXml(false);
                runAction("discover", async () => {
                  const data = await apiJson("/api/newsroom/convert-rss", "POST", {
                    websiteUrl: discoverUrl,
                    sourceName: confirmName.trim() || undefined,
                  });
                  setConvertedPreview({
                    websiteUrl: data.websiteUrl,
                    channelTitle: data.channelTitle,
                    converterFeedUrl: data.converterFeedUrl,
                    rssXml: data.rssXml,
                    items: data.items ?? [],
                  });
                  setDiscovered(data.candidates ?? []);
                  if (!confirmName.trim() && data.channelTitle) {
                    setConfirmName(data.channelTitle);
                  }
                  if ((data.candidates ?? []).length === 0 && (data.items ?? []).length === 0) {
                    setNotice({
                      type: "error",
                      text: "इस लिंक से कोई वैध RSS फ़ीड या समाचार सूची नहीं मिली।",
                    });
                  } else {
                    setNotice({
                      type: "success",
                      text: `कनवर्टर तैयार है: ${data.items?.length ?? 0} श्रेणी समाचार मिले।`,
                    });
                  }
                });
              }}
              className="grid grid-cols-1 sm:grid-cols-12 gap-3"
            >
              <input
                required
                type="url"
                value={discoverUrl}
                onChange={(e) => setDiscoverUrl(e.target.value)}
                placeholder="https://www.naidunia.com/madhya-pradesh"
                className="sm:col-span-5 rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
              <input
                value={confirmName}
                onChange={(e) => setConfirmName(e.target.value)}
                placeholder="चैनल का नाम (जैसे: नईदुनिया)"
                className="sm:col-span-3 rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
              <select
                aria-label="वेब लिंक श्रेणी चुनें"
                value={confirmCategorySlug}
                onChange={(e) => setConfirmCategorySlug(e.target.value)}
                className="sm:col-span-2 rounded-lg border border-border bg-background px-2.5 py-2 text-xs font-semibold"
              >
                {selectableCategories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    श्रेणी: {c.nameHi}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={busyAction === "discover"}
                className="sm:col-span-2 rounded-lg bg-[#0c306a] px-4 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer disabled:opacity-60"
              >
                {busyAction === "discover" ? "RSS बन रहा है..." : "RSS में बदलें"}
              </button>
            </form>

            {convertedPreview && (
              <div className="rounded-xl border border-[#cddefc] bg-[#eef4ff]/60 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-[#0c306a]">
                      {convertedPreview.channelTitle} ({convertedPreview.items.length} खबरें)
                    </p>
                    <p className="text-xs text-muted break-all">
                      RSS स्रोत लिंक: {convertedPreview.converterFeedUrl}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`/api/newsroom/convert-rss?url=${encodeURIComponent(convertedPreview.websiteUrl)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-[#0c306a] bg-white px-3 py-1.5 text-xs font-semibold text-[#0c306a]"
                    >
                      लाइव RSS XML खोलें ↗
                    </a>
                    {convertedPreview.rssXml && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(convertedPreview.rssXml ?? "");
                          setCopiedXml(true);
                        }}
                        className="rounded-lg border border-border bg-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        {copiedXml ? "XML कॉपी हुआ ✓" : "RSS XML कॉपी करें"}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyAction === "save-conv-src"}
                      onClick={() =>
                        runAction("save-conv-src", async () => {
                          const data = await apiJson("/api/newsroom/sources", "POST", {
                            name: confirmName.trim() || convertedPreview.channelTitle,
                            websiteUrl: convertedPreview.websiteUrl,
                            feedUrl: convertedPreview.converterFeedUrl,
                            categorySlugs: [confirmCategorySlug || "desh"],
                            fetchIntervalMinutes: confirmInterval,
                            autoFetch: true,
                          });
                          if (data.source?.id) {
                            setSourceFilter(data.source.id);
                            setCategoryFilter(confirmCategorySlug || "all");
                          }
                          setTab("articles");
                          setNotice({
                            type: "success",
                            text: data.initialRun
                              ? `RSS स्रोत जोड़ा गया और ${data.initialRun.itemsDiscovered} खबरें सूची में लोड हो गईं!`
                              : "कनवर्ट की गई RSS फ़ीड स्रोत के रूप में सहेजी गई।",
                          });
                        })
                      }
                      className="rounded-lg bg-[#e30900] px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
                    >
                      पुष्टि करें, स्रोत जोड़ें व खबरें सूची में लाएँ →
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    aria-label="अनमोल संदेश श्रेणी चुनें"
                    value={confirmCategorySlug}
                    onChange={(e) => setConfirmCategorySlug(e.target.value)}
                    className="rounded-lg border border-border bg-white px-3 py-2 text-xs font-semibold"
                  >
                    {selectableCategories.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        अनमोल संदेश लक्ष्य श्रेणी: {c.nameHi}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={5}
                    max={1440}
                    value={confirmInterval}
                    onChange={(e) => setConfirmInterval(Number(e.target.value) || 60)}
                    placeholder="ऑटो फेच अंतराल (मिनट)"
                    className="rounded-lg border border-border bg-white px-3 py-2 text-xs"
                  />
                </div>

                {convertedPreview.items.length > 0 && (
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    <p className="text-xs font-bold text-foreground">
                      श्रेणी लिंक से प्राप्त खबरें (प्रीव्यू):
                    </p>
                    {convertedPreview.items.map((item, idx) => (
                      <div
                        key={item.link}
                        className="rounded-lg border border-border bg-white p-2.5 text-xs space-y-0.5"
                      >
                        <p className="font-semibold text-foreground">
                          {idx + 1}. {item.title}
                        </p>
                        {item.summary && (
                          <p className="text-muted line-clamp-2">{item.summary}</p>
                        )}
                        <a
                          href={item.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-[#0c306a] hover:underline break-all"
                        >
                          {item.link}
                        </a>
                      </div>
                    ))}
                  </div>
                )}

                {convertedPreview.rssXml && (
                  <details className="rounded-lg border border-border bg-white p-2.5 text-xs">
                    <summary className="cursor-pointer font-semibold text-[#0c306a]">
                      जनरेटेड RSS 2.0 XML कोड देखें
                    </summary>
                    <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap text-[11px] text-foreground bg-slate-50 p-2 rounded">
                      {convertedPreview.rssXml}
                    </pre>
                  </details>
                )}
              </div>
            )}

            {discovered.length > 0 && (
              <div className="space-y-3 pt-1">
                <p className="text-xs font-bold text-muted">
                  अतिरिक्त उपलब्ध फ़ीड विकल्प ({discovered.length}):
                </p>
                {discovered.map((cand) => (
                  <div
                    key={cand.feedUrl}
                    className="rounded-xl border border-border bg-background p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-sm text-[#0c306a]">{cand.title}</p>
                        <p className="text-xs text-muted break-all">{cand.feedUrl}</p>
                        <p className="text-xs text-foreground mt-1">
                          प्रारूप: <strong>{cand.format.toUpperCase()}</strong> • विधि:{" "}
                          <strong>{cand.sourceMethod}</strong> • आइटम: {cand.itemCount}
                          {cand.sampleTitle ? ` • नमूना: ${cand.sampleTitle}` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          runAction(`save-disc-${cand.feedUrl}`, async () => {
                            const data = await apiJson("/api/newsroom/sources", "POST", {
                              name: confirmName.trim() || cand.title,
                              websiteUrl: discoverUrl,
                              feedUrl: cand.feedUrl,
                              categorySlugs: [confirmCategorySlug || "desh"],
                              fetchIntervalMinutes: confirmInterval,
                              autoFetch: true,
                            });
                            setDiscovered([]);
                            setConvertedPreview(null);
                            setDiscoverUrl("");
                            if (data.source?.id) {
                              setSourceFilter(data.source.id);
                              setCategoryFilter(confirmCategorySlug || "all");
                            }
                            setTab("articles");
                            setNotice({
                              type: "success",
                              text: "चयनित फ़ीड सहेजकर श्रेणी समाचार लोड कर लिए गए।",
                            });
                          })
                        }
                        className="rounded-lg bg-[#0c306a] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                      >
                        इस फ़ीड को सहेजें व फेच करें
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: FETCHED ARTICLES */}
        {tab === "articles" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-surface p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-foreground">
                  आयातित श्रेणी समाचार सूची ({filteredImportedArticles.length})
                </p>
                <p className="text-xs text-muted">
                  चैनल और श्रेणी चुनें, फिर किसी भी खबर को सीधे अनमोल संदेश के एडिटेबल फॉर्मेट में खोलकर रीराइट व प्रकाशित करें।
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="चैनल चुनें"
                  value={sourceFilter}
                  onChange={(e) => setSourceFilter(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="all">सभी चैनल ({articles.length})</option>
                  {sources.map((s) => (
                    <option key={s.id} value={s.id}>
                      चैनल: {s.name} ({articles.filter((a) => a.sourceId === s.id).length})
                    </option>
                  ))}
                </select>
                <select
                  aria-label="श्रेणी चुनें"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="all">सभी श्रेणियाँ ({articles.length})</option>
                  {selectableCategories.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      श्रेणी: {c.nameHi}
                    </option>
                  ))}
                </select>
                {(sourceFilter !== "all" || categoryFilter !== "all") && (
                  <button
                    type="button"
                    onClick={() => {
                      setSourceFilter("all");
                      setCategoryFilter("all");
                    }}
                    className="rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-[#eef4ff] cursor-pointer"
                  >
                    फ़िल्टर हटाएं
                  </button>
                )}
              </div>
            </div>

            {filteredImportedArticles.length === 0 ? (
              <div className="rounded-xl border border-border bg-surface p-6 text-center text-sm text-muted">
                चुने गए चैनल या श्रेणी के लिए अभी कोई आयातित लेख उपलब्ध नहीं है।
              </div>
            ) : (
              filteredImportedArticles.map((art) => {
                const resolvedCat = resolveArticleDefaultCategory(art);
                const chosenCat = resolvedCat?.id ?? selectableCategories[0]?.id ?? "";
                const isExpanded = expandedArticleId === art.id;
                return (
                  <div
                    key={art.id}
                    className="rounded-xl border border-border bg-surface p-4 space-y-2.5"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="rounded bg-[#eef4ff] text-[#0c306a] px-2 py-0.5 font-bold">
                            {art.sourceName}
                          </span>
                          {resolvedCat && (
                            <span className="rounded border border-[#cddefc] bg-white text-[#0c306a] px-2 py-0.5 font-bold">
                              श्रेणी: {resolvedCat.nameHi}
                            </span>
                          )}
                          <span className="rounded border border-border px-2 py-0.5 font-semibold">
                            स्थिति: {art.status}
                          </span>
                          <span
                            className={`rounded px-2 py-0.5 font-semibold ${
                              art.extractionStatus === "extracted"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            निष्कर्षण: {art.extractionStatus}
                          </span>
                        </div>
                        <h3 className="font-serif font-bold text-base text-foreground">
                          {art.originalTitle}
                        </h3>
                        <a
                          href={art.originalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-[#0c306a] hover:underline break-all"
                        >
                          {art.originalUrl}
                        </a>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {canGenerate && !art.isExcluded && categories.length > 0 && (
                          <>
                            <select
                              aria-label="लक्ष्य श्रेणी"
                              value={chosenCat}
                              onChange={(e) =>
                                setSelectedCatByArticle((prev) => ({
                                  ...prev,
                                  [art.id]: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                            >
                              {selectableCategories.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.nameHi}
                                </option>
                              ))}
                            </select>
                            {canCreateNews && (
                              <>
                                <button
                                  type="button"
                                  disabled={busyAction === `man-edit-${art.id}`}
                                  onClick={() =>
                                    runAction(`man-edit-${art.id}`, async () => {
                                      const data = await apiJson(
                                        `/api/newsroom/articles/${art.id}/prepare-draft`,
                                        "POST",
                                        {
                                          targetCategoryId: chosenCat,
                                          mode: "manual_draft",
                                        },
                                      );
                                      await refreshCmsData();
                                      router.push(data.redirectUrl);
                                    })
                                  }
                                  className="rounded-lg bg-[#0c306a] px-3.5 py-1.5 text-xs font-bold text-white hover:opacity-95 cursor-pointer disabled:opacity-60"
                                >
                                  {busyAction === `man-edit-${art.id}`
                                    ? "संपादक खुल रहा है..."
                                    : "इस खबर को संपादित करें"}
                                </button>
                                <button
                                  type="button"
                                  disabled={busyAction === `pub-edit-${art.id}`}
                                  onClick={() =>
                                    runAction(`pub-edit-${art.id}`, async () => {
                                      const data = await apiJson(
                                        `/api/newsroom/articles/${art.id}/prepare-draft`,
                                        "POST",
                                        {
                                          targetCategoryId: chosenCat,
                                          mode: "manual_draft",
                                        },
                                      );
                                      await refreshCmsData();
                                      router.push(`${data.redirectUrl}?intent=publish`);
                                    })
                                  }
                                  className="rounded-lg bg-[#e30900] px-3.5 py-1.5 text-xs font-bold text-white hover:opacity-95 cursor-pointer disabled:opacity-60"
                                >
                                  {busyAction === `pub-edit-${art.id}`
                                    ? "प्रकाशन हेतु खुल रहा है..."
                                    : "इस खबर को पब्लिश करें"}
                                </button>
                              </>
                            )}
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedArticleId(isExpanded ? null : art.id)
                          }
                          className="rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                        >
                          {isExpanded ? "सामग्री छुपाएं" : "निकाला गया पाठ देखें"}
                        </button>

                        {canGenerate && (
                          <button
                            type="button"
                            onClick={() =>
                              runAction(`excl-${art.id}`, async () => {
                                await apiJson(`/api/newsroom/articles/${art.id}`, "PATCH", {
                                  action: art.isExcluded ? "restore" : "exclude",
                                });
                              })
                            }
                            className="rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted cursor-pointer"
                          >
                            {art.isExcluded ? "पुनः बहाल करें" : "बहिष्कृत करें"}
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="rounded-lg border border-border bg-background p-3 text-xs text-foreground whitespace-pre-wrap max-h-64 overflow-y-auto">
                        {art.extractedText || art.originalDescription || "कोई पाठ उपलब्ध नहीं।"}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 5: DUPLICATE REVIEW */}
        {tab === "duplicates" && (
          <div className="space-y-3">
            {duplicates.length === 0 ? (
              <div className="rounded-xl border border-border bg-surface p-6 text-center text-sm text-muted">
                समीक्षा के लिए कोई डुप्लीकेट मिलान नहीं है।
              </div>
            ) : (
              duplicates.map((dup) => (
                <div
                  key={dup.id}
                  className="rounded-xl border border-border bg-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap gap-2 text-[11px]">
                      <span className="rounded bg-amber-100 text-amber-900 px-2 py-0.5 font-bold">
                        कारण: {dup.matchReason} ({dup.confidenceScore}%)
                      </span>
                      <span className="rounded border border-border px-2 py-0.5">
                        स्थिति: {dup.reviewStatus}
                      </span>
                    </div>
                    <p className="font-bold text-sm text-foreground">{dup.importedTitle}</p>
                    <p className="text-xs text-muted truncate">{dup.importedUrl}</p>
                  </div>
                  {canGenerate && dup.reviewStatus === "pending" && (
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          runAction(`dup-ok-${dup.id}`, async () => {
                            await apiJson(`/api/newsroom/duplicates/${dup.id}`, "PATCH", {
                              decision: "confirmed_duplicate",
                            });
                          })
                        }
                        className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-[#e30900] cursor-pointer"
                      >
                        डुप्लीकेट पुष्टि करें
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runAction(`dup-dist-${dup.id}`, async () => {
                            await apiJson(`/api/newsroom/duplicates/${dup.id}`, "PATCH", {
                              decision: "marked_distinct",
                            });
                          })
                        }
                        className="rounded-lg bg-[#0c306a] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                      >
                        अलग खबर मानें
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 6: AI JOBS & FAILED JOBS */}
        {tab === "jobs" && (
          <div className="space-y-3">
            {jobs.length === 0 ? (
              <div className="rounded-xl border border-border bg-surface p-6 text-center text-sm text-muted">
                कोई AI जनरेशन जॉब नहीं मिला।
              </div>
            ) : (
              jobs.map((job) => (
                <div
                  key={job.id}
                  className="rounded-xl border border-border bg-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span
                        className={`rounded px-2 py-0.5 font-bold ${
                          job.status === "completed"
                            ? "bg-emerald-100 text-emerald-800"
                            : job.status === "failed"
                              ? "bg-red-100 text-red-800"
                              : "bg-blue-100 text-blue-800"
                        }`}
                      >
                        {job.status}
                      </span>
                      <span className="text-muted">
                        {job.provider} ({job.modelName}) • प्रयास: {job.attemptCount}/{job.maxAttempts}
                      </span>
                    </div>
                    <p className="font-bold text-sm text-foreground truncate">
                      {job.importedTitle ?? job.importedArticleId}
                    </p>
                    {job.errorMessage && (
                      <p className="text-xs text-[#e30900]">{job.errorMessage}</p>
                    )}
                  </div>
                  {canGenerate && job.status !== "completed" && (
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          runAction(`retry-${job.id}`, async () => {
                            await apiJson(`/api/newsroom/jobs/${job.id}/retry`, "POST", {});
                          })
                        }
                        className="rounded-lg bg-[#0c306a] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                      >
                        पुनः प्रयास
                      </button>
                      {job.status !== "cancelled" && (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(`cancel-${job.id}`, async () => {
                              await apiJson(`/api/newsroom/jobs/${job.id}/cancel`, "POST", {});
                            })
                          }
                          className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold cursor-pointer"
                        >
                          रद्द करें
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 7: EDITORIAL REVIEW */}
        {tab === "review" && (
          <div className="space-y-4">
            {results.length === 0 ? (
              <div className="rounded-xl border border-border bg-surface p-6 text-center text-sm text-muted">
                समीक्षा के लिए कोई AI-जनरेटेड लेख उपलब्ध नहीं है।
              </div>
            ) : (
              results.map((res) => (
                <article
                  key={res.id}
                  className="rounded-2xl border border-border bg-surface p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded bg-[#eef4ff] text-[#0c306a] px-2.5 py-1 font-bold">
                        संस्करण #{res.revisionNumber}
                      </span>
                      <span className="rounded border border-border px-2.5 py-1 font-semibold">
                        स्थिति: {res.editorialStatus}
                      </span>
                      {res.suggestedLocation && (
                        <span className="text-muted">स्थान: {res.suggestedLocation}</span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {res.cmsArticleId ? (
                        <Link
                          href={`/admin/news/${res.cmsArticleId}/edit`}
                          className="rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white"
                        >
                          CMS संपादक में खोलें →
                        </Link>
                      ) : (
                        canCreateNews && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                runAction(`draft-${res.id}`, async () => {
                                  const saved = await apiJson(
                                    `/api/newsroom/results/${res.id}/save-draft`,
                                    "POST",
                                    { submitForReview: false },
                                  );
                                  await refreshCmsData();
                                  router.push(`/admin/news/${saved.cmsArticleId}/edit`);
                                })
                              }
                              className="rounded-lg border border-[#0c306a] px-3.5 py-1.5 text-xs font-bold text-[#0c306a] cursor-pointer"
                            >
                              CMS संपादक में खोलें (ड्राफ्ट) →
                            </button>
                            {canSubmitNews && (
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(`submit-${res.id}`, async () => {
                                    await apiJson(
                                      `/api/newsroom/results/${res.id}/save-draft`,
                                      "POST",
                                      { submitForReview: true },
                                    );
                                    setNotice({
                                      type: "success",
                                      text: "लेख संपादकीय अनुमोदन हेतु प्रस्तुत किया गया।",
                                    });
                                  })
                                }
                                className="rounded-lg bg-[#e30900] px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                              >
                                संपादकीय समीक्षा हेतु भेजें
                              </button>
                            )}
                          </>
                        )
                      )}
                    </div>
                  </div>

                  <h3 className="font-serif text-xl font-bold text-foreground">
                    {res.hindiHeadline}
                  </h3>
                  <p className="text-sm font-medium text-muted">{res.hindiSubheadline}</p>
                  <div className="space-y-2 text-sm text-foreground leading-relaxed bg-background rounded-xl p-4 border border-border/70">
                    {res.fullArticleBlocks.map((p, idx) => (
                      <p key={idx}>{p}</p>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-muted pt-1">
                    <div>
                      <strong>सुझाया गया चित्र विवरण:</strong> {res.suggestedImageDescription}
                    </div>
                    <div>
                      <strong>स्रोत श्रेय:</strong> {res.sourceAttribution} (
                      <a
                        href={res.originalSourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#0c306a] underline"
                      >
                        मूल लिंक
                      </a>
                      )
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>
        )}

        {/* TAB 8: AI SETTINGS */}
        {tab === "settings" && canAiSettings && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction("save-ai-cfg", async () => {
                await apiJson("/api/newsroom/settings", "PATCH", {
                  provider: cfgProvider,
                  modelName: cfgModel,
                  baseUrl: cfgBaseUrl || null,
                  temperature: cfgTemp,
                  maxTokens: cfgMaxTokens,
                  editorialInstructions: cfgInstructions,
                });
                setNotice({ type: "success", text: "AI प्रदाता सेटिंग्स सहेजी गईं।" });
              });
            }}
            className="rounded-2xl border border-border bg-surface p-5 space-y-4 max-w-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-lg font-bold text-foreground">
                AI प्रदाता व संपादकीय निर्देश सेटिंग्स
              </h2>
              {aiConfig && (
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    aiConfig.hasConfiguredEnvKey
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-red-100 text-red-800"
                  }`}
                >
                  {aiConfig.hasConfiguredEnvKey
                    ? "सर्वर API कुंजी कॉन्फ़िगर है"
                    : "सर्वर API कुंजी अनुपलब्ध"}
                </span>
              )}
            </div>

            <p className="text-xs text-muted">
              सुरक्षा नियम: API कुंजियाँ (जैसे <code>GEMINI_API_KEY</code>) सर्वर पर्यावरण चर तथा{" "}
              {hasPermission(currentRole, "api_pool:manage") ? (
                <Link href="/admin/api-manager" className="font-bold text-[#0c306a] underline">
                  Master Admin API Pool Manager
                </Link>
              ) : (
                "Master Admin API Pool Manager"
              )}{" "}
              में AES-256 एन्क्रिप्शन के साथ सुरक्षित रहती हैं।
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">AI प्रदाता</label>
                <select
                  value={cfgProvider}
                  onChange={(e) => setCfgProvider(e.target.value as AiProviderType)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                >
                  <option value="gemini">Google Gemini</option>
                  <option value="openai">OpenAI</option>
                  <option value="anthropic">Anthropic Claude</option>
                  <option value="custom_openai">Custom OpenAI-Compatible</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">मॉडल नाम</label>
                <input
                  required
                  value={cfgModel}
                  onChange={(e) => setCfgModel(e.target.value)}
                  placeholder="gemini-3.8-flash"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
                {cfgProvider === "gemini" && (
                  <p className="mt-1 text-[11px] text-muted">
                    अनुशंसित: <code>gemini-3.8-flash</code> या <code>gemini-3.5-flash-lite</code>
                  </p>
                )}
              </div>
            </div>

            {cfgProvider === "custom_openai" && (
              <div>
                <label className="block text-xs font-semibold mb-1">कस्टम Base URL</label>
                <input
                  value={cfgBaseUrl}
                  onChange={(e) => setCfgBaseUrl(e.target.value)}
                  placeholder="https://api.example.com/v1"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Temperature (0 - 1)</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={1}
                  value={cfgTemp}
                  onChange={(e) => setCfgTemp(Number(e.target.value))}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Max Output Tokens</label>
                <input
                  type="number"
                  min={400}
                  max={8000}
                  value={cfgMaxTokens}
                  onChange={(e) => setCfgMaxTokens(Number(e.target.value))}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">डिफ़ॉल्ट संपादकीय निर्देश</label>
              <textarea
                rows={3}
                value={cfgInstructions}
                onChange={(e) => setCfgInstructions(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={busyAction === "save-ai-cfg"}
              className="rounded-lg bg-[#0c306a] px-5 py-2 text-xs sm:text-sm font-bold text-white cursor-pointer"
            >
              सेटिंग्स सहेजें
            </button>
          </form>
        )}
      </div>
  );
}
