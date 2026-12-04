"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { AuthenticatedUserDTO } from "@/lib/auth/types";
import { resolveDefaultDashboardPath } from "@/lib/auth/route-guard";

interface SessionApiPayload {
  ok?: boolean;
  data?: {
    authenticated?: boolean;
    user?: AuthenticatedUserDTO | null;
  };
}

export function HeaderProfileMenu() {
  const pathname = usePathname();
  const router = useRouter();
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [user, setUser] = useState<AuthenticatedUserDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session?optional=1", { cache: "no-store" })
      .then((res) => res.json() as Promise<SessionApiPayload>)
      .then((payload) => {
        if (!active) return;
        if (payload?.ok && payload.data?.authenticated && payload.data.user) {
          setUser(payload.data.user);
        } else {
          setUser(null);
        }
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [pathname]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
      }
    }
    function handlePointerDown(e: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, []);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      setUser(null);
      setOpen(false);
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const dashboardHref = user ? resolveDefaultDashboardPath(user.role) : "/profile";
  const dashboardLabel =
    user?.role === "reporter"
      ? "रिपोर्टर डैशबोर्ड (Dashboard)"
      : user?.role === "end_user"
        ? "डैशबोर्ड (मेरा खाता)"
        : "CMS डैशबोर्ड (Dashboard)";

  const initialChar = user?.name?.trim().charAt(0).toUpperCase() ?? "U";

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={menuId}
        aria-label={user ? `${user.name} खाता मेनू` : "लॉगिन व प्रोफ़ाइल मेनू"}
        className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-2.5 py-1.5 min-h-[38px] text-xs font-semibold text-foreground hover:border-accent hover:text-accent transition-colors shadow-2xs cursor-pointer"
      >
        {user ? (
          <span className="inline-flex items-center justify-center size-6 rounded-full bg-[#0c306a] text-white text-[11px] font-bold overflow-hidden">
            {user.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.avatarUrl}
                alt={user.name}
                className="size-6 object-cover rounded-full"
              />
            ) : (
              initialChar
            )}
          </span>
        ) : (
          <svg
            className="size-5 text-foreground"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="12" cy="8" r="4" />
            <path d="M4 20c0-3.3 3.6-6 8-6s8 2.7 8 6" />
          </svg>
        )}

        <span className="hidden sm:inline max-w-[110px] truncate">
          {loading ? "खाता" : user ? user.name.split(" ")[0] : "लॉगिन"}
        </span>

        <svg
          className={`size-3.5 text-muted transition-transform ${open ? "rotate-180" : ""}`}
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
            clipRule="evenodd"
          />
        </svg>
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="उपयोगकर्ता खाता विकल्प"
          className="absolute right-0 mt-2 w-64 rounded-xl border border-border bg-surface text-foreground shadow-xl py-2 z-50"
        >
          {user ? (
            <>
              <div className="px-4 py-2.5 border-b border-border space-y-0.5">
                <p className="text-xs font-bold text-foreground truncate">{user.name}</p>
                <p className="text-[11px] text-muted truncate">{user.email}</p>
                <span className="inline-block mt-1 rounded-full bg-accent-muted px-2 py-0.5 text-[10px] font-bold text-accent">
                  {user.roleLabel}
                </span>
              </div>

              <div className="py-1">
                <Link
                  role="menuitem"
                  href="/profile"
                  onClick={() => setOpen(false)}
                  className="block px-4 py-2 text-xs font-semibold hover:bg-accent-muted hover:text-accent transition-colors"
                >
                  My Profile (मेरा प्रोफ़ाइल)
                </Link>

                <Link
                  role="menuitem"
                  href={dashboardHref}
                  onClick={() => setOpen(false)}
                  className="block px-4 py-2 text-xs font-semibold hover:bg-accent-muted hover:text-accent transition-colors"
                >
                  {dashboardLabel}
                </Link>
              </div>

              <div className="border-t border-border pt-1 mt-1 px-2">
                <button
                  type="button"
                  role="menuitem"
                  disabled={loggingOut}
                  onClick={handleLogout}
                  className="w-full text-left rounded-lg px-2.5 py-2 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer disabled:opacity-50"
                >
                  {loggingOut ? "लॉगआउट हो रहा है..." : "Logout (लॉगआउट)"}
                </button>
              </div>
            </>
          ) : (
            <div className="px-3 py-1.5 space-y-1.5">
              <p className="px-1 text-[11px] font-semibold text-muted">
                अनमोल संदेश खाता
              </p>
              <a
                role="menuitem"
                href={`/api/auth/google?entry=public&next=${encodeURIComponent(pathname || "/")}`}
                onClick={() => setOpen(false)}
                className="flex items-center justify-center gap-2 w-full rounded-lg bg-[#0c306a] px-3 py-2 text-xs font-bold text-white hover:opacity-95 transition-opacity"
              >
                Login with Google
              </a>
              <a
                role="menuitem"
                href={`/api/auth/google?entry=public&mode=signup&next=${encodeURIComponent(pathname || "/")}`}
                onClick={() => setOpen(false)}
                className="flex items-center justify-center gap-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-bold text-foreground hover:border-accent hover:text-accent transition-colors"
              >
                Sign Up with Google
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
