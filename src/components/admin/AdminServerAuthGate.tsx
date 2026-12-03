import type { ReactNode } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AdminProvider } from "@/lib/admin/admin-context";
import { canAccessAdminPath } from "@/lib/auth/rbac";
import { getServerSession } from "@/lib/auth/session";
import { AdminForbiddenView } from "./AdminForbiddenView";
import { AdminShell } from "./AdminShell";

export async function AdminServerAuthGate({ children }: { children: ReactNode }) {
  await connection();
  const headerStore = await headers();
  const pathname = headerStore.get("x-admin-pathname") ?? "/admin/dashboard";
  const session = await getServerSession();

  // Login route stays accessible when unauthenticated; redirect authenticated staff cleanly
  if (pathname === "/admin/login") {
    if (session.authenticated && session.user) {
      redirect("/admin/dashboard");
    }
    return <AdminProvider initialSession={null}>{children}</AdminProvider>;
  }

  // Server-side enforcement: unauthenticated/expired/revoked/inactive users cannot access /admin/*
  if (!session.authenticated || !session.user) {
    redirect("/admin/login");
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
