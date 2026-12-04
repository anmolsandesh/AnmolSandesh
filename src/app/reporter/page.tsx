import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { resolveDefaultDashboardPath } from "@/lib/auth/route-guard";
import { getServerSession } from "@/lib/auth/session";
import { ReporterDashboardClient } from "@/components/reporter/ReporterDashboardClient";

export const metadata: Metadata = {
  title: "रिपोर्टर डैशबोर्ड | अनमोल संदेश",
  robots: { index: false, follow: false },
};

async function ReporterGate() {
  await connection();
  const session = await getServerSession();

  if (!session.authenticated || !session.user) {
    redirect("/admin/login?next=/reporter");
  }

  if (session.user.role === "end_user") {
    redirect(resolveDefaultDashboardPath("end_user"));
  }

  return <ReporterDashboardClient user={session.user} />;
}

export default function ReporterDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center p-6 text-sm text-muted">
          रिपोर्टर पोर्टल लोड हो रहा है...
        </div>
      }
    >
      <ReporterGate />
    </Suspense>
  );
}
