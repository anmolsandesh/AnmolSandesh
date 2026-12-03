"use client";

import { useState } from "react";
import { useAdmin } from "@/lib/admin/admin-context";
import { hasPermission } from "@/lib/admin/permissions";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import type { CategoryConfig } from "@/types/news";

export default function AdminCategoriesPage() {
  const { activeRole, categories, upsertCategory, toggleCategoryEnabled } =
    useAdmin();
  const canManage = hasPermission(activeRole, "categories:manage");

  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [subcategoriesText, setSubcategoriesText] = useState("");
  const [toggleTargetSlug, setToggleTargetSlug] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [saving, setSaving] = useState(false);

  function startEdit(cat: CategoryConfig) {
    setEditingSlug(cat.slug);
    setName(cat.name);
    setSlug(cat.slug);
    setDescription(cat.description);
    setSubcategoriesText(
      (cat.subcategories ?? []).map((s) => `${s.name}|${s.slug}`).join("\n"),
    );
  }

  function resetForm() {
    setEditingSlug(null);
    setName("");
    setSlug("");
    setDescription("");
    setSubcategoriesText("");
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !name.trim() || !slug.trim()) return;
    setNotice("");
    setErrorMsg("");
    setSaving(true);

    const cleanSlug = slug.trim().toLowerCase().replace(/\s+/g, "-");
    const parsedSubs = subcategoriesText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [subName, subSlug] = line.split("|").map((p) => p.trim());
        const resolvedSubSlug =
          subSlug ||
          subName.toLowerCase().replace(/[^a-z0-9-]/g, "") ||
          `sub-${Date.now()}`;
        return {
          name: subName,
          slug: resolvedSubSlug,
          href: `/category/${cleanSlug}?sub=${resolvedSubSlug}`,
        };
      });

    const existing = categories.find((c) => c.slug === editingSlug);
    try {
      await upsertCategory(
        {
          slug: cleanSlug,
          name: name.trim(),
          href: existing?.href ?? `/category/${cleanSlug}`,
          description: description.trim() || `${name.trim()} समाचार श्रेणी`,
          isEnabled: existing?.isEnabled ?? true,
          subcategories: parsedSubs.length > 0 ? parsedSubs : undefined,
        },
        !editingSlug,
      );
      setNotice(`श्रेणी “${name.trim()}” सफलतापूर्वक सहेजी गई।`);
      resetForm();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "श्रेणी सहेजने में त्रुटि हुई।",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-4">
        <h1 className="font-serif text-2xl font-bold text-foreground">
          श्रेणी और उप-श्रेणी प्रबंधन (Categories)
        </h1>
        <p className="mt-1 text-xs text-muted">
          मौजूदा पब्लिक श्रेणी URLs सुरक्षित रहते हुए डेमो CMS में श्रेणियाँ व उप-श्रेणियाँ प्रबंधित करें।
        </p>
      </div>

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
        <div
          tabIndex={0}
          role="region"
          aria-label="श्रेणी सूची"
          className="lg:col-span-7 overflow-auto rounded-2xl border border-border bg-surface"
        >
          <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[540px]">
            <thead className="bg-background border-b border-border text-xs text-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">श्रेणी नाम</th>
                <th scope="col" className="px-3 py-3 font-semibold">स्लग / URL</th>
                <th scope="col" className="px-3 py-3 font-semibold">उप-श्रेणियाँ</th>
                <th scope="col" className="px-3 py-3 font-semibold">स्थिति</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right">कार्य</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {categories.map((cat) => {
                const enabled = cat.isEnabled ?? true;
                return (
                  <tr key={cat.slug}>
                    <th scope="row" className="px-4 py-3 font-semibold text-foreground">
                      {cat.name}
                    </th>
                    <td className="px-3 py-3 text-xs text-muted">{cat.href}</td>
                    <td className="px-3 py-3 text-xs text-muted">
                      {cat.subcategories?.length ?? 0}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          enabled
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-200"
                            : "bg-zinc-100 text-zinc-700 border-zinc-300 dark:bg-zinc-800 dark:text-zinc-300"
                        }`}
                      >
                        {enabled ? "सक्रिय" : "निष्क्रिय"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-2 text-xs">
                      {canManage && (
                        <>
                          <button
                            type="button"
                            onClick={() => startEdit(cat)}
                            className="rounded border border-border px-2.5 py-1 font-semibold hover:border-accent cursor-pointer"
                          >
                            संपादित
                          </button>
                          <button
                            type="button"
                            onClick={() => setToggleTargetSlug(cat.slug)}
                            className="rounded border border-border px-2.5 py-1 text-muted hover:text-foreground cursor-pointer"
                          >
                            {enabled ? "निष्क्रिय करें" : "सक्रिय करें"}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <form
          onSubmit={handleSave}
          className="lg:col-span-5 rounded-2xl border border-border bg-surface p-5 space-y-4"
        >
          <h2 className="font-serif text-lg font-bold text-foreground border-b border-border pb-2">
            {editingSlug ? `श्रेणी संपादित करें (${editingSlug})` : "नई श्रेणी जोड़ें"}
          </h2>

          <div>
            <label htmlFor="cat-name" className="block text-xs font-semibold mb-1">
              श्रेणी नाम <span className="text-accent">*</span>
            </label>
            <input
              id="cat-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="जैसे: स्वास्थ्य एवं जीवनशैली"
              className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="cat-slug" className="block text-xs font-semibold mb-1">
              स्लग (Slug) <span className="text-accent">*</span>
            </label>
            <input
              id="cat-slug"
              type="text"
              required
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="health-lifestyle"
              className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="cat-desc" className="block text-xs font-semibold mb-1">
              विवरण (Description)
            </label>
            <textarea
              id="cat-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="cat-subs" className="block text-xs font-semibold mb-1">
              उप-श्रेणियाँ (प्रारूप: नाम|slug, प्रति पंक्ति एक)
            </label>
            <textarea
              id="cat-subs"
              rows={4}
              value={subcategoriesText}
              onChange={(e) => setSubcategoriesText(e.target.value)}
              placeholder={"योग और आयुर्वेद|yoga\nपोषण|nutrition"}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={!canManage || saving}
              className="min-h-[40px] rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white hover:opacity-95 cursor-pointer disabled:opacity-40"
            >
              {saving ? "सहेजा जा रहा..." : editingSlug ? "बदलाव सहेजें" : "श्रेणी जोड़ें"}
            </button>
            {editingSlug && (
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
        open={Boolean(toggleTargetSlug)}
        title="श्रेणी स्थिति बदलें"
        description="क्या आप इस श्रेणी की सक्रिय/निष्क्रिय स्थिति बदलना चाहते हैं?"
        onCancel={() => setToggleTargetSlug(null)}
        onConfirm={async () => {
          if (toggleTargetSlug) {
            setErrorMsg("");
            try {
              await toggleCategoryEnabled(toggleTargetSlug);
              setNotice("श्रेणी स्थिति अपडेट की गई।");
            } catch (err: unknown) {
              setErrorMsg(
                err instanceof Error ? err.message : "स्थिति बदलने में त्रुटि हुई।",
              );
            }
          }
          setToggleTargetSlug(null);
        }}
      />
    </div>
  );
}
