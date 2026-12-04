"use client";

import Link from "next/link";
import { useAdmin } from "@/lib/admin/admin-context";
import {
  hasAnyPermission,
  hasPermission,
  ROLE_METADATA,
  WORKFLOW_STATUS_LABELS,
} from "@/lib/admin/permissions";
import { ArticleStatusBadge } from "@/components/admin/StatusBadge";
import type { ArticleWorkflowStatus } from "@/types/news";

export default function AdminDashboardPage() {
  const {
    activeRole,
    articles,
    epapers,
    activityEvents,
    breakingItems,
    userSummary,
    users,
    isLoadingCms,
  } = useAdmin();

  const publishedCount = articles.filter((a) => a.status === "published").length;
  const draftCount = articles.filter((a) => a.status === "draft").length;
  const pendingCount = articles.filter(
    (a) => a.status === "submitted" || a.status === "in_review",
  ).length;
  const approvedCount = articles.filter((a) => a.status === "approved").length;

  const activeReportersCount =
    userSummary?.activeReporters ??
    users.filter((u) => u.status === "active" && u.role === "reporter").length;
  const activeAdminsCount =
    userSummary?.activeAdmins ??
    users.filter(
      (u) =>
        u.status === "active" &&
        (u.role === "administrator" || u.role === "super_admin"),
    ).length;

  const stats = [
    {
      label: "समीक्षा प्रतीक्षारत (Pending Review)",
      value: pendingCount,
      sub: "रिपोर्टर डेस्क कतार",
      href: "/admin/reporter-desk",
    },
    {
      label: "कुल समाचार लेख",
      value: articles.length,
      sub: "सक्रिय CMS संग्रह",
      href: "/admin/news",
    },
    {
      label: "प्रकाशित (Published)",
      value: publishedCount,
      sub: "वेबसाइट पर लाइव",
      href: "/admin/news",
    },
    {
      label: "ड्राफ्ट / अनुमोदित",
      value: draftCount + approvedCount,
      sub: `${draftCount} ड्राफ्ट • ${approvedCount} अनुमोदित`,
      href: "/admin/news",
    },
    {
      label: "सक्रिय Reporters व Admins",
      value: `${activeReportersCount} / ${activeAdminsCount}`,
      sub: "Reporters / Admins",
      href: "/admin/users",
    },
    {
      label: "ई-पेपर संस्करण",
      value: epapers.length,
      sub: "डिजिटल ई-पेपर",
      href: "/admin/epaper",
    },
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

  const recentSubmissions = articles
    .filter(
      (a) =>
        a.status === "submitted" ||
        a.status === "in_review" ||
        a.status === "revision_requested" ||
        a.status === "approved" ||
        a.status === "rejected",
    )
    .slice(0, 6);

  const latestPublished = articles
    .filter((a) => a.status === "published")
    .slice(0, 5);

  const canAccessDesk = hasAnyPermission(activeRole, [
    "news:review",
    "news:approve",
    "news:reject",
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-foreground">
            संपादकीय डैशबोर्ड (Dashboard)
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-muted">
            सक्रिय भूमिका:{" "}
            <strong className="text-foreground">
              {ROLE_METADATA[activeRole].label} ({ROLE_METADATA[activeRole].hindiLabel})
            </strong>{" "}
            • नीचे प्रदर्शित सभी आँकड़े सर्वर डेटाबेस से लाइव लोड किए गए हैं।
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {hasPermission(activeRole, "api_pool:manage") && (
            <Link
              href="/admin/api-manager"
              className="min-h-[38px] inline-flex items-center rounded-lg bg-[#0c306a] px-4 py-2 text-xs font-bold text-white hover:opacity-95"
            >
              🔑 API Manager (एपीआई पूल)
            </Link>
          )}
          {canAccessDesk && (
            <Link
              href="/admin/reporter-desk"
              className="min-h-[38px] inline-flex items-center rounded-lg bg-[#e30900] px-4 py-2 text-xs font-bold text-white hover:opacity-95"
            >
              रिपोर्टर डेस्क समीक्षा ({pendingCount})
            </Link>
          )}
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
      <section aria-label="लाइव CMS आँकड़े" className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {stats.map((st) => (
          <Link
            key={st.label}
            href={st.href}
            className="rounded-xl border border-border bg-surface p-4 hover:border-accent/50 transition-colors"
          >
            <p className="text-xs font-medium text-muted">{st.label}</p>
            <p className="mt-2 font-serif text-2xl sm:text-3xl font-bold text-foreground tabular-nums">
              {isLoadingCms ? "…" : st.value}
            </p>
            <p className="mt-1 text-[11px] text-accent">{st.sub}</p>
          </Link>
        ))}
      </section>

      {/* Editorial Workflow Summary & Quick Actions */}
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
            {canAccessDesk && (
              <Link
                href="/admin/reporter-desk"
                className="rounded-lg border border-accent/40 bg-accent-muted/40 px-3.5 py-2.5 text-accent hover:border-accent"
              >
                📥 रिपोर्टर डेस्क समीक्षा ({pendingCount})
              </Link>
            )}
            {hasPermission(activeRole, "users:manage") && (
              <>
                <Link
                  href="/admin/reporters"
                  className="rounded-lg border border-border bg-background px-3.5 py-2.5 hover:border-accent hover:text-accent"
                >
                  🎯 रिपोर्टर प्रबंधन व असाइन ({activeReportersCount})
                </Link>
                <Link
                  href="/admin/users"
                  className="rounded-lg border border-border bg-background px-3.5 py-2.5 hover:border-accent hover:text-accent"
                >
                  👥 उपयोगकर्ता व पदानुक्रम ({userSummary?.totalUsers ?? users.length})
                </Link>
              </>
            )}
            {hasPermission(activeRole, "news:create") && (
              <Link href="/admin/news/create" className="rounded-lg border border-border bg-background px-3.5 py-2.5 hover:border-accent hover:text-accent">
                ✍ नया लेख तैयार करें
              </Link>
            )}
            {hasPermission(activeRole, "newsroom:view") && (
              <Link href="/admin/ai-newsroom" className="rounded-lg border border-border bg-background px-3.5 py-2.5 hover:border-accent hover:text-accent">
                🤖 AI न्यूज़रूम (RSS + AI)
              </Link>
            )}
            {hasPermission(activeRole, "api_pool:manage") && (
              <Link href="/admin/api-manager" className="rounded-lg border border-[#cddefc] bg-[#eef4ff] px-3.5 py-2.5 text-[#0c306a] hover:border-[#0c306a]">
                🔑 API Manager (Gemini पूल व सोशल APIs)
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
          </div>
        </section>
      </div>

      {/* Reporter Submissions Queue + Latest Published + Live Audit Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-4 rounded-2xl border border-border bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2.5">
            <h2 className="font-serif text-lg font-bold text-foreground">
              हालिया रिपोर्टर सबमिशन
            </h2>
            {canAccessDesk && (
              <Link href="/admin/reporter-desk" className="text-xs font-semibold text-accent hover:underline">
                समीक्षा कतार →
              </Link>
            )}
          </div>
          {recentSubmissions.length === 0 ? (
            <p className="py-4 text-xs text-muted">
              अभी समीक्षा हेतु कोई रिपोर्टर सबमिशन प्रतीक्षारत नहीं है।
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {recentSubmissions.map((art) => (
                <li key={art.id} className="py-2.5 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href="/admin/reporter-desk"
                      className="font-semibold text-xs text-foreground hover:text-accent line-clamp-1"
                    >
                      {art.title}
                    </Link>
                    <p className="text-[11px] text-muted mt-0.5 truncate">
                      {art.author} • {art.categoryName}
                    </p>
                  </div>
                  <ArticleStatusBadge status={art.status ?? "submitted"} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="lg:col-span-4 rounded-2xl border border-border bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2.5">
            <h2 className="font-serif text-lg font-bold text-foreground">
              नवीनतम प्रकाशित समाचार
            </h2>
            <Link href="/admin/news" className="text-xs font-semibold text-accent hover:underline">
              प्रबंधन खोलें →
            </Link>
          </div>
          {latestPublished.length === 0 ? (
            <p className="py-4 text-xs text-muted">
              अभी कोई लाइव प्रकाशित समाचार नहीं है। नया लेख बनाएं या अनुमोदित रिपोर्ट प्रकाशित करें।
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {latestPublished.map((art) => (
                <li key={art.id} className="py-2.5 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/admin/news/${art.id}/edit`}
                      className="font-semibold text-xs text-foreground hover:text-accent line-clamp-1"
                    >
                      {art.title}
                    </Link>
                    <p className="text-[11px] text-muted mt-0.5 truncate">
                      {art.categoryName} • {art.author} • {art.publishedTimeLabel}
                    </p>
                  </div>
                  <ArticleStatusBadge status={art.status} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="lg:col-span-4 rounded-2xl border border-border bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2.5">
            <h2 className="font-serif text-lg font-bold text-foreground">
              हालिया गतिविधि (Audit Log)
            </h2>
            {hasPermission(activeRole, "activity:view") && (
              <Link href="/admin/activity" className="text-xs font-semibold text-accent hover:underline">
                पूरा लॉग →
              </Link>
            )}
          </div>
          {activityEvents.length === 0 ? (
            <p className="py-4 text-xs text-muted">
              अभी तक कोई गतिविधि लॉग दर्ज नहीं हुआ है।
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {activityEvents.slice(0, 6).map((ev) => (
                <li key={ev.id} className="py-2.5 space-y-0.5">
                  <p className="text-xs font-semibold text-foreground">{ev.action}</p>
                  <p className="text-[11px] text-muted">
                    {ev.userName} • {ev.module} • {ev.timestampLabel}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
