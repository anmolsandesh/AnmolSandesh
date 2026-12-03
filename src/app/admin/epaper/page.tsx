"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useAdmin } from "@/lib/admin/admin-context";
import { hasPermission } from "@/lib/admin/permissions";
import { EpaperStatusBadge } from "@/components/admin/StatusBadge";

export default function AdminEpaperListPage() {
  const { activeRole, epapers, updateEpaperStatus } = useAdmin();
  const canManage = hasPermission(activeRole, "epaper:manage");
  const [statusNotice, setStatusNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-foreground">
            ई-पेपर प्रबंधन (E-Paper Management)
          </h1>
          <p className="mt-1 text-xs text-muted">
            मौजूदा पब्लिक ई-पेपर रीडर के साथ संगत डेमो संस्करण प्रबंधन।
          </p>
        </div>

        {canManage && (
          <Link
            href="/admin/epaper/create"
            className="min-h-[40px] inline-flex items-center rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white hover:opacity-95"
          >
            + नया ई-पेपर संस्करण
          </Link>
        )}
      </div>

      {statusNotice && (
        <div
          role={statusNotice.type === "err" ? "alert" : "status"}
          className={`rounded-lg border px-4 py-2 text-xs font-semibold ${
            statusNotice.type === "err"
              ? "border-red-300 bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-200"
              : "border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
          }`}
        >
          {statusNotice.text}
        </div>
      )}

      <div
        tabIndex={0}
        role="region"
        aria-label="ई-पेपर संस्करण सूची"
        className="overflow-auto rounded-2xl border border-border bg-surface shadow-xs"
      >
        <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[740px]">
          <thead className="bg-background border-b border-border text-xs text-muted">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">कवर व तिथि</th>
              <th scope="col" className="px-3 py-3 font-semibold">संस्करण / शहर</th>
              <th scope="col" className="px-3 py-3 font-semibold">पृष्ठ</th>
              <th scope="col" className="px-3 py-3 font-semibold">स्थिति</th>
              <th scope="col" className="px-4 py-3 font-semibold text-right">कार्य</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {epapers.map((ed) => (
              <tr key={ed.id} className="hover:bg-background/60">
                <th scope="row" className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 aspect-[3/4] rounded overflow-hidden border border-border bg-white shrink-0">
                      <Image
                        src={ed.coverUrl}
                        alt={ed.editionName}
                        width={60}
                        height={80}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div>
                      <p className="font-bold text-foreground">{ed.publicationDate}</p>
                      <p className="text-[11px] text-muted">{ed.editionNumber ?? "दैनिक अंक"}</p>
                    </div>
                  </div>
                </th>
                <td className="px-3 py-3 text-xs text-muted">
                  <p className="font-semibold text-foreground">{ed.editionName}</p>
                  <p>{ed.cityEdition ?? "भोपाल"}</p>
                </td>
                <td className="px-3 py-3 text-xs font-semibold">{ed.pageCount} पृष्ठ</td>
                <td className="px-3 py-3">
                  <EpaperStatusBadge status={ed.status} />
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap space-x-2 text-xs">
                  <Link
                    href={`/admin/epaper/${ed.id}/edit`}
                    className="rounded border border-border px-2.5 py-1 font-semibold hover:border-accent"
                  >
                    संपादित / पृष्ठ क्रम
                  </Link>
                  <Link
                    href={`/epaper/${ed.publicationDate}`}
                    target="_blank"
                    className="rounded border border-border px-2.5 py-1 text-muted hover:text-foreground"
                  >
                    रीडर प्रीव्यू ↗
                  </Link>
                  {canManage && (
                    <button
                      type="button"
                      disabled={busyId === ed.id}
                      onClick={async () => {
                        setBusyId(ed.id);
                        setStatusNotice(null);
                        try {
                          const next = ed.status === "published" ? "draft" : "published";
                          await updateEpaperStatus(ed.id, next);
                          setStatusNotice({
                            type: "ok",
                            text: `ई-पेपर (${ed.publicationDate}) स्थिति ${next} में अपडेट हुई।`,
                          });
                        } catch (err: unknown) {
                          setStatusNotice({
                            type: "err",
                            text: err instanceof Error ? err.message : "स्थिति अपडेट विफल हुई।",
                          });
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="rounded border border-border px-2.5 py-1 font-semibold text-accent hover:border-accent cursor-pointer disabled:opacity-50"
                    >
                      {busyId === ed.id
                        ? "..."
                        : ed.status === "published"
                          ? "अप्रकाशित करें"
                          : "प्रकाशित करें"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
