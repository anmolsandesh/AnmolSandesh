"use client";

import { useState } from "react";
import { useAdmin } from "@/lib/admin/admin-context";
import { hasPermission } from "@/lib/admin/permissions";
import type { SiteSettingsDraft } from "@/types/admin";

export default function AdminSettingsPage() {
  const { activeRole, settings, saveSettings } = useAdmin();
  const canManage = hasPermission(activeRole, "settings:manage");

  const [draft, setDraft] = useState<SiteSettingsDraft>(settings);
  const [notice, setNotice] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    setNotice("");
    setErrorMsg("");
    setSaving(true);
    try {
      const updated = await saveSettings(draft);
      setDraft(updated);
      setNotice("वेबसाइट व संपादकीय सेटिंग्स सफलतापूर्वक सहेजी गईं।");
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "सेटिंग्स सहेजने में त्रुटि हुई।",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-4">
        <h1 className="font-serif text-2xl font-bold text-foreground">
          वेबसाइट और संपादकीय सेटिंग्स (Settings)
        </h1>
        <p className="mt-1 text-xs text-muted">
          यह फ़ॉर्म मौजूदा प्रोडक्शन कॉन्फ़िगरेशन को ओवरराइट नहीं करता; केवल CMS सेटिंग्स ड्राफ्ट प्रीव्यू प्रदर्शित करता है।
        </p>
      </div>

      {!canManage && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs text-amber-900 dark:text-amber-200"
        >
          सेटिंग्स संपादन केवल Super Admin और Administrator के लिए उपलब्ध है।
        </div>
      )}

      {errorMsg && (
        <p role="alert" className="rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs font-semibold text-red-900 dark:text-red-200">
          {errorMsg}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
          {notice}
        </p>
      )}

      <form onSubmit={handleSubmit} className="space-y-6 max-w-4xl">
        {/* Identity & Logo Placeholder */}
        <section className="rounded-2xl border border-border bg-surface p-5 space-y-4">
          <h2 className="font-serif text-lg font-bold text-foreground border-b border-border pb-2">
            ब्रांड पहचान व लोगो प्लेसहोल्डर
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
            <div className="rounded-xl border border-dashed border-border bg-background p-4 text-center">
              <div className="mx-auto size-12 rounded-lg bg-[#0c306a] text-white flex items-center justify-center font-serif font-bold text-xl">
                {draft.logoLabel}
              </div>
              <p className="mt-2 text-[11px] text-muted">लोगो प्लेसहोल्डर</p>
            </div>

            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="set-name" className="block text-xs font-semibold mb-1">
                  वेबसाइट नाम (हिंदी)
                </label>
                <input
                  id="set-name"
                  type="text"
                  disabled={!canManage}
                  value={draft.siteName}
                  onChange={(e) => setDraft({ ...draft, siteName: e.target.value })}
                  className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-en-name" className="block text-xs font-semibold mb-1">
                  अंग्रेजी नाम
                </label>
                <input
                  id="set-en-name"
                  type="text"
                  disabled={!canManage}
                  value={draft.englishName}
                  onChange={(e) => setDraft({ ...draft, englishName: e.target.value })}
                  className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-tagline" className="block text-xs font-semibold mb-1">
                  टैगलाइन
                </label>
                <input
                  id="set-tagline"
                  type="text"
                  disabled={!canManage}
                  value={draft.tagline}
                  onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
                  className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-logo-lbl" className="block text-xs font-semibold mb-1">
                  मोनोग्राम अक्षर
                </label>
                <input
                  id="set-logo-lbl"
                  type="text"
                  maxLength={3}
                  disabled={!canManage}
                  value={draft.logoLabel}
                  onChange={(e) => setDraft({ ...draft, logoLabel: e.target.value })}
                  className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="set-desc" className="block text-xs font-semibold mb-1">
              वेबसाइट विवरण
            </label>
            <textarea
              id="set-desc"
              rows={2}
              disabled={!canManage}
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>
        </section>

        {/* Contact & Editorial Desk */}
        <section className="rounded-2xl border border-border bg-surface p-5 space-y-4">
          <h2 className="font-serif text-lg font-bold text-foreground border-b border-border pb-2">
            संपर्क व संपादकीय विवरण
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-email" className="block text-xs font-semibold mb-1">
                संपर्क ईमेल
              </label>
              <input
                id="set-email"
                type="email"
                disabled={!canManage}
                value={draft.contactEmail}
                onChange={(e) => setDraft({ ...draft, contactEmail: e.target.value })}
                className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="set-phone" className="block text-xs font-semibold mb-1">
                संपर्क फ़ोन
              </label>
              <input
                id="set-phone"
                type="text"
                disabled={!canManage}
                value={draft.contactPhone}
                onChange={(e) => setDraft({ ...draft, contactPhone: e.target.value })}
                className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="set-ed-desk" className="block text-xs font-semibold mb-1">
                संपादकीय डेस्क नाम
              </label>
              <input
                id="set-ed-desk"
                type="text"
                disabled={!canManage}
                value={draft.editorialDeskName}
                onChange={(e) =>
                  setDraft({ ...draft, editorialDeskName: e.target.value })
                }
                className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="set-ed-email" className="block text-xs font-semibold mb-1">
                संपादकीय ईमेल
              </label>
              <input
                id="set-ed-email"
                type="email"
                disabled={!canManage}
                value={draft.editorialEmail}
                onChange={(e) =>
                  setDraft({ ...draft, editorialEmail: e.target.value })
                }
                className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="set-addr" className="block text-xs font-semibold mb-1">
              कार्यालय पता
            </label>
            <input
              id="set-addr"
              type="text"
              disabled={!canManage}
              value={draft.officeAddress}
              onChange={(e) => setDraft({ ...draft, officeAddress: e.target.value })}
              className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>
        </section>

        {/* Social Media & Default SEO */}
        <section className="rounded-2xl border border-border bg-surface p-5 space-y-4">
          <h2 className="font-serif text-lg font-bold text-foreground border-b border-border pb-2">
            सोशल मीडिया और डिफ़ॉल्ट SEO
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(
              [
                ["youtube", "YouTube URL"],
                ["twitter", "X (Twitter) URL"],
                ["facebook", "Facebook URL"],
                ["instagram", "Instagram URL"],
                ["whatsapp", "WhatsApp Channel URL"],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <label htmlFor={`set-soc-${key}`} className="block text-xs font-semibold mb-1">
                  {label}
                </label>
                <input
                  id={`set-soc-${key}`}
                  type="url"
                  disabled={!canManage}
                  value={draft.socialLinks[key]}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      socialLinks: { ...draft.socialLinks, [key]: e.target.value },
                    })
                  }
                  className="w-full min-h-[38px] rounded-lg border border-border bg-background px-3 py-1.5 text-xs"
                />
              </div>
            ))}
          </div>

          <div>
            <label htmlFor="set-seo-title" className="block text-xs font-semibold mb-1">
              डिफ़ॉल्ट SEO शीर्षक
            </label>
            <input
              id="set-seo-title"
              type="text"
              disabled={!canManage}
              value={draft.defaultSeoTitle}
              onChange={(e) => setDraft({ ...draft, defaultSeoTitle: e.target.value })}
              className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="set-seo-desc" className="block text-xs font-semibold mb-1">
              डिफ़ॉल्ट SEO विवरण
            </label>
            <textarea
              id="set-seo-desc"
              rows={2}
              disabled={!canManage}
              value={draft.defaultSeoDescription}
              onChange={(e) =>
                setDraft({ ...draft, defaultSeoDescription: e.target.value })
              }
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>
        </section>

        <button
          type="submit"
          disabled={!canManage || saving}
          className="min-h-[42px] rounded-lg bg-accent px-6 py-2.5 text-sm font-bold text-white hover:opacity-95 cursor-pointer disabled:opacity-40"
        >
          {saving ? "सहेजा जा रहा..." : "सेटिंग्स सहेजें"}
        </button>
      </form>
    </div>
  );
}
