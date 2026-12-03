"use client";

import { useState } from "react";
import { useAdmin } from "@/lib/admin/admin-context";
import { hasPermission } from "@/lib/admin/permissions";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import type { BreakingNewsItem } from "@/types/news";

export default function AdminBreakingNewsPage() {
  const {
    activeRole,
    breakingItems,
    categories,
    upsertBreakingItem,
    toggleBreakingActive,
    deleteBreakingItem,
  } = useAdmin();

  const canManage = hasPermission(activeRole, "breaking:manage");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [headline, setHeadline] = useState("");
  const [categoryLabel, setCategoryLabel] = useState("देश");
  const [href, setHref] = useState("/news");
  const [priority, setPriority] = useState<"high" | "normal">("high");
  const [startsAt, setStartsAt] = useState("2026-12-03T06:00");
  const [endsAt, setEndsAt] = useState("2026-12-03T23:59");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [saving, setSaving] = useState(false);

  function startEdit(item: BreakingNewsItem) {
    setEditingId(item.id);
    setHeadline(item.headline);
    setCategoryLabel(item.categoryLabel);
    setHref(item.href);
    setPriority(item.priority ?? "normal");
    setStartsAt(item.startsAt ?? "2026-12-03T06:00");
    setEndsAt(item.endsAt ?? "2026-12-03T23:59");
  }

  function resetForm() {
    setEditingId(null);
    setHeadline("");
    setCategoryLabel("देश");
    setHref("/news");
    setPriority("high");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !headline.trim()) return;
    setNotice("");
    setErrorMsg("");
    setSaving(true);
    try {
      await upsertBreakingItem(
        {
          id: editingId ?? `brk-${Date.now()}`,
          headline: headline.trim(),
          categoryLabel,
          href: href.trim() || "/news",
          priority,
          isActive: true,
          startsAt,
          endsAt,
          isSample: false,
        },
        !editingId,
      );
      setNotice("ब्रेकिंग न्यूज़ टिकर आइटम सफलतापूर्वक अपडेट किया गया।");
      resetForm();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "ब्रेकिंग न्यूज़ अपडेट करने में त्रुटि हुई।",
      );
    } finally {
      setSaving(false);
    }
  }

  const activeItems = breakingItems.filter((b) => b.isActive !== false);

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-4">
        <h1 className="font-serif text-2xl font-bold text-foreground">
          ब्रेकिंग न्यूज़ टिकर प्रबंधन (Breaking News)
        </h1>
        <p className="mt-1 text-xs text-muted">
          टिकर हेडलाइन, प्राथमिकता, समय-सीमा और लाइव प्रीव्यू प्रबंधित करें।
        </p>
      </div>

      {/* Live Ticker Preview */}
      <section aria-label="टिकर लाइव प्रीव्यू" className="rounded-xl overflow-hidden border border-border">
        <div className="bg-[#7f1d1d] text-white px-4 py-2.5 flex items-center gap-3 overflow-x-auto no-scrollbar">
          <span className="rounded bg-[#fbbf24] text-[#1a1816] px-2 py-0.5 text-[11px] font-extrabold shrink-0">
            प्रीव्यू टिकर
          </span>
          <div className="flex items-center gap-6 whitespace-nowrap text-xs font-medium">
            {activeItems.length > 0 ? (
              activeItems.map((item) => (
                <span key={item.id} className="inline-flex items-center gap-2">
                  <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] text-[#fde68a]">
                    {item.categoryLabel}
                  </span>
                  <span>{item.headline}</span>
                </span>
              ))
            ) : (
              <span className="text-white/75">कोई सक्रिय ब्रेकिंग हेडलाइन नहीं है।</span>
            )}
          </div>
        </div>
      </section>

      {errorMsg && (
        <p role="alert" className="rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/40 px-4 py-2 text-xs font-semibold text-red-900 dark:text-red-200">
          {errorMsg}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
          {notice}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-3">
          {breakingItems.map((item) => {
            const active = item.isActive !== false;
            return (
              <div
                key={item.id}
                className="rounded-xl border border-border bg-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="rounded bg-accent-muted px-2 py-0.5 font-bold text-accent">
                      {item.categoryLabel}
                    </span>
                    <span className="rounded border border-border px-2 py-0.5 font-semibold">
                      प्राथमिकता: {item.priority === "high" ? "उच्च (High)" : "सामान्य"}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-semibold ${
                        active ? "bg-emerald-100 text-emerald-800" : "bg-zinc-200 text-zinc-700"
                      }`}
                    >
                      {active ? "सक्रिय" : "निष्क्रिय"}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-foreground">{item.headline}</p>
                  <p className="text-[11px] text-muted">
                    समय: {item.startsAt ?? "—"} से {item.endsAt ?? "—"}
                  </p>
                </div>

                {canManage && (
                  <div className="flex items-center gap-2 shrink-0 text-xs">
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="rounded border border-border px-2.5 py-1 font-semibold hover:border-accent cursor-pointer"
                    >
                      संपादित
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={async () => {
                        setErrorMsg("");
                        try {
                          await toggleBreakingActive(item.id);
                        } catch (err: unknown) {
                          setErrorMsg(
                            err instanceof Error ? err.message : "स्थिति बदलने में त्रुटि।",
                          );
                        }
                      }}
                      className="rounded border border-border px-2.5 py-1 text-muted hover:text-foreground cursor-pointer disabled:opacity-50"
                    >
                      {active ? "रोकें" : "सक्रिय करें"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteId(item.id)}
                      className="rounded border border-red-300 px-2.5 py-1 text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      हटाएं
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-2xl border border-border bg-surface p-5 space-y-4"
        >
          <h2 className="font-serif text-lg font-bold text-foreground border-b border-border pb-2">
            {editingId ? "ब्रेकिंग टिकर संपादित करें" : "नई ब्रेकिंग हेडलाइन जोड़ें"}
          </h2>

          <div>
            <label htmlFor="brk-headline" className="block text-xs font-semibold mb-1">
              टिकर हेडलाइन <span className="text-accent">*</span>
            </label>
            <textarea
              id="brk-headline"
              rows={3}
              required
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="brk-cat" className="block text-xs font-semibold mb-1">
                श्रेणी लेबल
              </label>
              <select
                id="brk-cat"
                value={categoryLabel}
                onChange={(e) => setCategoryLabel(e.target.value)}
                className="w-full min-h-[38px] rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
              >
                {categories.map((c) => (
                  <option key={c.slug} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="brk-prio" className="block text-xs font-semibold mb-1">
                प्राथमिकता
              </label>
              <select
                id="brk-prio"
                value={priority}
                onChange={(e) => setPriority(e.target.value as "high" | "normal")}
                className="w-full min-h-[38px] rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
              >
                <option value="high">उच्च (High)</option>
                <option value="normal">सामान्य (Normal)</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="brk-href" className="block text-xs font-semibold mb-1">
              लक्ष्य लिंक (URL)
            </label>
            <input
              id="brk-href"
              type="text"
              value={href}
              onChange={(e) => setHref(e.target.value)}
              className="w-full min-h-[38px] rounded-lg border border-border bg-background px-3 py-1.5 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="brk-start" className="block text-xs font-semibold mb-1">
                प्रारंभ समय
              </label>
              <input
                id="brk-start"
                type="datetime-local"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className="w-full min-h-[38px] rounded-lg border border-border bg-background px-2 py-1 text-xs"
              />
            </div>
            <div>
              <label htmlFor="brk-end" className="block text-xs font-semibold mb-1">
                समाप्ति समय
              </label>
              <input
                id="brk-end"
                type="datetime-local"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                className="w-full min-h-[38px] rounded-lg border border-border bg-background px-2 py-1 text-xs"
              />
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={!canManage || saving}
              className="min-h-[40px] rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-40"
            >
              {saving ? "सहेजा जा रहा..." : editingId ? "अपडेट करें" : "टिकर में जोड़ें"}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="min-h-[40px] rounded-lg border border-border px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                रद्द करें
              </button>
            )}
          </div>
        </form>
      </div>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="ब्रेकिंग आइटम हटाएं"
        description="क्या आप इस ब्रेकिंग न्यूज़ टिकर आइटम को हटाना चाहते हैं?"
        destructive
        onCancel={() => setDeleteId(null)}
        onConfirm={async () => {
          if (deleteId) {
            setErrorMsg("");
            try {
              await deleteBreakingItem(deleteId);
              setNotice("ब्रेकिंग न्यूज़ आइटम हटाया गया।");
            } catch (err: unknown) {
              setErrorMsg(
                err instanceof Error ? err.message : "हटाने में त्रुटि हुई।",
              );
            }
          }
          setDeleteId(null);
        }}
      />
    </div>
  );
}
