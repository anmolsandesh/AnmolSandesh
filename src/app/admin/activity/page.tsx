"use client";

import { useMemo, useState } from "react";
import { useAdmin } from "@/lib/admin/admin-context";
import { ROLE_METADATA } from "@/lib/admin/permissions";

export default function AdminActivityPage() {
  const { activityEvents, sessionUser } = useAdmin();
  const [moduleFilter, setModuleFilter] = useState("all");
  const isLiveSession = Boolean(sessionUser);

  const modules = useMemo(
    () => Array.from(new Set(activityEvents.map((e) => e.module))),
    [activityEvents],
  );

  const filtered =
    moduleFilter === "all"
      ? activityEvents
      : activityEvents.filter((e) => e.module === moduleFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-foreground">
            संपादकीय गतिविधि लॉग (Activity Log)
          </h1>
          <p className="mt-1 text-xs text-muted">
            {isLiveSession
              ? "MySQL डेटाबेस (`activity_logs`) में दर्ज वास्तविक सुरक्षा व संपादकीय ऑडिट इवेंट।"
              : "नीचे प्रदर्शित लॉग इवेंट स्थानीय पूर्वावलोकन (Preview Data) हेतु हैं।"}
          </p>
        </div>

        <div>
          <label htmlFor="act-module-filter" className="sr-only">
            मॉड्यूल फ़िल्टर
          </label>
          <select
            id="act-module-filter"
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            className="min-h-[38px] rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold"
          >
            <option value="all">सभी मॉड्यूल ({activityEvents.length})</option>
            {modules.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-label="गतिविधि लॉग तालिका"
        className="overflow-auto rounded-2xl border border-border bg-surface shadow-xs"
      >
        <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[680px]">
          <thead className="bg-background border-b border-border text-xs text-muted">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">उपयोगकर्ता</th>
              <th scope="col" className="px-3 py-3 font-semibold">गतिविधि (Action)</th>
              <th scope="col" className="px-3 py-3 font-semibold">मॉड्यूल</th>
              <th scope="col" className="px-3 py-3 font-semibold">दिनांक व समय</th>
              <th scope="col" className="px-4 py-3 font-semibold">स्थिति</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.map((ev) => (
              <tr key={ev.id}>
                <th scope="row" className="px-4 py-3 font-normal">
                  <p className="font-semibold text-foreground">{ev.userName}</p>
                  <p className="text-[11px] text-muted">{ROLE_METADATA[ev.userRole].label}</p>
                </th>
                <td className="px-3 py-3">
                  <p className="font-medium text-foreground">{ev.action}</p>
                  {ev.details && <p className="text-[11px] text-muted">{ev.details}</p>}
                </td>
                <td className="px-3 py-3 text-xs text-muted whitespace-nowrap">{ev.module}</td>
                <td className="px-3 py-3 text-xs text-muted whitespace-nowrap">
                  {ev.timestampLabel}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      ev.status === "success"
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-200"
                        : ev.status === "warning"
                          ? "bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950 dark:text-orange-200"
                          : "bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950 dark:text-blue-200"
                    }`}
                  >
                    {ev.status === "success"
                      ? isLiveSession
                        ? "सफल"
                        : "सफल (Demo)"
                      : ev.status === "warning"
                        ? isLiveSession
                          ? "चेतावनी"
                          : "चेतावनी (Demo)"
                        : isLiveSession
                          ? "सूचना"
                          : "सूचना (Demo)"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
