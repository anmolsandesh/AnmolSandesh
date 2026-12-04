"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cmsFetchJson } from "@/lib/admin/cms-api";
import { useAdmin } from "@/lib/admin/admin-context";
import {
  canTransitionArticleStatus,
  hasPermission,
  WORKFLOW_STATUS_LABELS,
} from "@/lib/admin/permissions";
import { ArticleStatusBadge } from "@/components/admin/StatusBadge";
import { ArticleMediaSection } from "@/components/admin/ArticleMediaSection";
import { ArticleSocialEmbeds } from "@/components/news/ArticleSocialEmbeds";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import {
  buildChatGptCopyPrompt,
  parseStructuredArticlePaste,
} from "@/lib/newsroom/smart-paste-parser";
import type { ArticleWorkflowStatus, NewsArticle, SocialEmbedItem } from "@/types/news";

interface ArticleEditorFormProps {
  mode: "create" | "edit";
  articleId?: string;
}

function getDefaultIstDateTimeLocal(): string {
  const ist = new Date(Date.now() + 330 * 60 * 1000);
  return ist.toISOString().slice(0, 16);
}

function makeSlug(text: string): string {
  const ascii = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
  return ascii || `news-draft-${Date.now()}`;
}

export function ArticleEditorForm({ mode, articleId }: ArticleEditorFormProps) {
  const { articles, isLoadingCms } = useAdmin();

  const contextExisting = useMemo(
    () => (articleId ? articles.find((a) => a.id === articleId) : undefined),
    [articles, articleId],
  );
  const [fetchedResult, setFetchedResult] = useState<{
    id: string;
    article: NewsArticle | null;
  } | null>(null);

  const needsDirectFetch = Boolean(
    mode === "edit" && articleId && !contextExisting,
  );
  const resolvedDirectForId =
    fetchedResult && fetchedResult.id === articleId ? fetchedResult : null;

  useEffect(() => {
    if (!needsDirectFetch || !articleId) return;
    let active = true;
    cmsFetchJson<NewsArticle>(`/api/news/${encodeURIComponent(articleId)}`)
      .then((item) => {
        if (!active) return;
        setFetchedResult({ id: articleId, article: item });
      })
      .catch(() => {
        if (!active) return;
        setFetchedResult({ id: articleId, article: null });
      });
    return () => {
      active = false;
    };
  }, [needsDirectFetch, articleId]);

  const existing = contextExisting ?? resolvedDirectForId?.article ?? undefined;

  if (mode === "edit" && !existing) {
    const stillFetching = Boolean(
      articleId && (!resolvedDirectForId || isLoadingCms),
    );
    if (stillFetching) {
      return (
        <div className="rounded-xl border border-border bg-surface p-8 text-center space-y-2">
          <p className="font-serif text-lg font-bold text-foreground">
            संपादक लोड हो रहा है...
          </p>
          <p className="text-xs text-muted">
            अनमोल संदेश एडिटेबल फ़ॉर्मेट में लेख तैयार किया जा रहा है।
          </p>
        </div>
      );
    }

    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center space-y-3">
        <h1 className="font-serif text-xl font-bold">लेख नहीं मिला</h1>
        <p className="text-sm text-muted">
          यह समाचार लेख उपलब्ध नहीं है या इसे हटाया जा चुका है।
        </p>
        <Link
          href="/admin/news"
          className="inline-flex rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white"
        >
          समाचार सूची पर लौटें
        </Link>
      </div>
    );
  }

  return (
    <ArticleEditorInner
      key={existing?.id ?? "create"}
      mode={mode}
      existing={existing}
    />
  );
}

