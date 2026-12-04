"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/admin/admin-context";
import { cmsFetchJson } from "@/lib/admin/cms-api";
import {
  hasPermission,
  WORKFLOW_STATUS_LABELS,
} from "@/lib/admin/permissions";
import { ArticleStatusBadge } from "@/components/admin/StatusBadge";
import type { NewsArticle } from "@/types/news";

type DeskTab =
  | "pending"
  | "in_review"
  | "approved"
  | "revision_requested"
  | "rejected"
  | "published"
  | "all";

function formatDateTime(iso?: string): string {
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

export default function AdminReporterDeskPage() {
  const {
    activeRole,
    articles,
    users,
    transitionArticleStatus,
    refreshCmsData,
  } = useAdmin();

  const canReview = hasPermission(activeRole, "news:review");
  const canApprove = hasPermission(activeRole, "news:approve");
  const canReject = hasPermission(activeRole, "news:reject");

  const [activeTab, setActiveTab] = useState<DeskTab>("pending");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(null);
  const [feedbackNote, setFeedbackNote] = useState("");
  const [selectedReviewerId, setSelectedReviewerId] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const reviewerOptions = useMemo(
    () =>
      users.filter(
        (u) =>
          u.status === "active" &&
          (u.role === "super_admin" ||
            u.role === "administrator" ||
            u.role === "editor" ||
            u.role === "sub_editor"),
      ),
    [users],
  );

  const counts = useMemo(() => {
    const map = {
      pending: 0,
      submitted: 0,
      in_review: 0,
      approved: 0,
      revision_requested: 0,
      rejected: 0,
      published: 0,
    };
    for (const a of articles) {
      const st = a.status ?? "draft";
      if (st === "submitted") {
        map.submitted += 1;
        map.pending += 1;
      } else if (st === "in_review") {
        map.in_review += 1;
        map.pending += 1;
      } else if (st === "approved") map.approved += 1;
      else if (st === "revision_requested") map.revision_requested += 1;
      else if (st === "rejected") map.rejected += 1;
      else if (st === "published") map.published += 1;
    }
    return map;
  }, [articles]);

  const filteredArticles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return articles.filter((a) => {
      const st = a.status ?? "draft";
      if (activeTab === "pending" && st !== "submitted" && st !== "in_review") return false;
      if (activeTab === "in_review" && st !== "in_review") return false;
      if (activeTab === "approved" && st !== "approved") return false;
      if (activeTab === "revision_requested" && st !== "revision_requested") return false;
      if (activeTab === "rejected" && st !== "rejected") return false;
      if (activeTab === "published" && st !== "published") return false;

      if (q) {
        const hay = `${a.title} ${a.author} ${a.authorEmail ?? ""} ${a.district ?? ""} ${a.categoryName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [articles, activeTab, searchTerm]);

  const selectedArticle: NewsArticle | null = useMemo(
    () => articles.find((a) => a.id === selectedArticleId) ?? null,
    [articles, selectedArticleId],
  );

  function openReview(article: NewsArticle) {
    setSelectedArticleId(article.id);
    setFeedbackNote(article.editorialFeedback ?? "");
    setSelectedReviewerId(article.assignedReviewerId ?? "");
    setNotice(null);
  }

  async function runTransition(
    articleId: string,
    targetStatus: "in_review" | "approved" | "revision_requested" | "rejected",
    requireFeedback = false,
  ) {
    if (requireFeedback && feedbackNote.trim().length < 3) {
      setNotice({
        type: "err",
        text:
          targetStatus === "rejected"
            ? "अस्वीकृत (Reject) करने के लिए कारण लिखना अनिवार्य है।"
            : "संशोधन अनुरोध (Request Revision) के लिए संपादकीय फ़ीडबैक लिखना अनिवार्य है।",
      });
      return;
    }

    setBusyAction(targetStatus);
    setNotice(null);
    try {
      const updated = await transitionArticleStatus(
        articleId,
        targetStatus,
        feedbackNote.trim() || undefined,
      );
      setNotice({
        type: "ok",
        text: `लेख “${updated.title}” की स्थिति अब “${WORKFLOW_STATUS_LABELS[updated.status ?? targetStatus]}” है।`,
      });
      await refreshCmsData();
    } catch (err: unknown) {
      setNotice({
        type: "err",
        text: err instanceof Error ? err.message : "संपादकीय कार्रवाई विफल रही।",
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleAssignReviewer(articleId: string) {
    setBusyAction("assign");
    setNotice(null);
    try {
      await cmsFetchJson<NewsArticle>(
        `/api/news/${encodeURIComponent(articleId)}/assign`,
        {
          method: "POST",
          body: JSON.stringify({
            reviewerId: selectedReviewerId || null,
            reason: feedbackNote.trim() || undefined,
          }),
        },
      );
      setNotice({
        type: "ok",
        text: "समीक्षक संपादक सफलतापूर्वक आवंटित किया गया।",
      });
      await refreshCmsData();
    } catch (err: unknown) {
      setNotice({
        type: "err",
        text: err instanceof Error ? err.message : "समीक्षक आवंटन में त्रुटि हुई।",
      });
    } finally {
      setBusyAction(null);
    }
  }

  const tabs: Array<{ key: DeskTab; label: string; count: number }> = [
    { key: "pending", label: "प्रतीक्षारत (Pending)", count: counts.pending },
    { key: "in_review", label: "समीक्षाधीन (In Review)", count: counts.in_review },
    { key: "approved", label: "अनुमोदित (Approved)", count: counts.approved },
    { key: "revision_requested", label: "संशोधन अनुरोध", count: counts.revision_requested },
    { key: "rejected", label: "अस्वीकृत (Rejected)", count: counts.rejected },
    { key: "published", label: "प्रकाशित (Published)", count: counts.published },
    { key: "all", label: "सभी लेख", count: articles.length },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-serif text-2xl font-bold text-foreground">
              रिपोर्टर डेस्क / संपादकीय समीक्षा (Editorial Review Queue)
            </h1>
            {counts.pending > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#e30900] px-2.5 py-0.5 text-xs font-bold text-white">
                🔔 {counts.pending} रिपोर्टर खबरें लंबित
              </span>
            )}
            {counts.revision_requested > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-2.5 py-0.5 text-xs font-bold text-white">
                {counts.revision_requested} संशोधन में
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-muted">
            रिपोर्टरों द्वारा प्रस्तुत समाचारों की जांच, संशोधन अनुरोध, अस्वीकृति या प्रकाशन कार्यप्रवाह हेतु अनुमोदन।
            (अनुमोदन से लेख स्वतः प्रकाशित नहीं होता।)
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {hasPermission(activeRole, "users:manage") && (
            <Link
              href="/admin/users?role=reporter"
              className="min-h-[38px] inline-flex items-center rounded-lg bg-[#0c306a] px-4 py-2 text-xs font-bold text-white hover:opacity-95"
            >
              👥 रिपोर्टर प्रबंधन व असाइन करें →
            </Link>
          )}
          <Link
            href="/admin/news"
            className="min-h-[38px] inline-flex items-center rounded-lg border border-border bg-surface px-4 py-2 text-xs font-semibold hover:border-accent"
          >
            समाचार प्रकाशन सूची खोलें →
          </Link>
        </div>
      </div>

      {notice && (
        <div
          role={notice.type === "err" ? "alert" : "status"}
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            notice.type === "err"
              ? "border-red-300 bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-200"
              : "border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Search & Queue Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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

        <input
          type="search"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="शीर्षक, रिपोर्टर ईमेल या जिला खोजें..."
          aria-label="प्रस्तुत समाचार खोजें"
          className="w-full sm:w-72 min-h-[38px] rounded-lg border border-border bg-surface px-3 py-1.5 text-xs"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Queue List */}
        <div className="lg:col-span-7 space-y-3">
          {filteredArticles.length === 0 ? (
            <div className="rounded-2xl border border-border bg-surface p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-foreground">
                इस कतार में अभी कोई समाचार सबमिशन नहीं है।
              </p>
              <p className="text-xs text-muted">
                जब रिपोर्टर कोई समाचार सबमिट करेंगे, वह तुरंत समीक्षा के लिए यहाँ दिखाई देगा।
              </p>
            </div>
          ) : (
            filteredArticles.map((art) => {
              const st = art.status ?? "draft";
              const isSelected = selectedArticleId === art.id;
              return (
                <div
                  key={art.id}
                  className={`rounded-2xl border p-4 space-y-2.5 transition-colors ${
                    isSelected
                      ? "border-accent bg-accent-muted/40"
                      : "border-border bg-surface hover:border-accent/50"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <ArticleStatusBadge status={st} />
                    <span className="text-[11px] text-muted">
                      {formatDateTime(art.createdAt ?? art.publishedAt)}
                    </span>
                  </div>

                  <h2 className="font-serif text-base sm:text-lg font-bold text-foreground">
                    {art.title}
                  </h2>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                    <span>
                      <strong>रिपोर्टर:</strong> {art.author}
                      {art.authorEmail ? ` (${art.authorEmail})` : ""}
                    </span>
                    <span>
                      <strong>श्रेणी:</strong> {art.categoryName}
                    </span>
                    {(art.district || art.location) && (
                      <span>
                        <strong>स्थान:</strong> {[art.location, art.district].filter(Boolean).join(", ")}
                      </span>
                    )}
                    {art.assignedReviewerName && (
                      <span className="text-accent font-semibold">
                        समीक्षक: {art.assignedReviewerName}
                      </span>
                    )}
                  </div>

                  {art.editorialFeedback && (
                    <p className="rounded-lg border border-border bg-background px-3 py-2 text-[11px] text-muted line-clamp-2">
                      <strong>पूर्व टिप्पणी:</strong> {art.editorialFeedback}
                    </p>
                  )}

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => openReview(art)}
                      className="rounded-lg bg-[#0c306a] px-3.5 py-1.5 text-xs font-bold text-white hover:opacity-95 cursor-pointer"
                    >
                      पूर्ण कहानी समीक्षा खोलें →
                    </button>

                    <Link
                      href={`/admin/news/${art.id}/edit`}
                      className="text-xs font-semibold text-accent hover:underline"
                    >
                      फुल एडिटर / प्रकाशन
                    </Link>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Full Story Review Panel */}
        <aside className="lg:col-span-5 rounded-2xl border border-border bg-surface p-5 space-y-4 sticky top-20">
          {!selectedArticle ? (
            <div className="py-12 text-center space-y-2">
              <p className="font-serif text-base font-bold text-foreground">
                समीक्षा के लिए बाईं ओर से एक रिपोर्ट चुनें
              </p>
              <p className="text-xs text-muted">
                पूर्ण समाचार, चित्र, स्रोत URL, रिपोर्टर नोट्स और संपादकीय निर्णय विकल्प यहाँ खुलेंगे।
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
                <div className="space-y-1">
                  <ArticleStatusBadge status={selectedArticle.status ?? "submitted"} />
                  <h3 className="font-serif text-lg font-bold text-foreground">
                    {selectedArticle.title}
                  </h3>
                  {selectedArticle.subheadline && (
                    <p className="text-xs text-muted">{selectedArticle.subheadline}</p>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-background p-3 text-xs space-y-1">
                <p>
                  <strong>रिपोर्टर:</strong> {selectedArticle.author}
                  {selectedArticle.authorEmail ? ` • ${selectedArticle.authorEmail}` : ""}
                </p>
                <p>
                  <strong>श्रेणी / स्थान:</strong> {selectedArticle.categoryName}
                  {selectedArticle.district ? ` • ${selectedArticle.district}` : ""}
                  {selectedArticle.location ? ` (${selectedArticle.location})` : ""}
                </p>
                <p>
                  <strong>तिथि:</strong> {formatDateTime(selectedArticle.createdAt ?? selectedArticle.publishedAt)}
                </p>
                {selectedArticle.sourceUrl && (
                  <p className="truncate">
                    <strong>स्रोत URL:</strong>{" "}
                    <a
                      href={selectedArticle.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-accent underline"
                    >
                      {selectedArticle.sourceUrl}
                    </a>
                  </p>
                )}
              </div>

              {/* Image Preview */}
              <div className="space-y-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selectedArticle.imageUrl}
                  alt={selectedArticle.imageAlt}
                  className="w-full max-h-48 object-cover rounded-xl border border-border"
                />
                {(selectedArticle.imageCaption || selectedArticle.imageAttribution) && (
                  <p className="text-[11px] text-muted">
                    {[selectedArticle.imageCaption, selectedArticle.imageAttribution]
                      .filter(Boolean)
                      .join(" • ")}
                  </p>
                )}
              </div>

              {selectedArticle.supportingNotes && (
                <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 p-3 text-xs space-y-1">
                  <p className="font-bold text-foreground">रिपोर्टर का सहायक नोट (Supporting Notes):</p>
                  <p className="text-muted whitespace-pre-wrap">{selectedArticle.supportingNotes}</p>
                </div>
              )}

              <div className="max-h-56 overflow-y-auto rounded-xl border border-border bg-background p-3 space-y-2 text-xs leading-relaxed">
                <p className="font-semibold text-foreground">{selectedArticle.summary}</p>
                <hr className="border-border" />
                {selectedArticle.content.map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </div>

              {/* Assign Reviewer */}
              {canReview && reviewerOptions.length > 0 && (
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label htmlFor="desk-assign-rev" className="block text-[11px] font-semibold text-muted mb-1">
                      संपादक / समीक्षक को सौंपें
                    </label>
                    <select
                      id="desk-assign-rev"
                      value={selectedReviewerId}
                      onChange={(e) => setSelectedReviewerId(e.target.value)}
                      className="w-full min-h-[36px] rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                    >
                      <option value="">कोई समीक्षक चयनित नहीं</option>
                      {reviewerOptions.map((rev) => (
                        <option key={rev.id} value={rev.id}>
                          {rev.name} ({rev.role})
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => void handleAssignReviewer(selectedArticle.id)}
                    className="min-h-[36px] rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-bold hover:border-accent cursor-pointer disabled:opacity-50"
                  >
                    आवंटित करें
                  </button>
                </div>
              )}

              {/* Mandatory Editorial Feedback Input */}
              <div>
                <label htmlFor="desk-feedback" className="block text-xs font-semibold mb-1">
                  संपादकीय टिप्पणी / कारण (Revision व Reject हेतु अनिवार्य)
                </label>
                <textarea
                  id="desk-feedback"
                  rows={3}
                  value={feedbackNote}
                  onChange={(e) => setFeedbackNote(e.target.value)}
                  placeholder="सुधार के बिंदु, तथ्य जांच टिप्पणी या अस्वीकृति कारण लिखें..."
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
                />
              </div>

              {/* Decision Buttons */}
              <div className="grid grid-cols-2 gap-2">
                {canReview && (selectedArticle.status === "submitted" || selectedArticle.status === "draft") && (
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => void runTransition(selectedArticle.id, "in_review", false)}
                    className="rounded-lg border border-border bg-background px-3 py-2 text-xs font-bold hover:border-accent cursor-pointer disabled:opacity-50"
                  >
                    समीक्षा शुरू करें (In Review)
                  </button>
                )}

                {canApprove && (
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => void runTransition(selectedArticle.id, "approved", false)}
                    className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:opacity-95 cursor-pointer disabled:opacity-50"
                  >
                    अनुमोदित करें (Approve)
                  </button>
                )}

                {canReview && (
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => void runTransition(selectedArticle.id, "revision_requested", true)}
                    className="rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white hover:opacity-95 cursor-pointer disabled:opacity-50"
                  >
                    संशोधन हेतु लौटाएं
                  </button>
                )}

                {canReject && (
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => void runTransition(selectedArticle.id, "rejected", true)}
                    className="rounded-lg bg-red-700 px-3 py-2 text-xs font-bold text-white hover:opacity-95 cursor-pointer disabled:opacity-50"
                  >
                    अस्वीकृत करें (Reject)
                  </button>
                )}
              </div>

              {selectedArticle.status === "approved" && (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs space-y-2">
                  <p className="font-semibold text-emerald-900 dark:text-emerald-200">
                    यह लेख अनुमोदित हो चुका है और अभी लाइव प्रकाशित नहीं हुआ है।
                  </p>
                  <Link
                    href={`/admin/news/${selectedArticle.id}/edit`}
                    className="inline-flex rounded-lg bg-[#0c306a] px-3 py-1.5 font-bold text-white hover:opacity-95"
                  >
                    प्रकाशन / शेड्यूल के लिए खोलें →
                  </Link>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
