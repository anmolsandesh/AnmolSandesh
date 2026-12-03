"use client";

import Link from "next/link";
import { useAdmin } from "@/lib/admin/admin-context";
import {
  hasPermission,
  ROLE_METADATA,
  WORKFLOW_STATUS_LABELS,
} from "@/lib/admin/permissions";
import { ArticleStatusBadge } from "@/components/admin/StatusBadge";
import type { ArticleWorkflowStatus } from "@/types/news";

export default function AdminDashboardPage() {
  const { activeRole, articles, epapers, activityEvents, breakingItems } = useAdmin();

  const publishedCount = articles.filter((a) => a.status === "published").length;
  const draftCount = articles.filter((a) => a.status === "draft").length;
  const pendingCount = articles.filter(
    (a) => a.status === "submitted" || a.status === "in_review",
  ).length;
  const scheduledCount = articles.filter((a) => a.status === "scheduled").length;

  const stats = [
    { label: "कुल समाचार लेख", value: articles.length, sub: "सैंपल CMS डेटा", href: "/admin/news" },
    { label: "प्रकाशित (Published)", value: publishedCount, sub: "लाइव सूचीबद्ध", href: "/admin/news" },
    { label: "ड्राफ्ट (Draft)", value: draftCount, sub: "संपादन जारी", href: "/admin/news" },
    { label: "अनुमोदन प्रतीक्षारत", value: pendingCount, sub: "Submitted / In Review", href: "/admin/news" },
    { label: "शेड्यूल्ड लेख", value: scheduledCount, sub: "आगामी प्रकाशन", href: "/admin/news" },
    { label: "ई-पेपर संस्करण", value: epapers.length, sub: "डेमो अंक", href: "/admin/epaper" },
  ];

  const workflowSummary: Array<{ status: ArticleWorkflowStatus; count: number }> = [
    "draft",
    "submitted",
    "in_review",
    "approved",
    "scheduled",
    "published",
    "revision_requested",
    "rejected",
    "archived",
  ].map((s) => ({
    status: s as ArticleWorkflowStatus,
    count: articles.filter((a) => a.status === s).length,
  }));

  const latestPublished = articles
    .filter((a) => a.status === "published")
    .slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-foreground">
            संपादकीय डैशबोर्ड (Dashboard)
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-muted">
            सक्रिय भूमिका: <strong className="text-foreground">{ROLE_METADATA[activeRole].label}</strong> •
            नीचे प्रदर्शित सभी आँकड़े और गतिविधियाँ Phase 4 डेमो सैंपल डेटा हैं।
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {hasPermission(activeRole, "news:create") && (
            <Link
              href="/admin/news/create"
              className="min-h-[38px] inline-flex items-center rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white hover:opacity-95"
            >
              + नया समाचार लिखें
            </Link>
          )}
          {hasPermission(activeRole, "epaper:manage") && (
            <Link
              href="/admin/epaper/create"
              className="min-h-[38px] inline-flex items-center rounded-lg border border-border bg-surface px-4 py-2 text-xs font-semibold text-foreground hover:border-accent"
            >
              + नया ई-पेपर अंक
            </Link>
          )}
        </div>
      </div>

      {/* KPI Summary Grid */}
      <section aria-label="सैंपल सामग्री आँकड़े" className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {stats.map((st) => (
          <Link
            key={st.label}
            href={st.href}
            className="rounded-xl border border-border bg-surface p-4 hover:border-accent/50 transition-colors"
          >
            <p className="text-xs font-medium text-muted">{st.label}</p>
            <p className="mt-2 font-serif text-2xl sm:text-3xl font-bold text-foreground tabular-nums">
              {st.value}
            </p>
            <p className="mt-1 text-[11px] text-accent">{st.sub}</p>
          </Link>
        ))}
      </section>

      {/* Quick Actions & Editorial Workflow Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-2xl border border-border bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-2.5">
            <h2 className="font-serif text-lg font-bold text-foreground">
              संपादकीय कार्यप्रवाह सारांश (Workflow Summary)
            </h2>
            <Link href="/admin/news" className="text-xs font-semibold text-accent hover:underline">
              सभी लेख देखें →
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {workflowSummary.map((row) => (
              <div
                key={row.status}
                className="rounded-xl border border-border bg-background p-3 flex items-center justify-between gap-2"
              >
                <span className="text-xs font-medium text-muted truncate">
                  {WORKFLOW_STATUS_LABELS[row.status]}
                </span>
                <span className="font-bold text-sm text-foreground tabular-nums">
                  {row.count}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-2xl border border-border bg-surface p-5 space-y-4">
          <h2 className="font-serif text-lg font-bold text-foreground border-b border-border pb-2.5">
            त्वरित कार्य (Quick Actions)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-semibold">
            {hasPermission(activeRole, "news:create") && (
              <Link href="/admin/news/create" className="rounded-lg border border-border bg-background px-3.5 py-2.5 hover:border-accent hover:text-accent">
                ✍ नया लेख तैयार करें
              </Link>
            )}
            {hasPermission(activeRole, "breaking:manage") && (
              <Link href="/admin/breaking-news" className="rounded-lg border border-border bg-background px-3.5 py-2.5 hover:border-accent hover:text-accent">
                ⚡ ब्रेकिंग टिकर ({breakingItems.filter((b) => b.isActive !== false).length} सक्रिय)
              </Link>
            )}
            {hasPermission(activeRole, "epaper:view") && (
              <Link href="/admin/epaper" className="rounded-lg border border-border bg-background px-3.5 py-2.5 hover:border-accent hover:text-accent">
                📰 ई-पेपर प्रबंधन
              </Link>
            )}
            {hasPermission(activeRole, "media:view") && (
              <Link href="/admin/media" className="rounded-lg border border-border bg-background px-3.5 py-2.5 hover:border-accent hover:text-accent">
                🖼 मीडिया लाइब्रेरी
              </Link>
            )}
            {hasPermission(activeRole, "categories:manage") && (
              <Link href="/admin/categories" className="rounded-lg border border-border bg-background px-3.5 py-2.5 hover:border-accent hover:text-accent">
                🗂 श्रेणियाँ प्रबंधित करें
              </Link>
            )}
            {hasPermission(activeRole, "users:manage") && (
              <Link href="/admin/users" className="rounded-lg border border-border bg-background px-3.5 py-2.5 hover:border-accent hover:text-accent">
                👥 भूमिकाएं व उपयोगकर्ता
              </Link>
            )}
          </div>
        </section>
      </div>

      {/* Latest Published News & Recent Editorial Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-2xl border border-border bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2.5">
            <h2 className="font-serif text-lg font-bold text-foreground">
              नवीनतम प्रकाशित समाचार (सैंपल)
            </h2>
            <Link href="/admin/news" className="text-xs font-semibold text-accent hover:underline">
              प्रबंधन खोलें →
            </Link>
          </div>
          <ul className="divide-y divide-border">
            {latestPublished.map((art) => (
              <li key={art.id} className="py-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link
                    href={`/admin/news/${art.id}/edit`}
                    className="font-semibold text-sm text-foreground hover:text-accent line-clamp-1"
                  >
                    {art.title}
                  </Link>
                  <p className="text-xs text-muted mt-0.5">
                    {art.categoryName} • {art.author} • {art.publishedTimeLabel}
                  </p>
                </div>
                <ArticleStatusBadge status={art.status} />
              </li>
            ))}
          </ul>
        </section>

        <section className="lg:col-span-5 rounded-2xl border border-border bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2.5">
            <h2 className="font-serif text-lg font-bold text-foreground">
              हालिया गतिविधि (Demo Activity)
            </h2>
            {hasPermission(activeRole, "activity:view") && (
              <Link href="/admin/activity" className="text-xs font-semibold text-accent hover:underline">
                पूरा लॉग →
              </Link>
            )}
          </div>
          <ul className="divide-y divide-border">
            {activityEvents.slice(0, 5).map((ev) => (
              <li key={ev.id} className="py-2.5 space-y-0.5">
                <p className="text-xs font-semibold text-foreground">{ev.action}</p>
                <p className="text-[11px] text-muted">
                  {ev.userName} • {ev.module} • {ev.timestampLabel}
                </p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