function ArticleEditorInner({
  mode,
  existing,
}: {
  mode: "create" | "edit";
  existing?: NewsArticle;
}) {
  const router = useRouter();
  const {
    activeRole,
    activeUser,
    categories,
    mediaItems,
    saveArticle,
    transitionArticleStatus,
    deleteArticle,
    uploadMediaFile,
  } = useAdmin();
  const isMasterAdmin = activeRole === "super_admin";

  const defaultCat = categories[0]?.slug ?? "desh";

  const [title, setTitle] = useState(existing?.title ?? "");
  const [slug, setSlug] = useState(existing?.slug ?? "");
  const [subheadline, setSubheadline] = useState(existing?.subheadline ?? "");
  const [summary, setSummary] = useState(existing?.summary ?? "");
  const [bodyText, setBodyText] = useState(
    existing?.content.join("\n\n") ?? "",
  );
  const [categorySlug, setCategorySlug] = useState(
    existing?.categorySlug ?? defaultCat,
  );
  const [subcategory, setSubcategory] = useState(existing?.subcategory ?? "");
  const [district, setDistrict] = useState(existing?.district ?? "");
  const [location, setLocation] = useState(existing?.location ?? "");
  const [supportingNotes, setSupportingNotes] = useState(
    existing?.supportingNotes ?? "",
  );
  const [tagsText, setTagsText] = useState(existing?.tags.join(", ") ?? "");
  const [imageUrl, setImageUrl] = useState(
    existing?.imageUrl ?? "/images/news/lead-digital-india.svg",
  );
  const [additionalImages, setAdditionalImages] = useState<string[]>(
    existing?.additionalImages ?? [],
  );
  const [socialEmbeds, setSocialEmbeds] = useState<SocialEmbedItem[]>(
    existing?.socialEmbeds ?? [],
  );
  const [imageAlt, setImageAlt] = useState(existing?.imageAlt ?? "");
  const [imageCaption, setImageCaption] = useState(existing?.imageCaption ?? "");
  const [imageAttribution, setImageAttribution] = useState(
    existing?.imageAttribution ?? "",
  );
  const [author, setAuthor] = useState(existing?.author ?? activeUser.name);
  const [sourceAttribution, setSourceAttribution] = useState(
    existing?.sourceAttribution ?? "",
  );
  const [sourceUrl, setSourceUrl] = useState(existing?.sourceUrl ?? "");
  const [seoTitle, setSeoTitle] = useState(existing?.seoTitle ?? "");
  const [seoDescription, setSeoDescription] = useState(
    existing?.seoDescription ?? "",
  );
  const [publishedAt, setPublishedAt] = useState(
    existing?.publishedAt.slice(0, 16) ?? getDefaultIstDateTimeLocal(),
  );
  const [status, setStatus] = useState<ArticleWorkflowStatus>(
    existing?.status ?? "draft",
  );
  const [showPreview, setShowPreview] = useState(false);
  const [saveNotice, setSaveNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [rewritingAi, setRewritingAi] = useState(false);
  const [rewriteInstructions, setRewriteInstructions] = useState("");
  const [showSmartPaste, setShowSmartPaste] = useState(false);
  const [smartPasteInput, setSmartPasteInput] = useState("");
  const [copiedScriptNotice, setCopiedScriptNotice] = useState(false);
  const [formError, setFormError] = useState("");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [dialogAction, setDialogAction] = useState<{
    targetStatus: ArticleWorkflowStatus;
    title: string;
    description: string;
    requireFeedback?: boolean;
    destructive?: boolean;
  } | null>(null);

  const canCreateOrEdit =
    mode === "create"
      ? hasPermission(activeRole, "news:create")
      : hasPermission(activeRole, "news:edit_any") ||
        hasPermission(activeRole, "news:edit_own");

  const activeCategoryObj = categories.find((c) => c.slug === categorySlug);
  const canRewriteAi =
    canCreateOrEdit && hasPermission(activeRole, "newsroom:generate");

  async function handleAiRewriteForPlatform() {
    setFormError("");
    setSaveNotice("");
    setRewritingAi(true);
    try {
      const res = await fetch("/api/newsroom/rewrite-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          summary,
          content: bodyText,
          supportingNotes,
          sourceUrl: sourceUrl || undefined,
          sourceName: "अनमोल संदेश डेस्क",
          categorySlug,
          categoryName: activeCategoryObj?.name ?? categorySlug,
          editorialInstructions: rewriteInstructions.trim() || undefined,
        }),
      });
      const rawText = await res.text();
      let json: Record<string, unknown>;
      try {
        json = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        throw new Error(
          `सर्वर या प्रॉक्सी समय-सीमा समाप्त हुई (HTTP ${res.status})। कृपया पुनः प्रयास करें या नीचे ChatGPT स्मार्ट पेस्ट का उपयोग करें।`,
        );
      }
      if (!res.ok || !json.ok) {
        const errObj = json.error as { message?: string } | undefined;
        throw new Error(errObj?.message ?? `AI रीराइट विफल रहा (HTTP ${res.status})।`);
      }
      const dataObj = json.data as {
        rewritten: {
          hindiHeadline: string;
          hindiSubheadline: string;
          shortSummary: string;
          fullArticleBlocks: string[];
          seoTitle: string;
          seoDescription: string;
          suggestedTags: string[];
          suggestedLocation: string | null;
          imageCaption: string;
        };
        usedKeyLabel?: string;
      };
      const r = dataObj.rewritten;
      setTitle(r.hindiHeadline);
      setSubheadline(r.hindiSubheadline);
      setSummary(r.shortSummary);
      setBodyText(Array.isArray(r.fullArticleBlocks) ? r.fullArticleBlocks.join("\n\n") : bodyText);
      setSeoTitle(r.seoTitle);
      setSeoDescription(r.seoDescription);
      if (Array.isArray(r.suggestedTags) && r.suggestedTags.length > 0) {
        setTagsText(r.suggestedTags.join(", "));
      }
      if (r.suggestedLocation) {
        setLocation(r.suggestedLocation);
      }
      if (r.imageCaption) {
        setImageCaption(r.imageCaption);
      }
      setSourceAttribution("");
      setImageAttribution("");
      if (!author.trim()) {
        setAuthor("अनमोल संदेश डेस्क");
      }
      setSaveNotice(
        `अनमोल संदेश शैली में नया लेख तैयार (${dataObj.usedKeyLabel ?? "Gemini API Pool"})! कृपया जाँचें और सहेजें या प्रकाशित करें।`,
      );
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : "AI रीराइट करने में समस्या हुई।",
      );
    } finally {
      setRewritingAi(false);
    }
  }

  function handleCopyChatGptScript() {
    const prompt = buildChatGptCopyPrompt({
      title,
      summary,
      bodyText,
      supportingNotes,
      categoryName: activeCategoryObj?.name ?? categorySlug,
    });
    void navigator.clipboard.writeText(prompt);
    setCopiedScriptNotice(true);
    setTimeout(() => setCopiedScriptNotice(false), 3000);
  }

  function handleApplySmartPaste() {
    setFormError("");
    setSaveNotice("");
    const parsed = parseStructuredArticlePaste(smartPasteInput);
    if (!parsed.title && parsed.bodyParagraphs.length === 0) {
      setFormError("कृपया पहले तैयार किया गया पूरा लेख नीचे स्मार्ट न्यूज़ रूम बॉक्स में पेस्ट करें।");
      return;
    }
    if (parsed.title) setTitle(parsed.title);
    if (parsed.subheadline) setSubheadline(parsed.subheadline);
    if (parsed.summary) setSummary(parsed.summary);
    if (parsed.bodyParagraphs.length > 0) {
      setBodyText(parsed.bodyParagraphs.join("\n\n"));
    }
    if (parsed.tags.length > 0) setTagsText(parsed.tags.join(", "));
    if (parsed.location) setLocation(parsed.location);
    if (parsed.seoTitle) setSeoTitle(parsed.seoTitle);
    if (parsed.seoDescription) setSeoDescription(parsed.seoDescription);
    setSourceAttribution("");
    setImageAttribution("");
    if (!author.trim()) {
      setAuthor("अनमोल संदेश डेस्क");
    }
    setShowSmartPaste(false);
    setSaveNotice(
      "स्मार्ट पेस्ट सफल! शीर्षक, उपशीर्षक, सारांश, पूर्ण लेख और टैग सभी कॉलम में भर दिए गए हैं।",
    );
  }

  async function persistWithStatus(nextStatus: ArticleWorkflowStatus, feedback?: string) {
    if (!title.trim() || !summary.trim()) {
      setFormError("कृपया हिंदी शीर्षक और समाचार सारांश दर्ज करें।");
      return;
    }
    setFormError("");
    setSaveNotice("");
    setSaving(true);

    const paragraphs = bodyText
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    const cleanedAdditionalImages = additionalImages
      .map((u) => u.trim())
      .filter(Boolean);
    const tags = tagsText
      .split(/[,،|\n]+/)
      .flatMap((part) => (part.includes("#") ? part.trim().split(/\s+/) : [part]))
      .map((t) => t.replace(/^#+/, "").trim())
      .filter(Boolean);

    const resolvedId = existing?.id ?? `art-${Date.now()}`;
    const resolvedSlug = slug.trim() || makeSlug(title);
    const resolvedAuthor = author.trim() || activeUser.name;

    const payload: NewsArticle = {
      id: resolvedId,
      slug: resolvedSlug,
      title: title.trim(),
      subheadline: subheadline.trim() || undefined,
      summary: summary.trim(),
      content: paragraphs.length > 0 ? paragraphs : [summary.trim()],
      categorySlug,
      categoryName: activeCategoryObj?.name ?? categorySlug,
      subcategory: subcategory.trim() || undefined,
      district: district.trim() || undefined,
      location: location.trim() || undefined,
      imageUrl: imageUrl.trim() || "/images/news/lead-digital-india.svg",
      imageAlt: imageAlt.trim() || title.trim(),
      imageCaption: imageCaption.trim() || undefined,
      imageAttribution: imageAttribution.trim() || undefined,
      additionalImages: cleanedAdditionalImages.length > 0 ? cleanedAdditionalImages : [],
      socialEmbeds,
      publishedAt: publishedAt ? `${publishedAt}:00+05:30` : new Date().toISOString(),
      updatedAt: existing ? new Date().toISOString() : undefined,
      publishedTimeLabel: existing?.publishedTimeLabel ?? "अभी सहेजा गया",
      author: resolvedAuthor,
      sourceAttribution: sourceAttribution.trim() || undefined,
      sourceUrl: sourceUrl.trim() || undefined,
      supportingNotes: supportingNotes.trim() || undefined,
      seoTitle: seoTitle.trim() || title.trim(),
      seoDescription: seoDescription.trim() || summary.trim(),
      status: nextStatus,
      editorialFeedback: feedback ?? existing?.editorialFeedback,
      readTimeMinutes: Math.max(1, Math.ceil((paragraphs.join(" ").length || 200) / 500)),
      isSample: existing?.isSample ?? false,
      sourceType: existing?.sourceType ?? "editorial",
      tags: tags.length > 0 ? tags : [activeCategoryObj?.name ?? "समाचार"],
    };

    try {
      let saved = await saveArticle(payload, mode === "create");
      if (nextStatus !== (saved.status ?? "draft")) {
        saved = await transitionArticleStatus(saved.id, nextStatus, feedback);
      }
      setStatus(saved.status ?? nextStatus);
      setSaveNotice(
        `लेख “${WORKFLOW_STATUS_LABELS[saved.status ?? nextStatus]}” स्थिति में सहेजा गया।`,
      );
      if (mode === "create") {
        router.push(`/admin/news/${saved.id}/edit`);
      }
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : "लेख सहेजने में त्रुटि हुई।",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <h1 className="font-serif text-xl sm:text-2xl font-bold text-foreground">
              {mode === "create" ? "नया समाचार लेख लिखें" : "समाचार लेख संपादित करें"}
            </h1>
            <ArticleStatusBadge status={status} />
          </div>
          <p className="text-xs text-muted">
            कार्यप्रवाह: Draft → Submitted → In Review → Approved → Published
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPreview((p) => !p)}
            aria-pressed={showPreview}
            className="min-h-[38px] rounded-lg border border-border bg-surface px-3.5 py-1.5 text-xs font-semibold text-foreground hover:border-accent cursor-pointer"
          >
            {showPreview ? "संपादक पर लौटें" : "प्रीव्यू देखें"}
          </button>
          <Link
            href="/admin/news"
            className="min-h-[38px] inline-flex items-center rounded-lg border border-border bg-background px-3.5 py-1.5 text-xs font-semibold text-foreground hover:border-accent"
          >
            ← समाचार सूची
          </Link>
        </div>
      </div>

      {existing?.editorialFeedback && (
        <div
          role="note"
          className="rounded-xl border border-orange-300 bg-orange-50/70 dark:bg-orange-950/30 dark:border-orange-800 p-4 text-xs sm:text-sm"
        >
          <strong className="text-orange-900 dark:text-orange-200">संपादकीय टिप्पणी:</strong>{" "}
          {existing.editorialFeedback}
        </div>
      )}

      {!canCreateOrEdit && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/40 p-4 text-xs sm:text-sm text-red-900 dark:text-red-200"
        >
          आपकी वर्तमान सत्यापित भूमिका के पास इस लेख को संपादित करने की अनुमति नहीं है। कृपया
          अधिकृत संपादक खाते से लॉगिन करें।
        </div>
      )}

      {formError && (
        <p role="alert" className="rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700">
          {formError}
        </p>
      )}

      {saveNotice && (
        <p role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
          {saveNotice}
        </p>
      )}

      {showPreview ? (
        <article className="rounded-2xl border border-border bg-surface p-6 max-w-4xl space-y-4">
          <span className="inline-block rounded bg-accent px-2.5 py-1 text-xs font-bold text-white">
            {activeCategoryObj?.name ?? categorySlug}
          </span>
          <h2 className="font-serif text-2xl sm:text-3xl font-bold text-foreground">
            {title || "शीर्षक पूर्वावलोकन"}
          </h2>
          {subheadline && <p className="text-base text-muted">{subheadline}</p>}
          <p className="text-xs text-muted border-y border-border py-2">
            लेखक: {author || activeUser.name} • प्रकाशन तिथि: {publishedAt}
          </p>
          <div className="aspect-video max-w-2xl rounded-xl overflow-hidden border border-border">
            <Image
              src={imageUrl || "/images/news/lead-digital-india.svg"}
              alt={imageAlt || title || "प्रीव्यू"}
              width={800}
              height={450}
              className="w-full h-full object-cover"
            />
          </div>
          {imageCaption && <p className="text-xs text-muted">{imageCaption}</p>}
          <p className="font-semibold text-foreground">{summary}</p>
          <div className="space-y-3 text-sm leading-7 text-foreground">
            {bodyText.split(/\n{2,}/).filter(Boolean).map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
          {additionalImages.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              {additionalImages.map((src, i) => (
                <div key={`${src}-${i}`} className="aspect-video rounded-xl overflow-hidden border border-border">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={`अतिरिक्त चित्र ${i + 1}`} className="w-full h-full object-cover" />
                </div>
              ))}
            </div>
          )}
          <ArticleSocialEmbeds embeds={socialEmbeds} />
        </article>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            persistWithStatus(status);
          }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          {/* Main Content Fields */}
          <div className="lg:col-span-8 space-y-5 rounded-2xl border border-border bg-surface p-5">
            {canRewriteAi && (
              <div className="rounded-xl border border-[#cddefc] bg-[#eef4ff]/60 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#0c306a]">
                      अनमोल संदेश AI रीराइट सहायक (API Pool युक्त)
                    </p>
                    <p className="text-[11px] text-muted">
                      मौजूदा सामग्री को सक्रिय Gemini API पूल से अनमोल संदेश के हिंदी प्रारूप में पुनः लिखें।
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setShowSmartPaste((prev) => !prev)}
                      className="rounded-lg border border-[#0c306a] bg-white px-3 py-1.5 text-xs font-bold text-[#0c306a] hover:bg-[#eef4ff] cursor-pointer"
                    >
                      {showSmartPaste ? "स्मार्ट न्यूज़ रूम बॉक्स बंद करें" : "📋 स्मार्ट न्यूज़ रूम बॉक्स"}
                    </button>
                    <button
                      type="button"
                      disabled={rewritingAi || saving}
                      onClick={() => void handleAiRewriteForPlatform()}
                      className="rounded-lg bg-[#0c306a] px-3.5 py-1.5 text-xs font-bold text-white hover:opacity-95 disabled:opacity-60 cursor-pointer"
                    >
                      {rewritingAi ? "AI रीराइट कर रहा है..." : "AI से रीराइट करें"}
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  value={rewriteInstructions}
                  onChange={(e) => setRewriteInstructions(e.target.value)}
                  placeholder="वैकल्पिक निर्देश (जैसे: स्थानीय पाठकों के लिए सरल बिंदुओं में लिखें)"
                  className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-foreground"
                />

                {showSmartPaste && (
                  <div className="rounded-xl border border-[#cddefc] bg-white p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#0c306a]">
                        स्मार्ट न्यूज़ रूम बॉक्स (एक-क्लिक सिंगल-पेस्ट आयात)
                      </p>
                      <button
                        type="button"
                        onClick={handleCopyChatGptScript}
                        className="rounded-lg border border-[#0c306a] bg-[#eef4ff] px-3 py-1 text-[11px] font-bold text-[#0c306a] cursor-pointer"
                      >
                        {copiedScriptNotice
                          ? "रॉ स्क्रिप्ट व प्रॉम्प्ट कॉपी हुआ ✓"
                          : "1. रॉ स्क्रिप्ट + संपादकीय प्रॉम्प्ट कॉपी करें"}
                      </button>
                    </div>
                    <p className="text-[11px] text-muted">
                      पूरी खबर (शीर्षक, उपशीर्षक, सारांश, पूर्ण लेख व अंतिम टैग्स/हैशटैग्स सहित) एक साथ यहाँ पेस्ट करें और &ldquo;सभी कॉलम में भरें&rdquo; दबाएँ।
                    </p>
                    <textarea
                      rows={6}
                      value={smartPasteInput}
                      onChange={(e) => setSmartPasteInput(e.target.value)}
                      placeholder={"शीर्षक: ...\nउपशीर्षक: ...\nसारांश: ...\nलेख:\nपहला अनुच्छेद...\n\nदूसरा अनुच्छेद...\nटैग्स: ..."}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground leading-relaxed"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={handleApplySmartPaste}
                        className="rounded-lg bg-[#e30900] px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        2. सभी कॉलम में भरें (Auto-Fill) →
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div>
              <label htmlFor="art-title" className="block text-xs font-semibold text-foreground mb-1">
                हिंदी शीर्षक (Headline) <span className="text-accent">*</span>
              </label>
              <input
                id="art-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="प्रमुख समाचार शीर्षक लिखें..."
                className="w-full min-h-[42px] rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>

            <div>
              <label htmlFor="art-subheadline" className="block text-xs font-semibold text-foreground mb-1">
                उपशीर्षक (Subheadline)
              </label>
              <input
                id="art-subheadline"
                type="text"
                value={subheadline}
                onChange={(e) => setSubheadline(e.target.value)}
                placeholder="संक्षिप्त उपशीर्षक..."
                className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>

            <div>
              <label htmlFor="art-summary" className="block text-xs font-semibold text-foreground mb-1">
                सारांश (Article Summary) <span className="text-accent">*</span>
              </label>
              <textarea
                id="art-summary"
                rows={3}
                required
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="समाचार का मुख्य सार..."
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>

            <div>
              <label htmlFor="art-body" className="block text-xs font-semibold text-foreground mb-1">
                पूर्ण समाचार विवरण (Article Body — अनुच्छेदों के लिए खाली पंक्ति छोड़ें)
              </label>
              <textarea
                id="art-body"
                rows={8}
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
                placeholder="पूरा लेख यहाँ लिखें..."
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground leading-7"
              />
            </div>

            {/* Media, Visual Thumbnail Box, Thumbnail Maker & Additional Photos */}
            <ArticleMediaSection
              headline={title}
              categoryName={activeCategoryObj?.name ?? categorySlug}
              imageUrl={imageUrl}
              onChangeImageUrl={setImageUrl}
              imageAlt={imageAlt}
              onChangeImageAlt={setImageAlt}
              imageCaption={imageCaption}
              onChangeImageCaption={setImageCaption}
              imageAttribution={imageAttribution}
              onChangeImageAttribution={setImageAttribution}
              additionalImages={additionalImages}
              onChangeAdditionalImages={setAdditionalImages}
              socialEmbeds={socialEmbeds}
              onChangeSocialEmbeds={setSocialEmbeds}
              mediaItems={mediaItems}
              onUploadMedia={uploadMediaFile}
            />

            {/* Optional Editorial Source Metadata */}
            <fieldset className="border-t border-border pt-4 space-y-3">
              <legend className="text-xs font-bold text-muted">
                स्रोत संदर्भ (वैकल्पिक — अनमोल संदेश लेख पर बाहरी चैनल नाम न लिखें)
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="art-src-attr" className="block text-xs font-semibold mb-1">
                    स्रोत एट्रिब्यूशन (वैकल्पिक)
                  </label>
                  <input
                    id="art-src-attr"
                    type="text"
                    value={sourceAttribution}
                    onChange={(e) => setSourceAttribution(e.target.value)}
                    placeholder="खाली छोड़ें (अनमोल संदेश डेस्क)"
                    className="w-full min-h-[38px] rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground"
                  />
                </div>
                <div>
                  <label htmlFor="art-src-url" className="block text-xs font-semibold mb-1">
                    आंतरिक संदर्भ URL (वैकल्पिक)
                  </label>
                  <input
                    id="art-src-url"
                    type="url"
                    value={sourceUrl}
                    onChange={(e) => setSourceUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full min-h-[38px] rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground"
                  />
                </div>
              </div>
            </fieldset>

            {/* SEO Fields */}
            <fieldset className="border-t border-border pt-4 space-y-3">
              <legend className="text-sm font-bold text-foreground">SEO मेटाडेटा</legend>
              <div>
                <label htmlFor="art-seo-title" className="block text-xs font-semibold mb-1">
                  SEO शीर्षक
                </label>
                <input
                  id="art-seo-title"
                  type="text"
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
                />
              </div>
              <div>
                <label htmlFor="art-seo-desc" className="block text-xs font-semibold mb-1">
                  SEO विवरण (Meta Description)
                </label>
                <textarea
                  id="art-seo-desc"
                  rows={2}
                  value={seoDescription}
                  onChange={(e) => setSeoDescription(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
                />
              </div>
            </fieldset>
          </div>

          {/* Right Column: Taxonomy, Author & Workflow Controls */}
          <div className="lg:col-span-4 space-y-5">
            <div className="rounded-2xl border border-border bg-surface p-5 space-y-4">
              <h2 className="font-serif text-base font-bold text-foreground border-b border-border pb-2">
                प्रकाशन और कार्यप्रवाह
              </h2>

              <div>
                <label htmlFor="art-status" className="block text-xs font-semibold mb-1">
                  स्थिति (Status)
                </label>
                <select
                  id="art-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ArticleWorkflowStatus)}
                  className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground"
                >
                  {(Object.keys(WORKFLOW_STATUS_LABELS) as ArticleWorkflowStatus[])
                    .filter((st) =>
                      isMasterAdmin ? st !== "submitted" && st !== "approved" : true,
                    )
                    .map((st) => (
                      <option
                        key={st}
                        value={st}
                        disabled={!canTransitionArticleStatus(activeRole, status, st)}
                      >
                        {WORKFLOW_STATUS_LABELS[st]}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label htmlFor="art-pub-date" className="block text-xs font-semibold mb-1">
                  प्रकाशन तिथि व समय
                </label>
                <input
                  id="art-pub-date"
                  type="datetime-local"
                  value={publishedAt}
                  onChange={(e) => setPublishedAt(e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>

              <div className="space-y-2 pt-2">
                {canCreateOrEdit && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void persistWithStatus("draft")}
                    className="w-full min-h-[38px] rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold hover:border-accent cursor-pointer disabled:opacity-50"
                  >
                    {saving ? "सहेजा जा रहा..." : "ड्राफ्ट के रूप में सहेजें"}
                  </button>
                )}

                {!isMasterAdmin && canTransitionArticleStatus(activeRole, status, "submitted") && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void persistWithStatus("submitted")}
                    className="w-full min-h-[38px] rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer disabled:opacity-50"
                  >
                    अनुमोदन हेतु प्रस्तुत करें (Submit)
                  </button>
                )}

                {!isMasterAdmin && canTransitionArticleStatus(activeRole, status, "approved") && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void persistWithStatus("approved")}
                    className="w-full min-h-[38px] rounded-lg bg-teal-700 px-3 py-2 text-xs font-bold text-white hover:bg-teal-800 cursor-pointer disabled:opacity-50"
                  >
                    अनुमोदित करें (Approve)
                  </button>
                )}

                {canTransitionArticleStatus(activeRole, status, "published") && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void persistWithStatus("published")}
                    className="w-full min-h-[40px] rounded-lg bg-accent px-3 py-2 text-xs font-bold text-white hover:opacity-95 cursor-pointer disabled:opacity-50"
                  >
                    प्रकाशित करें (Publish)
                  </button>
                )}

                {existing && canTransitionArticleStatus(activeRole, status, "revision_requested") && (
                  <button
                    type="button"
                    onClick={() =>
                      setDialogAction({
                        targetStatus: "revision_requested",
                        title: "संशोधन हेतु लौटाएं",
                        description: "लेखक के लिए स्पष्ट संपादकीय टिप्पणी लिखें।",
                        requireFeedback: true,
                      })
                    }
                    className="w-full min-h-[38px] rounded-lg border border-orange-400 text-orange-700 dark:text-orange-300 px-3 py-2 text-xs font-semibold cursor-pointer"
                  >
                    संशोधन हेतु लौटाएं
                  </button>
                )}

                {existing && canTransitionArticleStatus(activeRole, status, "rejected") && (
                  <button
                    type="button"
                    onClick={() =>
                      setDialogAction({
                        targetStatus: "rejected",
                        title: "लेख अस्वीकृत करें",
                        description: "अस्वीकृति का कारण दर्ज करें।",
                        requireFeedback: true,
                        destructive: true,
                      })
                    }
                    className="w-full min-h-[38px] rounded-lg border border-red-400 text-red-700 dark:text-red-300 px-3 py-2 text-xs font-semibold cursor-pointer"
                  >
                    अस्वीकृत करें (Reject)
                  </button>
                )}

                {existing && canTransitionArticleStatus(activeRole, status, "archived") && (
                  <button
                    type="button"
                    onClick={() =>
                      setDialogAction({
                        targetStatus: "archived",
                        title: "लेख आर्काइव करें",
                        description: "क्या आप इस लेख को आर्काइव करना चाहते हैं?",
                        destructive: true,
                      })
                    }
                    className="w-full min-h-[38px] rounded-lg border border-border text-muted px-3 py-2 text-xs font-semibold hover:text-foreground cursor-pointer"
                  >
                    आर्काइव करें (Archive)
                  </button>
                )}

                {existing && hasPermission(activeRole, "news:archive") && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="w-full min-h-[38px] rounded-lg border border-red-600 bg-red-50 text-red-700 px-3 py-2 text-xs font-bold hover:bg-red-100 cursor-pointer disabled:opacity-50"
                  >
                    हटाएं (Delete)
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-surface p-5 space-y-4">
              <h2 className="font-serif text-base font-bold text-foreground border-b border-border pb-2">
                श्रेणी, लेखक व टैग
              </h2>

              <div>
                <label htmlFor="art-category" className="block text-xs font-semibold mb-1">
                  श्रेणी (Category)
                </label>
                <select
                  id="art-category"
                  value={categorySlug}
                  onChange={(e) => {
                    setCategorySlug(e.target.value);
                    setSubcategory("");
                  }}
                  className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold"
                >
                  {categories.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {activeCategoryObj?.subcategories && (
                <div>
                  <label htmlFor="art-subcat" className="block text-xs font-semibold mb-1">
                    उप-श्रेणी (Subcategory)
                  </label>
                  <select
                    id="art-subcat"
                    value={subcategory}
                    onChange={(e) => setSubcategory(e.target.value)}
                    className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-xs"
                  >
                    <option value="">चयन करें (वैकल्पिक)</option>
                    {activeCategoryObj.subcategories.map((s) => (
                      <option key={s.slug} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="art-district" className="block text-xs font-semibold mb-1">
                  जिला (यदि क्षेत्रीय खबर हो)
                </label>
                <input
                  id="art-district"
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="जैसे: भोपाल, इंदौर"
                  className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="art-location" className="block text-xs font-semibold mb-1">
                  स्थान / डेटलाइन (Location)
                </label>
                <input
                  id="art-location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="जैसे: भोपाल, मध्य प्रदेश"
                  className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="art-supporting-notes" className="block text-xs font-semibold mb-1">
                  संदर्भ / संपादकीय नोट्स (आंतरिक)
                </label>
                <textarea
                  id="art-supporting-notes"
                  rows={2}
                  value={supportingNotes}
                  onChange={(e) => setSupportingNotes(e.target.value)}
                  placeholder="स्रोत संदर्भ या तथ्य सत्यापन नोट्स..."
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label htmlFor="art-author" className="block text-xs font-semibold mb-1">
                  लेखक / डेस्क
                </label>
                <input
                  id="art-author"
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="art-slug" className="block text-xs font-semibold mb-1">
                  URL स्लग
                </label>
                <input
                  id="art-slug"
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="auto-generated-from-title"
                  className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label htmlFor="art-tags" className="block text-xs font-semibold mb-1">
                  टैग्स (कॉमा से अलग करें)
                </label>
                <input
                  id="art-tags"
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="भोपाल, शिक्षा, विकास"
                  className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>
        </form>
      )}

      <ConfirmDialog
        open={Boolean(dialogAction)}
        title={dialogAction?.title ?? ""}
        description={dialogAction?.description ?? ""}
        requireFeedback={dialogAction?.requireFeedback}
        destructive={dialogAction?.destructive}
        onCancel={() => setDialogAction(null)}
        onConfirm={async (fb) => {
          if (existing && dialogAction) {
            setSaving(true);
            setFormError("");
            try {
              const updated = await transitionArticleStatus(
                existing.id,
                dialogAction.targetStatus,
                fb,
              );
              setStatus(updated.status ?? dialogAction.targetStatus);
              setSaveNotice(
                `लेख स्थिति “${WORKFLOW_STATUS_LABELS[updated.status ?? dialogAction.targetStatus]}” में अपडेट हुई।`,
              );
            } catch (err: unknown) {
              setFormError(
                err instanceof Error ? err.message : "स्थिति अपडेट करने में त्रुटि हुई।",
              );
            } finally {
              setSaving(false);
            }
          }
          setDialogAction(null);
        }}
      />
      <ConfirmDialog
        open={confirmDeleteOpen}
        title="समाचार स्थायी रूप से हटाएं"
        description="क्या आप वाकई इस समाचार लेख को हटाना चाहते हैं? हटाए जाने के बाद यह समाचार सूची व वेबसाइट पर नहीं दिखेगा।"
        destructive
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={async () => {
          if (existing) {
            setSaving(true);
            setFormError("");
            try {
              await deleteArticle(existing.id);
              router.push("/admin/news");
            } catch (err: unknown) {
              setFormError(
                err instanceof Error ? err.message : "लेख हटाने में त्रुटि हुई।",
              );
            } finally {
              setSaving(false);
            }
          }
          setConfirmDeleteOpen(false);
        }}
      />
    </div>
  );
}
