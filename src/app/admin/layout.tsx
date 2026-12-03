import { Suspense } from "react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminServerAuthGate } from "@/components/admin/AdminServerAuthGate";

export const metadata: Metadata = {
  title: {
    default: "अनमोल संदेश CMS — संपादकीय डैशबोर्ड",
    template: "%s | अनमोल संदेश CMS",
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center p-6 text-sm text-muted">
          CMS सत्र सत्यापित हो रहा है...
        </div>
      }
    >
      <AdminServerAuthGate>{children}</AdminServerAuthGate>
    </Suspense>
  );
}
