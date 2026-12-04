"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAdmin } from "@/lib/admin/admin-context";
import {
  hasAnyPermission,
  ROLE_METADATA,
} from "@/lib/admin/permissions";
import type { AdminPermission } from "@/types/admin";

interface NavItem {
  label: string;
  href: string;
  requiredPermissions: AdminPermission[];
}

const ADMIN_NAV_ITEMS: NavItem[] = [
  { label: "डैशबोर्ड (Dashboard)", href: "/admin/dashboard", requiredPermissions: ["dashboard:view"] },
  { label: "रिपोर्टर डेस्क / संपादकीय समीक्षा", href: "/admin/reporter-desk", requiredPermissions: ["news:review", "news:approve", "news:reject"] },
  { label: "रिपोर्टर प्रबंधन व असाइन", href: "/admin/reporters", requiredPermissions: ["users:manage"] },
  { label: "AI न्यूज़रूम (RSS + AI)", href: "/admin/ai-newsroom", requiredPermissions: ["newsroom:view"] },
  { label: "API Manager (एपीआई पूल)", href: "/admin/api-manager", requiredPermissions: ["api_pool:manage"] },
  { label: "समाचार प्रबंधन (News)", href: "/admin/news", requiredPermissions: ["news:view"] },
  { label: "नया समाचार लिखें", href: "/admin/news/create", requiredPermissions: ["news:create"] },
  { label: "श्रेणियाँ (Categories)", href: "/admin/categories", requiredPermissions: ["categories:manage"] },
  { label: "मीडिया लाइब्रेरी (Media)", href: "/admin/media", requiredPermissions: ["media:view"] },
  { label: "ई-पेपर प्रबंधन", href: "/admin/epaper", requiredPermissions: ["epaper:view"] },
  { label: "ब्रेकिंग न्यूज़ टिकर", href: "/admin/breaking-news", requiredPermissions: ["breaking:manage"] },
  { label: "उपयोगकर्ता व भूमिकाएं", href: "/admin/users", requiredPermissions: ["users:manage"] },
  { label: "गतिविधि लॉग (Activity)", href: "/admin/activity", requiredPermissions: ["activity:view"] },
  { label: "सेटिंग्स (Settings)", href: "/admin/settings", requiredPermissions: ["settings:manage"] },
];

