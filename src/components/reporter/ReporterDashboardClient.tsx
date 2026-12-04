"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cmsFetchJson } from "@/lib/admin/cms-api";
import { WORKFLOW_STATUS_LABELS } from "@/lib/admin/permissions";
import type { AuthenticatedUserDTO } from "@/lib/auth/types";
import { ArticleStatusBadge } from "@/components/admin/StatusBadge";
import { MP_DISTRICTS } from "@/data/categories";
import type { MediaItem } from "@/types/admin";
import type {
  ArticleWorkflowStatus,
  CategoryConfig,
  NewsArticle,
} from "@/types/news";

type FilterTab =
  | "all"
  | "draft"
  | "submitted"
  | "in_review"
  | "revision_requested"
  | "approved"
  | "rejected"
  | "published";

function makeSlug(text: string): string {
  const ascii = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 80);
  return ascii ? `${ascii}-${Date.now().toString(36)}` : `report-${Date.now().toString(36)}`;
}

function formatDateTimeHindi(iso?: string): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("hi-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16).replace("T", " ");
  }
}

export function ReporterDashboardClient({ user }: { user: AuthenticatedUserDTO }) {
  const router = useRouter();

  const [stories, setStories] = useState<NewsArticle[]>([]);
  const [categories, setCategories] = useState<CategoryConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<FilterTab>("all");

  // Form / Modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState<NewsArticle | null>(null);
  const [viewingArticle, setViewingArticle] = useState<NewsArticle | null>(null);

  const [title, setTitle] = useState("");
  const [subheadline, setSubheadline] = useState("");
  const [summary, setSummary] = useState("");
  const [contentText, setContentText] = useState("");
  const [categorySlug, setCategorySlug] = useState("madhya-pradesh");
  const [subcategory, setSubcategory] = useState("");
  const [district, setDistrict] = useState("भोपाल");
  const [location, setLocation] = useState("");
  const [imageUrl, setImageUrl] = useState("/images/news/lead-digital-india.svg");
  const [imageCaption, setImageCaption] = useState("");
  const [imageAttribution, setImageAttribution] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [supportingNotes, setSupportingNotes] = useState("");
  const [tagsText, setTagsText] = useState("");

  const [uploadingImage, setUploadingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  const fetchWorkspace = useCallback(async () => {
    const [myStories, catList] = await Promise.all([
      cmsFetchJson<NewsArticle[]>("/api/news?scope=cms&mine=1&limit=50"),
      cmsFetchJson<CategoryConfig[]>("/api/categories"),
    ]);
    const validCats = catList.filter(
      (c) => !["home", "videos", "photos", "epaper"].includes(c.slug),
    );
    return {
      myStories,
      validCats: validCats.length > 0 ? validCats : catList,
    };
  }, []);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const { myStories, validCats } = await fetchWorkspace();
      setStories(myStories);
      setCategories(validCats);
    } catch (err: unknown) {
      setLoadError(
        err instanceof Error ? err.message : "रिपोर्टर डेटा लोड करने में त्रुटि हुई।",
      );
    } finally {
      setLoading(false);
    }
  }, [fetchWorkspace]);

  useEffect(() => {
    let active = true;
    fetchWorkspace()
      .then(({ myStories, validCats }) => {
        if (!active) return;
        setStories(myStories);
        setCategories(validCats);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(
          err instanceof Error ? err.message : "रिपोर्टर डेटा लोड करने में त्रुटि हुई।",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchWorkspace]);

  const counts = useMemo(() => {
    const byStatus: Record<ArticleWorkflowStatus, number> = {
      draft: 0,
      submitted: 0,
      in_review: 0,
      approved: 0,
      scheduled: 0,
      published: 0,
      rejected: 0,
      revision_requested: 0,
      archived: 0,
    };
    for (const s of stories) {
      const st = s.status ?? "draft";
      byStatus[st] = (byStatus[st] ?? 0) + 1;
    }
    return byStatus;
  }, [stories]);

  const filteredStories = useMemo(() => {
    if (activeTab === "all") return stories;
    return stories.filter((s) => (s.status ?? "draft") === activeTab);
  }, [stories, activeTab]);

  function openNewStoryForm() {
    setEditingArticle(null);
    setTitle("");
    setSubheadline("");
    setSummary("");
    setContentText("");
    setCategorySlug(categories[0]?.slug ?? "madhya-pradesh");
    setSubcategory("");
    setDistrict("भोपाल");
    setLocation("");
    setImageUrl("/images/news/lead-digital-india.svg");
    setImageCaption("");
    setImageAttribution("");
    setSourceUrl("");
    setSupportingNotes("");
    setTagsText("");
    setFormError(null);
    setEditorOpen(true);
  }

  function openEditStoryForm(article: NewsArticle) {
    setEditingArticle(article);
    setTitle(article.title);
    setSubheadline(article.subheadline ?? "");
    setSummary(article.summary);
    setContentText(article.content.join("\n\n"));
    setCategorySlug(article.categorySlug);
    setSubcategory(article.subcategory ?? "");
    setDistrict(article.district ?? "");
    setLocation(article.location ?? "");
    setImageUrl(article.imageUrl);
    setImageCaption(article.imageCaption ?? "");
    setImageAttribution(article.imageAttribution ?? "");
    setSourceUrl(article.sourceUrl ?? "");
    setSupportingNotes(article.supportingNotes ?? "");
    setTagsText(article.tags.join(", "));
    setFormError(null);
    setEditorOpen(true);
  }

  async function handleImageUpload(file: File) {
    setUploadingImage(true);
    setFormError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("kind", "image");
      fd.append("altText", title.trim() || file.name);
      if (imageCaption.trim()) fd.append("caption", imageCaption.trim());
      if (imageAttribution.trim()) fd.append("attribution", imageAttribution.trim());

      const uploaded = await cmsFetchJson<MediaItem>("/api/media", {
        method: "POST",
        body: fd,
      });
      setImageUrl(uploaded.url);
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : "छवि अपलोड करने में त्रुटि हुई।",
      );
    } finally {
      setUploadingImage(false);
    }
  }

  async function handleSaveStory(submitForReview: boolean) {
    if (!title.trim() || title.trim().length < 8) {
      setFormError("कृपया कम से कम 8 अक्षरों का शीर्षक दर्ज करें।");
      return;
    }
    const paragraphs = contentText
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (paragraphs.length === 0) {
      setFormError("कृपया समाचार का पूरा विवरण (कम से कम एक अनुच्छेद) दर्ज करें।");
      return;
    }

    const derivedSummary =
      summary.trim().length >= 15
        ? summary.trim()
        : paragraphs[0].slice(0, 260);
    if (derivedSummary.length < 15) {
      setFormError("कृपया कम से कम 15 अक्षरों का संक्षिप्त सारांश या पहला अनुच्छेद लिखें।");
      return;
    }

    setSubmitting(true);
    setFormError(null);
    setBannerNotice(null);

    try {
      const payload = {
        title: title.trim(),
        slug: editingArticle ? editingArticle.slug : makeSlug(title.trim()),
        subheadline: subheadline.trim() || undefined,
        summary: derivedSummary,
        content: paragraphs,
        categorySlug,
        subcategory: subcategory.trim() || undefined,
        district: district.trim() || undefined,
        location: location.trim() || undefined,
        imageUrl: imageUrl.trim() || "/images/news/lead-digital-india.svg",
        imageAlt: title.trim(),
        imageCaption: imageCaption.trim() || undefined,
        imageAttribution: imageAttribution.trim() || undefined,
        sourceUrl: sourceUrl.trim() || undefined,
        supportingNotes: supportingNotes.trim() || undefined,
        author: user.name,
        tags: tagsText
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        sourceType: "editorial" as const,
      };

      let saved = editingArticle
        ? await cmsFetchJson<NewsArticle>(
            `/api/news/${encodeURIComponent(editingArticle.id)}`,
            { method: "PATCH", body: JSON.stringify(payload) },
          )
        : await cmsFetchJson<NewsArticle>("/api/news", {
            method: "POST",
            body: JSON.stringify(payload),
          });

      if (submitForReview) {
        saved = await cmsFetchJson<NewsArticle>(
          `/api/news/${encodeURIComponent(saved.id)}/submit`,
          { method: "POST", body: JSON.stringify({}) },
        );
        setBannerNotice(`रिपोर्ट “${saved.title}” संपादकीय समीक्षा हेतु प्रस्तुत कर दी गई है।`);
      } else {
        setBannerNotice(`रिपोर्ट “${saved.title}” ड्राफ्ट के रूप में सहेजी गई है।`);
      }

      setEditorOpen(false);
      await loadWorkspace();
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : "रिपोर्ट सहेजने में त्रुटि हुई।",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    router.push("/");
    router.refresh();
  }

  const tabs: Array<{ key: FilterTab; label: string; count: number }> = [
    { key: "all", label: "सभी रिपोर्ट्स", count: stories.length },
    { key: "draft", label: "मेरे ड्राफ्ट", count: counts.draft },
    { key: "submitted", label: "प्रस्तुत", count: counts.submitted },
    { key: "in_review", label: "समीक्षाधीन", count: counts.in_review },
    { key: "revision_requested", label: "संशोधन अनुरोध", count: counts.revision_requested },
    { key: "approved", label: "अनुमोदित", count: counts.approved },
    { key: "rejected", label: "अस्वीकृत", count: counts.rejected },
    { key: "published", label: "प्रकाशित (Read-Only)", count: counts.published },
  ];

  const activeCategoryObj = categories.find((c) => c.slug === categorySlug);

  return (
    <div className="min-h-dvh bg-background text-foreground">
      {/* Top Reporter Portal Bar */}
      <header className="bg-[#081c3d] text-white border-b border-[#16428a] sticky top-0 z-30">
        <div className="mx-auto max-w-7xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="rounded bg-white px-1.5 py-1 shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/brand/anmol-sandesh-logo.png"
                alt="अनमोल संदेश"
                className="h-7 w-auto object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="font-serif text-sm sm:text-base font-bold truncate">
                संवाददाता पोर्टल (Reporter Dashboard)
              </p>
              <p className="text-[11px] text-[#cddefc] truncate">
                {user.name} ({user.email})
                {user.assignedAdminName ? ` • पर्यवेक्षक: ${user.assignedAdminName}` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <Link
              href="/profile"
              className="rounded-lg border border-white/25 px-3 py-1.5 font-semibold hover:bg-white/10"
            >
              मेरा प्रोफ़ाइल
            </Link>
            <Link
              href="/"
              className="hidden sm:inline-flex rounded-lg border border-white/25 px-3 py-1.5 font-semibold hover:bg-white/10"
            >
              वेबसाइट देखें ↗
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg bg-[#e30900] px-3 py-1.5 font-bold text-white hover:opacity-95 cursor-pointer"
            >
              लॉगआउट
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 space-y-6">
        {/* Heading + New News Report Button */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
          <div>
            <h1 className="font-serif text-2xl font-bold text-foreground">
              रिपोर्टर कार्यक्षेत्र व स्टोरी सबमिशन
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-muted">
              नई खबर का ड्राफ्ट तैयार करें, संपादकीय टीम को समीक्षा हेतु भेजें और प्रत्येक चरण की स्थिति देखें।
              (प्रकाशन व अनुमोदन केवल अधिकृत संपादक/प्रशासक द्वारा ही किया जाता है।)
            </p>
          </div>
          <button
            type="button"
            onClick={openNewStoryForm}
            className="min-h-[42px] rounded-xl bg-[#e30900] px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 cursor-pointer"
          >
            + नई समाचार रिपोर्ट (New News Report)
          </button>
        </div>

        {bannerNotice && (
          <div
            role="status"
            className="rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs font-semibold text-emerald-800 dark:text-emerald-200"
          >
            {bannerNotice}
          </div>
        )}

        {loadError && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs font-semibold text-red-900 dark:text-red-200"
          >
            {loadError}
          </div>
        )}

        {/* KPI Overview */}
        <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {[
            { label: "ड्राफ्ट", value: counts.draft, tab: "draft" as FilterTab },
            { label: "प्रस्तुत", value: counts.submitted, tab: "submitted" as FilterTab },
            { label: "समीक्षाधीन", value: counts.in_review, tab: "in_review" as FilterTab },
            { label: "संशोधन अनुरोध", value: counts.revision_requested, tab: "revision_requested" as FilterTab },
            { label: "अनुमोदित", value: counts.approved, tab: "approved" as FilterTab },
            { label: "अस्वीकृत", value: counts.rejected, tab: "rejected" as FilterTab },
            { label: "प्रकाशित", value: counts.published, tab: "published" as FilterTab },
          ].map((kpi) => (
            <button
              key={kpi.label}
              type="button"
              onClick={() => setActiveTab(kpi.tab)}
              className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                activeTab === kpi.tab
                  ? "border-accent bg-accent-muted"
                  : "border-border bg-surface hover:border-accent/50"
              }`}
            >
              <p className="text-[11px] font-semibold text-muted">{kpi.label}</p>
              <p className="mt-1 font-serif text-2xl font-bold tabular-nums text-foreground">
                {kpi.value}
              </p>
            </button>
          ))}
        </section>

        {/* Status Tabs */}
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                activeTab === t.key
                  ? "bg-[#0c306a] text-white border-[#0c306a]"
                  : "bg-surface text-foreground border-border hover:border-accent"
              }`}
            >
              {t.label} ({t.count})
            </button>
          ))}
        </div>

        {/* Stories Queue */}
        {loading ? (
          <div className="rounded-2xl border border-border bg-surface p-10 text-center text-xs text-muted">
            आपकी समाचार रिपोर्ट्स लोड हो रही हैं...
          </div>
        ) : filteredStories.length === 0 ? (
          <div className="rounded-2xl border border-border bg-surface p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-foreground">
              इस श्रेणी में अभी कोई समाचार रिपोर्ट नहीं है।
            </p>
            <p className="text-xs text-muted">
              नई रिपोर्ट लिखने के लिए “+ नई समाचार रिपोर्ट” बटन पर क्लिक करें।
            </p>
            <button
              type="button"
              onClick={openNewStoryForm}
              className="rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              + नई रिपोर्ट शुरू करें
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredStories.map((story) => {
              const st = story.status ?? "draft";
              const canEdit = st === "draft" || st === "revision_requested";

              return (
                <article
                  key={story.id}
                  className="rounded-2xl border border-border bg-surface p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-2xs"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <ArticleStatusBadge status={st} />
                      <span className="text-[11px] text-muted">
                        अपडेट: {formatDateTimeHindi(story.updatedAt ?? story.publishedAt)}
                      </span>
                    </div>

                    <h2 className="font-serif text-lg font-bold text-foreground line-clamp-2">
                      {story.title}
                    </h2>
                    {story.subheadline && (
                      <p className="text-xs text-muted line-clamp-1">{story.subheadline}</p>
                    )}

                    <div className="flex flex-wrap gap-2 text-[11px] text-muted">
                      <span className="rounded bg-background border border-border px-2 py-0.5">
                        {story.categoryName}
                      </span>
                      {(story.district || story.location) && (
                        <span className="rounded bg-background border border-border px-2 py-0.5">
                          📍 {[story.location, story.district].filter(Boolean).join(", ")}
                        </span>
                      )}
                      {story.createdAt && (
                        <span>निर्मित: {formatDateTimeHindi(story.createdAt)}</span>
                      )}
                    </div>

                    {story.editorialFeedback && (
                      <div
                        role="note"
                        className={`rounded-xl border p-3 text-xs space-y-0.5 ${
                          st === "revision_requested" || st === "rejected"
                            ? "border-amber-300 bg-amber-50 text-amber-950 dark:bg-amber-950/30 dark:text-amber-200"
                            : "border-border bg-background text-muted"
                        }`}
                      >
                        <p className="font-bold">संपादकीय फ़ीडबैक (Editorial Feedback):</p>
                        <p>{story.editorialFeedback}</p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                    {canEdit ? (
                      <button
                        type="button"
                        onClick={() => openEditStoryForm(story)}
                        className="rounded-lg bg-[#0c306a] px-3.5 py-2 text-xs font-bold text-white hover:opacity-95 cursor-pointer"
                      >
                        {st === "revision_requested"
                          ? "संशोधन करें व पुनः भेजें"
                          : "ड्राफ्ट संपादित करें / भेजें"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setViewingArticle(story)}
                        className="rounded-lg border border-border px-3.5 py-2 text-xs font-semibold hover:border-accent cursor-pointer"
                      >
                        पूर्ण रिपोर्ट देखें (Read-Only)
                      </button>
                    )}

                    {st === "published" && (
                      <Link
                        href={`/news/${story.slug}`}
                        target="_blank"
                        className="text-xs font-bold text-accent hover:underline"
                      >
                        लाइव पढ़ें ↗
                      </Link>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Story Create / Edit Modal */}
      {editorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="समाचार रिपोर्ट फॉर्म"
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
        >
          <div className="w-full max-w-3xl max-h-[92dvh] overflow-y-auto rounded-2xl border border-border bg-surface p-5 sm:p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h2 className="font-serif text-xl font-bold text-foreground">
                  {editingArticle ? "समाचार रिपोर्ट संपादित करें" : "नई समाचार रिपोर्ट लिखें"}
                </h2>
                <p className="text-[11px] text-muted">
                  स्थिति: {WORKFLOW_STATUS_LABELS[editingArticle?.status ?? "draft"]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                बंद करें ✕
              </button>
            </div>

            {editingArticle?.editorialFeedback && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-950 dark:text-amber-200">
                <strong>संपादक का निर्देश:</strong> {editingArticle.editorialFeedback}
              </div>
            )}

            {formError && (
              <div role="alert" className="rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs font-semibold text-red-900 dark:text-red-200">
                {formError}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label htmlFor="rep-title" className="block text-xs font-semibold mb-1">
                  शीर्षक (Headline) <span className="text-accent">*</span>
                </label>
                <input
                  id="rep-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="स्पष्ट व तथ्यात्मक हिंदी शीर्षक लिखें..."
                  className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="rep-subheadline" className="block text-xs font-semibold mb-1">
                  उप-शीर्षक (Subheadline)
                </label>
                <input
                  id="rep-subheadline"
                  type="text"
                  value={subheadline}
                  onChange={(e) => setSubheadline(e.target.value)}
                  placeholder="मुख्य बिंदु की एक पंक्ति..."
                  className="w-full min-h-[38px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="rep-cat" className="block text-xs font-semibold mb-1">
                    श्रेणी (Category) <span className="text-accent">*</span>
                  </label>
                  <select
                    id="rep-cat"
                    value={categorySlug}
                    onChange={(e) => {
                      setCategorySlug(e.target.value);
                      setSubcategory("");
                    }}
                    className="w-full min-h-[38px] rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold"
                  >
                    {categories.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="rep-subcat" className="block text-xs font-semibold mb-1">
                    उप-श्रेणी (Subcategory)
                  </label>
                  <select
                    id="rep-subcat"
                    value={subcategory}
                    onChange={(e) => setSubcategory(e.target.value)}
                    className="w-full min-h-[38px] rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold"
                  >
                    <option value="">चुनें (वैकल्पिक)</option>
                    {activeCategoryObj?.subcategories?.map((sc) => (
                      <option key={sc.slug} value={sc.name}>
                        {sc.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="rep-district" className="block text-xs font-semibold mb-1">
                    जिला (District)
                  </label>
                  <select
                    id="rep-district"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full min-h-[38px] rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold"
                  >
                    <option value="">चुनें (वैकल्पिक)</option>
                    {MP_DISTRICTS.filter((d) => d !== "सभी जिले").map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="rep-location" className="block text-xs font-semibold mb-1">
                    स्थान / घटना स्थल (Location)
                  </label>
                  <input
                    id="rep-location"
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="उदा. एमपी नगर, भोपाल"
                    className="w-full min-h-[38px] rounded-lg border border-border bg-background px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="rep-source-url" className="block text-xs font-semibold mb-1">
                    स्रोत / संदर्भ URL (Source URL)
                  </label>
                  <input
                    id="rep-source-url"
                    type="url"
                    value={sourceUrl}
                    onChange={(e) => setSourceUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full min-h-[38px] rounded-lg border border-border bg-background px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="rep-summary" className="block text-xs font-semibold mb-1">
                  संक्षिप्त सारांश (Summary)
                </label>
                <textarea
                  id="rep-summary"
                  rows={2}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="2-3 पंक्तियों में समाचार का सार..."
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="rep-content" className="block text-xs font-semibold mb-1">
                  पूर्ण समाचार विवरण (Full News Content) <span className="text-accent">*</span>
                </label>
                <textarea
                  id="rep-content"
                  rows={8}
                  value={contentText}
                  onChange={(e) => setContentText(e.target.value)}
                  placeholder="अनुच्छेदों के बीच खाली पंक्ति छोड़कर पूर्ण समाचार लिखें..."
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm leading-relaxed"
                />
              </div>

              {/* Image upload + caption + credit */}
              <div className="rounded-xl border border-border bg-background p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-foreground">
                    संबंधित समाचार चित्र (Image Upload)
                  </p>
                  <label className="rounded-lg bg-[#0c306a] px-3 py-1.5 text-xs font-bold text-white cursor-pointer hover:opacity-95">
                    {uploadingImage ? "अपलोड हो रहा है..." : "चित्र अपलोड करें (JPG/PNG/WebP)"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      disabled={uploadingImage}
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleImageUpload(file);
                      }}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                  <div className="rounded-lg border border-border bg-surface overflow-hidden aspect-video">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imageUrl}
                      alt={title || "समाचार चित्र पूर्वावलोकन"}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="sm:col-span-2 grid grid-cols-1 gap-2">
                    <input
                      type="text"
                      value={imageCaption}
                      onChange={(e) => setImageCaption(e.target.value)}
                      placeholder="चित्र कैप्शन (Image Caption)"
                      className="w-full min-h-[36px] rounded-lg border border-border bg-surface px-3 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={imageAttribution}
                      onChange={(e) => setImageAttribution(e.target.value)}
                      placeholder="चित्र श्रेय / क्रेडिट (उदा. अनमोल संदेश ब्यूरो)"
                      className="w-full min-h-[36px] rounded-lg border border-border bg-surface px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="rep-notes" className="block text-xs font-semibold mb-1">
                  संपादक हेतु सहायक टिप्पणी (Optional Supporting Notes)
                </label>
                <textarea
                  id="rep-notes"
                  rows={2}
                  value={supportingNotes}
                  onChange={(e) => setSupportingNotes(e.target.value)}
                  placeholder="तथ्य सत्यापन, बाइट्स या संपादक के लिए विशेष नोट..."
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label htmlFor="rep-tags" className="block text-xs font-semibold mb-1">
                  टैग्स (कॉमा से अलग करें)
                </label>
                <input
                  id="rep-tags"
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="भोपाल, मध्य प्रदेश, शिक्षा"
                  className="w-full min-h-[36px] rounded-lg border border-border bg-background px-3 py-1.5 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-border pt-4">
              <button
                type="button"
                disabled={submitting || uploadingImage}
                onClick={() => void handleSaveStory(false)}
                className="min-h-[40px] rounded-lg border border-border bg-background px-4 py-2 text-xs font-bold hover:border-accent cursor-pointer disabled:opacity-50"
              >
                ड्राफ्ट सहेजें (Save Draft)
              </button>
              <button
                type="button"
                disabled={submitting || uploadingImage}
                onClick={() => void handleSaveStory(true)}
                className="min-h-[40px] rounded-lg bg-[#e30900] px-5 py-2 text-xs font-bold text-white hover:opacity-95 cursor-pointer disabled:opacity-50"
              >
                {submitting ? "प्रस्तुत हो रहा है..." : "समीक्षा हेतु भेजें (Submit for Review)"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Read-Only Detail Viewer for Submitted / Approved / Rejected / Published */}
      {viewingArticle && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="रिपोर्ट विवरण"
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto rounded-2xl border border-border bg-surface p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
              <div className="space-y-1">
                <ArticleStatusBadge status={viewingArticle.status ?? "submitted"} />
                <h2 className="font-serif text-xl font-bold text-foreground">
                  {viewingArticle.title}
                </h2>
                {viewingArticle.subheadline && (
                  <p className="text-xs text-muted">{viewingArticle.subheadline}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setViewingArticle(null)}
                className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                बंद करें ✕
              </button>
            </div>

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={viewingArticle.imageUrl}
              alt={viewingArticle.imageAlt}
              className="w-full max-h-60 object-cover rounded-xl border border-border"
            />

            {viewingArticle.editorialFeedback && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-950 dark:text-amber-200">
                <strong>संपादकीय फ़ीडबैक:</strong> {viewingArticle.editorialFeedback}
              </div>
            )}

            <div className="space-y-2 text-sm leading-relaxed text-foreground">
              {viewingArticle.content.map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
