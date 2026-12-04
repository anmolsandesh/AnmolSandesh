import type { ReactNode } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AdminProvider } from "@/lib/admin/admin-context";
import { canAccessAdminPath } from "@/lib/auth/rbac";
import { resolveDefaultDashboardPath } from "@/lib/auth/route-guard";
import { getServerSession } from "@/lib/auth/session";
import { AdminForbiddenView } from "./AdminForbiddenView";
import { AdminShell } from "./AdminShell";

export async function AdminServerAuthGate({ children }: { children: ReactNode }) {
  await connection();
  const headerStore = await headers();
  const pathname = headerStore.get("x-admin-pathname") ?? "/admin/dashboard";
  const session = await getServerSession();

  // Login route stays accessible when unauthenticated; redirect authenticated users by server role
  if (pathname === "/admin/login") {
    if (session.authenticated && session.user) {
      redirect(resolveDefaultDashboardPath(session.user.role));
    }
    return <AdminProvider initialSession={null}>{children}</AdminProvider>;
  }

  // Server-side enforcement: unauthenticated/expired/revoked/inactive users cannot access /admin/*
  if (!session.authenticated || !session.user) {
    redirect("/admin/login");
  }

  // Reporters and End Users have dedicated portals (/reporter, /profile) and never access Admin CMS
  if (session.user.role === "reporter" || session.user.role === "end_user") {
    redirect(resolveDefaultDashboardPath(session.user.role));
  }

  // Server-side RBAC check per admin path before rendering protected modules
  if (!canAccessAdminPath(session.user, pathname)) {
    return (
      <AdminProvider initialSession={session.user}>
        <AdminShell>
          <AdminForbiddenView
            roleLabel={`${session.user.roleLabel} (${session.user.roleHindiLabel})`}
            pathname={pathname}
          />
        </AdminShell>
      </AdminProvider>
    );
  }

  return (
    <AdminProvider initialSession={session.user}>
      <AdminShell>{children}</AdminShell>
    </AdminProvider>
  );
}
