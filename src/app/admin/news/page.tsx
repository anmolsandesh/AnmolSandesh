"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/admin/admin-context";
import {
  canTransitionArticleStatus,
  hasPermission,
  WORKFLOW_STATUS_LABELS,
} from "@/lib/admin/permissions";
import { ArticleStatusBadge } from "@/components/admin/StatusBadge";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import type { ArticleWorkflowStatus } from "@/types/news";

export default function AdminNewsListPage() {
  const { activeRole, articles, categories, transitionArticleStatus, deleteArticle } = useAdmin();

  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [authorFilter, setAuthorFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");
  const [archiveTargetId, setArchiveTargetId] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const uniqueAuthors = useMemo(
    () => Array.from(new Set(articles.map((a) => a.author))),
    [articles],
  );

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return articles.filter((a) => {
      if (q && !a.title.toLowerCase().includes(q)) return false;
      if (categoryFilter !== "all" && a.categorySlug !== categoryFilter) return false;
      if (statusFilter !== "all" && (a.status ?? "draft") !== statusFilter) return false;
      if (authorFilter !== "all" && a.author !== authorFilter) return false;
      if (dateFilter && !a.publishedAt.startsWith(dateFilter)) return false;
      return true;
    });
  }, [articles, searchTerm, categoryFilter, statusFilter, authorFilter, dateFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-foreground">
            समाचार प्रबंधन (News Management)
          </h1>
          <p className="mt-1 text-xs text-muted">
            कुल {articles.length} समाचार लेख • फ़िल्टर परिणाम: {filtered.length}
          </p>
        </div>

        {hasPermission(activeRole, "news:create") && (
          <Link
            href="/admin/news/create"
            className="min-h-[40px] inline-flex items-center rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white hover:opacity-95"
          >
            + नया समाचार बनाएं
          </Link>
        )}
      </div>

      {actionMessage && (
        <div
          role={actionMessage.type === "err" ? "alert" : "status"}
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            actionMessage.type === "err"
              ? "border-red-300 bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-200"
              : "border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
          }`}
        >
          {actionMessage.text}
        </div>
      )}

      {/* Search & Filters */}
      <search>
        <form
          onSubmit={(e) => e.preventDefault()}
          className="rounded-xl border border-border bg-surface p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
        >
          <div>
            <label htmlFor="news-search" className="block text-[11px] font-semibold text-muted mb-1">
              शीर्षक से खोजें
            </label>
            <input
              id="news-search"
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="शीर्षक टाइप करें..."
              className="w-full min-h-[38px] rounded-lg border border-border bg-background px-3 py-1.5 text-xs"
            />
          </div>

          <div>
            <label htmlFor="news-cat-filter" className="block text-[11px] font-semibold text-muted mb-1">
              श्रेणी
            </label>
            <select
              id="news-cat-filter"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full min-h-[38px] rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
            >
              <option value="all">सभी श्रेणियाँ</option>
              {categories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="news-status-filter" className="block text-[11px] font-semibold text-muted mb-1">
              स्थिति (Status)
            </label>
            <select
              id="news-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full min-h-[38px] rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
            >
              <option value="all">सभी स्थितियाँ</option>
              {(Object.keys(WORKFLOW_STATUS_LABELS) as ArticleWorkflowStatus[]).map(
                (st) => (
                  <option key={st} value={st}>
                    {WORKFLOW_STATUS_LABELS[st]}
                  </option>
                ),
              )}
            </select>
          </div>

          <div>
            <label htmlFor="news-author-filter" className="block text-[11px] font-semibold text-muted mb-1">
              लेखक / डेस्क
            </label>
            <select
              id="news-author-filter"
              value={authorFilter}
              onChange={(e) => setAuthorFilter(e.target.value)}
              className="w-full min-h-[38px] rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
            >
              <option value="all">सभी लेखक</option>
              {uniqueAuthors.map((auth) => (
                <option key={auth} value={auth}>
                  {auth}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="news-date-filter" className="block text-[11px] font-semibold text-muted mb-1">
              प्रकाशन तिथि
            </label>
            <input
              id="news-date-filter"
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full min-h-[38px] rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
            />
          </div>
        </form>
      </search>

      {/* Articles Table */}
      {filtered.length > 0 ? (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="news-table-caption"
          className="overflow-auto rounded-xl border border-border bg-surface shadow-xs"
        >
          <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[780px]">
            <caption id="news-table-caption" className="sr-only">
              अनमोल संदेश समाचार लेख सूची
            </caption>
            <thead className="bg-background border-b border-border text-xs text-muted uppercase">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">शीर्षक</th>
                <th scope="col" className="px-3 py-3 font-semibold">श्रेणी</th>
                <th scope="col" className="px-3 py-3 font-semibold">लेखक</th>
                <th scope="col" className="px-3 py-3 font-semibold">तिथि</th>
                <th scope="col" className="px-3 py-3 font-semibold">स्थिति</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right">कार्य</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((article) => {
                const st = article.status ?? "draft";
                const canArchive = canTransitionArticleStatus(activeRole, st, "archived");
                return (
                  <tr key={article.id} className="hover:bg-background/60">
                    <th scope="row" className="px-4 py-3 font-semibold text-foreground max-w-md">
                      <Link href={`/admin/news/${article.id}/edit`} className="hover:text-accent line-clamp-2">
                        {article.title}
                      </Link>
                    </th>
                    <td className="px-3 py-3 whitespace-nowrap text-xs text-muted">
                      {article.categoryName}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-xs text-muted">
                      {article.author}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-xs text-muted">
                      {article.publishedAt.slice(0, 10)}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <ArticleStatusBadge status={st} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-2 text-xs">
                        <Link
                          href={`/admin/news/${article.id}/edit`}
                          className="rounded border border-border px-2.5 py-1 font-semibold hover:border-accent hover:text-accent"
                        >
                          संपादित करें
                        </Link>
                        <Link
                          href={`/news/${article.slug}`}
                          target="_blank"
                          className="rounded border border-border px-2.5 py-1 text-muted hover:text-foreground"
                        >
                          प्रीव्यू ↗
                        </Link>
                        {canArchive && st !== "archived" && (
                          <button
                            type="button"
                            disabled={busyId === article.id}
                            onClick={() => setArchiveTargetId(article.id)}
                            className="rounded border border-amber-400 px-2.5 py-1 text-amber-800 hover:bg-amber-50 disabled:opacity-50 cursor-pointer"
                          >
                            {busyId === article.id ? "..." : "आर्काइव"}
                          </button>
                        )}
                        {hasPermission(activeRole, "news:archive") && (
                          <button
                            type="button"
                            disabled={busyId === article.id}
                            onClick={() => setDeleteTargetId(article.id)}
                            className="rounded border border-red-400 bg-red-50 px-2.5 py-1 font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                          >
                            हटाएं
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-surface p-8 text-center space-y-2">
          <p className="text-sm font-semibold text-foreground">
            चुने गए फ़िल्टर से मेल खाने वाला कोई समाचार नहीं मिला।
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchTerm("");
              setCategoryFilter("all");
              setStatusFilter("all");
              setAuthorFilter("all");
              setDateFilter("");
            }}
            className="rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            फ़िल्टर रीसेट करें
          </button>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(archiveTargetId)}
        title="लेख आर्काइव करें"
        description="क्या आप इस समाचार लेख को आर्काइव (Archived) स्थिति में ले जाना चाहते हैं?"
        destructive
        onCancel={() => setArchiveTargetId(null)}
        onConfirm={async () => {
          if (archiveTargetId) {
            setBusyId(archiveTargetId);
            setActionMessage(null);
            try {
              await transitionArticleStatus(archiveTargetId, "archived");
              setActionMessage({ type: "ok", text: "लेख सफलतापूर्वक आर्काइव किया गया।" });
            } catch (err: unknown) {
              setActionMessage({
                type: "err",
                text: err instanceof Error ? err.message : "लेख आर्काइव करने में त्रुटि हुई।",
              });
            } finally {
              setBusyId(null);
            }
          }
          setArchiveTargetId(null);
        }}
      />
      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        title="लेख हटाएं (Delete)"
        description="क्या आप इस समाचार लेख को हटाना चाहते हैं? हटाए जाने के बाद यह समाचार वेबसाइट और प्रबंधन सूची से हट जाएगा।"
        destructive
        onCancel={() => setDeleteTargetId(null)}
        onConfirm={async () => {
          if (deleteTargetId) {
            setBusyId(deleteTargetId);
            setActionMessage(null);
            try {
              await deleteArticle(deleteTargetId);
              setActionMessage({ type: "ok", text: "समाचार लेख सफलतापूर्वक हटाया गया।" });
            } catch (err: unknown) {
              setActionMessage({
                type: "err",
                text: err instanceof Error ? err.message : "लेख हटाने में त्रुटि हुई।",
              });
            } finally {
              setBusyId(null);
            }
          }
          setDeleteTargetId(null);
        }}
      />
    </div>
  );
}
