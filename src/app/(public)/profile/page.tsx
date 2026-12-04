import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ROLE_METADATA, isCmsStaffRole } from "@/lib/admin/permissions";
import { resolveDefaultDashboardPath } from "@/lib/auth/route-guard";
import { getServerSession } from "@/lib/auth/session";
import { ProfileLogoutButton } from "@/components/profile/ProfileLogoutButton";

export const metadata: Metadata = {
  title: "मेरा प्रोफ़ाइल | अनमोल संदेश",
  robots: { index: false, follow: false },
};

function formatDateHindi(iso: string | null): string {
  if (!iso) return "प्रथम सत्र";
  try {
    return new Intl.DateTimeFormat("hi-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

async function UserProfileContent() {
  await connection();
  const session = await getServerSession();

  if (!session.authenticated || !session.user) {
    redirect("/api/auth/google?entry=public&next=/profile");
  }

  const user = session.user;
  const roleMeta = ROLE_METADATA[user.role];
  const dashboardHref = resolveDefaultDashboardPath(user.role);
  const canAccessStaffOrReporterDashboard =
    user.role === "reporter" || isCmsStaffRole(user.role);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:py-12 space-y-6">
      <div className="rounded-2xl border border-border bg-surface p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 border-b border-border pb-6">
          <div className="size-16 rounded-full bg-[#0c306a] text-white flex items-center justify-center font-serif text-2xl font-bold shrink-0 overflow-hidden">
            {user.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.avatarUrl}
                alt={user.name}
                className="size-16 object-cover rounded-full"
              />
            ) : (
              user.name.charAt(0).toUpperCase()
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <h1 className="font-serif text-2xl font-bold text-foreground truncate">
              {user.name}
            </h1>
            <p className="text-sm text-muted truncate">{user.email}</p>
            <div className="pt-1 flex flex-wrap items-center gap-2">
              <span className="inline-flex rounded-full bg-accent-muted border border-accent/25 px-3 py-0.5 text-xs font-bold text-accent">
                {roleMeta.label} • {roleMeta.hindiLabel}
              </span>
              <span className="inline-flex rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                ✓ Google सत्यापित खाता
              </span>
            </div>
          </div>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
          <div className="rounded-xl border border-border bg-background p-4 space-y-1">
            <dt className="text-xs font-semibold text-muted">पदनाम / खाता श्रेणी</dt>
            <dd className="font-semibold text-foreground">
              {user.designation ?? roleMeta.hindiLabel}
            </dd>
          </div>

          <div className="rounded-xl border border-border bg-background p-4 space-y-1">
            <dt className="text-xs font-semibold text-muted">अंतिम लॉगिन</dt>
            <dd className="font-semibold text-foreground">
              {formatDateHindi(user.lastLoginAt)}
            </dd>
          </div>

          {user.assignedAdminName && (
            <div className="sm:col-span-2 rounded-xl border border-border bg-background p-4 space-y-1">
              <dt className="text-xs font-semibold text-muted">पर्यवेक्षक Admin</dt>
              <dd className="font-semibold text-foreground">{user.assignedAdminName}</dd>
            </div>
          )}
        </dl>

        <div className="rounded-xl border border-border bg-background p-4 text-xs text-muted leading-relaxed">
          {user.role === "end_user" ? (
            <p>
              यह आपका सामान्य अनमोल संदेश पाठक खाता (End User) है। यदि आपको संवाददाता
              (Reporter) या संपादकीय भूमिका चाहिए, तो कृपया अनमोल संदेश प्रशासन से संपर्क करें।
            </p>
          ) : (
            <p>{roleMeta.description}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex flex-wrap gap-2.5">
            {canAccessStaffOrReporterDashboard && (
              <Link
                href={dashboardHref}
                className="min-h-[40px] inline-flex items-center rounded-lg bg-[#0c306a] px-4 py-2 text-xs font-bold text-white hover:opacity-95"
              >
                {user.role === "reporter"
                  ? "रिपोर्टर डैशबोर्ड खोलें →"
                  : "CMS डैशबोर्ड खोलें →"}
              </Link>
            )}
            <Link
              href="/"
              className="min-h-[40px] inline-flex items-center rounded-lg border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:border-accent"
            >
              मुख्य पृष्ठ पर जाएं
            </Link>
          </div>

          <ProfileLogoutButton />
        </div>
      </div>
    </div>
  );
}

export default function UserProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-3xl px-4 py-12 text-center text-sm text-muted">
          प्रोफ़ाइल लोड हो रही है...
        </div>
      }
    >
      <UserProfileContent />
    </Suspense>
  );
}