function getBreadcrumbs(pathname: string): Array<{ label: string; href?: string }> {
  const crumbs: Array<{ label: string; href?: string }> = [
    { label: "CMS", href: "/admin/dashboard" },
  ];
  const segments = pathname.replace(/^\/admin\/?/, "").split("/").filter(Boolean);
  const labelMap: Record<string, string> = {
    dashboard: "डैशबोर्ड",
    "reporter-desk": "रिपोर्टर डेस्क",
    reporters: "रिपोर्टर प्रबंधन व असाइन",
    "ai-newsroom": "AI न्यूज़रूम",
    news: "समाचार प्रबंधन",
    create: "नया बनाएं",
    edit: "संपादित करें",
    categories: "श्रेणियाँ",
    media: "मीडिया लाइब्रेरी",
    epaper: "ई-पेपर प्रबंधन",
    "breaking-news": "ब्रेकिंग न्यूज़",
    users: "उपयोगकर्ता प्रबंधन",
    activity: "गतिविधि लॉग",
    settings: "सेटिंग्स",
    "api-manager": "API Manager",
    login: "लॉगिन",
  };

  let acc = "/admin";
  segments.forEach((seg, idx) => {
    acc += `/${seg}`;
    const isLast = idx === segments.length - 1;
    crumbs.push({
      label: labelMap[seg] ?? seg,
      href: isLast ? undefined : acc,
    });
  });

  return crumbs;
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const {
    sessionUser,
    activeRole,
    activeUser,
    isLoadingCms,
    cmsError,
    refreshCmsData,
    logout,
  } = useAdmin();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState({
    holdDraftCount: 0,
    reporterPendingCount: 0,
    newsroomNewCount: 0,
    totalNotifications: 0,
  });

  const fetchNotifications = useCallback(async () => {
    if (!sessionUser) return;
    try {
      const res = await fetch("/api/admin/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const text = await res.text();
      const json = JSON.parse(text) as {
        ok?: boolean;
        data?: {
          holdDraftCount: number;
          reporterPendingCount: number;
          newsroomNewCount: number;
          totalNotifications: number;
        };
      };
      if (json.ok && json.data) {
        setNotifications(json.data);
      }
    } catch {
      // Ignore background notification polling failures cleanly
    }
  }, [sessionUser]);

  useEffect(() => {
    if (!sessionUser) return;
    let active = true;
    const initTimer = setTimeout(() => {
      if (active) void fetchNotifications();
    }, 0);
    const interval = setInterval(() => {
      if (active) void fetchNotifications();
    }, 45_000);
    return () => {
      active = false;
      clearTimeout(initTimer);
      clearInterval(interval);
    };
  }, [sessionUser, pathname, fetchNotifications]);

  if (pathname === "/admin/login") {
    return <div className="min-h-dvh bg-background text-foreground">{children}</div>;
  }

  const visibleNavItems = ADMIN_NAV_ITEMS.filter((item) => {
    if (sessionUser) {
      return item.requiredPermissions.some(
        (p) => sessionUser.permissions.includes(p),
      );
    }
    return hasAnyPermission(activeRole, item.requiredPermissions);
  });
  const breadcrumbs = getBreadcrumbs(pathname);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="min-h-dvh flex bg-background text-foreground">
      {sidebarOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/50"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="एडमिन नेविगेशन"
        className={`fixed lg:sticky top-0 left-0 z-50 h-dvh w-68 shrink-0 bg-[#081c3d] text-[#f1f5f9] border-r border-white/10 flex flex-col transition-transform lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between gap-2">
          <Link href="/admin/dashboard" className="flex items-center gap-2.5 min-w-0">
            <span className="h-9 rounded-lg bg-white px-1.5 py-1 flex items-center justify-center shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/brand/anmol-sandesh-logo.png"
                alt="अनमोल संदेश"
                className="h-7 w-auto object-contain"
              />
            </span>
            <div className="min-w-0">
              <p className="font-serif text-sm font-bold text-white truncate">
                अनमोल संदेश CMS
              </p>
              <p className="text-[11px] text-[#cddefc] truncate">न्यूज़रूम एडमिन डेस्क</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="साइडबार बंद करें"
            className="lg:hidden p-1.5 rounded hover:bg-white/10 text-white cursor-pointer"
          >
            ✕
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleNavItems.map((item) => {
            const active =
              pathname === item.href ||
              (item.href !== "/admin/dashboard" &&
                item.href !== "/admin/news/create" &&
                pathname.startsWith(`${item.href}/`) &&
                !pathname.endsWith("/create"));

            const badgeCount =
              item.href === "/admin/reporter-desk"
                ? notifications.reporterPendingCount
                : item.href === "/admin/ai-newsroom"
                  ? notifications.newsroomNewCount
                  : item.href === "/admin/news"
                    ? notifications.holdDraftCount
                    : 0;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-xs sm:text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#0c306a] border-l-4 border-[#e30900] text-white font-semibold"
                    : "text-[#cbd5e1] hover:bg-white/10 hover:text-white"
                }`}
              >
                <span className="truncate">{item.label}</span>
                {badgeCount > 0 && (
                  <span className="shrink-0 rounded-full bg-[#e30900] px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">
                    {badgeCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-2 text-xs">
          <div className="rounded-lg bg-white/5 px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-emerald-400 font-semibold">
              सत्यापित सर्वर सत्र
            </p>
            <p className="font-semibold text-white truncate">{activeUser.name}</p>
            {activeUser.email && (
              <p className="text-[11px] text-[#c7bfb5] truncate">{activeUser.email}</p>
            )}
            <p className="text-[11px] text-[#fbbf24]">
              {ROLE_METADATA[activeRole].label} ({ROLE_METADATA[activeRole].hindiLabel})
            </p>
          </div>
          <div className="flex items-center justify-between gap-2">
            <Link
              href="/"
              className="flex-1 text-center rounded-md border border-white/20 px-2 py-1.5 text-xs font-medium text-white hover:bg-white/10"
            >
              वेबसाइट ↗
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="rounded-md border border-red-400/40 px-2.5 py-1.5 text-xs font-medium text-red-200 hover:bg-red-950/60 disabled:opacity-60 cursor-pointer"
            >
              {loggingOut ? "बंद हो रहा..." : "लॉगआउट"}
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-surface border-b border-border px-3 sm:px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="एडमिन मेनू खोलें"
                className="lg:hidden inline-flex items-center justify-center size-9 rounded-lg border border-border bg-background text-foreground cursor-pointer"
              >
                ☰
              </button>

              <nav aria-label="Breadcrumb" className="text-xs text-muted flex flex-wrap items-center gap-1.5">
                {breadcrumbs.map((b, idx) => (
                  <span key={`${b.label}-${idx}`} className="inline-flex items-center gap-1.5">
                    {idx > 0 && <span aria-hidden="true">/</span>}
                    {b.href ? (
                      <Link href={b.href} className="hover:text-accent">
                        {b.label}
                      </Link>
                    ) : (
                      <span className="font-semibold text-foreground">{b.label}</span>
                    )}
                  </span>
                ))}
              </nav>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3 relative">
              {/* Notification Bell */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((prev) => !prev);
                    void fetchNotifications();
                  }}
                  aria-label="सूचनाएं और लंबित लेख देखें"
                  aria-expanded={notifOpen}
                  className="relative inline-flex items-center justify-center min-h-[34px] rounded-full border border-border bg-background px-2.5 py-1 text-xs font-bold text-foreground hover:border-accent cursor-pointer"
                >
                  <span aria-hidden="true">🔔</span>
                  {notifications.totalNotifications > 0 && (
                    <span className="ml-1.5 rounded-full bg-[#e30900] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                      {notifications.totalNotifications}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-72 sm:w-80 rounded-2xl border border-border bg-surface p-3.5 shadow-xl z-50 space-y-2.5">
                    <div className="flex items-center justify-between border-b border-border pb-2">
                      <p className="font-serif text-sm font-bold text-foreground">
                        संपादकीय सूचनाएं ({notifications.totalNotifications})
                      </p>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-xs text-muted hover:text-foreground cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                    <Link
                      href="/admin/news"
                      onClick={() => setNotifOpen(false)}
                      className="flex items-center justify-between rounded-xl border border-border bg-background px-3 py-2 text-xs hover:border-[#0c306a]"
                    >
                      <span className="font-semibold text-foreground">
                        होल्ड / ड्राफ्ट पर लेख (प्रकाशन हेतु)
                      </span>
                      <span className="rounded-full bg-[#0c306a] px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
                        {notifications.holdDraftCount}
                      </span>
                    </Link>
                    <Link
                      href="/admin/reporter-desk"
                      onClick={() => setNotifOpen(false)}
                      className="flex items-center justify-between rounded-xl border border-border bg-background px-3 py-2 text-xs hover:border-[#e30900]"
                    >
                      <span className="font-semibold text-foreground">
                        रिपोर्टर डेस्क (लंबित समीक्षाएं)
                      </span>
                      <span className="rounded-full bg-[#e30900] px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
                        {notifications.reporterPendingCount}
                      </span>
                    </Link>
                    <Link
                      href="/admin/ai-newsroom?tab=articles"
                      onClick={() => setNotifOpen(false)}
                      className="flex items-center justify-between rounded-xl border border-border bg-background px-3 py-2 text-xs hover:border-[#0c306a]"
                    >
                      <span className="font-semibold text-foreground">
                        AI न्यूज़ रूम (नई आयातित खबरें)
                      </span>
                      <span className="rounded-full bg-amber-600 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
                        {notifications.newsroomNewCount}
                      </span>
                    </Link>
                  </div>
                )}
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1 text-xs font-semibold text-foreground">
                <span className="size-2 rounded-full bg-emerald-500" aria-hidden="true" />
                {ROLE_METADATA[activeRole].label}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="min-h-[34px] rounded-lg border border-border px-3 py-1 text-xs font-semibold text-foreground hover:border-accent hover:text-accent disabled:opacity-60 cursor-pointer"
              >
                {loggingOut ? "लॉगआउट..." : "लॉगआउट"}
              </button>
            </div>
          </div>

          <div
            role="note"
            className="mt-2 rounded-md border border-border bg-background px-3 py-1.5 text-[11px] text-muted flex flex-wrap items-center justify-between gap-2"
          >
            <span>
              <strong>CMS API व प्रमाणीकरण स्थिति:</strong> सत्र व RBAC सर्वर-सत्यापित हैं;
              सभी CMS मॉड्यूल REST APIs से जुड़े हैं।
            </span>
            {isLoadingCms && (
              <span className="text-accent font-semibold">डेटा सिंक हो रहा है...</span>
            )}
          </div>
          {cmsError && (
            <div
              role="alert"
              className="mt-2 rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-3 py-1.5 text-[11px] text-amber-950 dark:text-amber-200 flex items-center justify-between gap-2"
            >
              <span>{cmsError}</span>
              <button
                type="button"
                onClick={() => void refreshCmsData()}
                className="underline font-semibold cursor-pointer shrink-0"
              >
                पुनः प्रयास करें
              </button>
            </div>
          )}
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
