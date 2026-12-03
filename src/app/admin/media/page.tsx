"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { useAdmin } from "@/lib/admin/admin-context";
import { hasPermission } from "@/lib/admin/permissions";
import type { MediaItem } from "@/types/admin";

export default function AdminMediaPage() {
  const {
    activeRole,
    mediaItems,
    uploadMediaFile,
    updateMediaItem,
    deleteMediaItem,
  } = useAdmin();
  const canManage = hasPermission(activeRole, "media:manage");

  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | MediaItem["mediaType"]>("all");
  const [selectedId, setSelectedId] = useState<string>(mediaItems[0]?.id ?? "");
  const [notice, setNotice] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [uploading, setUploading] = useState(false);
  const [savingMeta, setSavingMeta] = useState(false);
  const [metaEdits, setMetaEdits] = useState<
    Record<string, { altText: string; caption: string; attribution: string }>
  >({});

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return mediaItems.filter((item) => {
      if (q && !item.filename.toLowerCase().includes(q)) return false;
      if (typeFilter !== "all" && item.mediaType !== typeFilter) return false;
      return true;
    });
  }, [mediaItems, query, typeFilter]);

  const selectedItem =
    mediaItems.find((m) => m.id === selectedId) ?? filtered[0] ?? null;

  const selectedEdit = selectedItem
    ? metaEdits[selectedItem.id] ?? {
        altText: selectedItem.altText,
        caption: selectedItem.caption,
        attribution: selectedItem.attribution,
      }
    : null;

  async function handleFileUpload(files: FileList | null) {
    if (!files || files.length === 0 || !canManage) return;
    setNotice("");
    setErrorMsg("");
    setUploading(true);
    let uploadedCount = 0;
    try {
      for (const file of Array.from(files)) {
        const saved = await uploadMediaFile(file);
        setSelectedId(saved.id);
        uploadedCount++;
      }
      setNotice(`${uploadedCount} मीडिया फ़ाइल सफलतापूर्वक अपलोड व सत्यापित की गई।`);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "मीडिया अपलोड विफल हुआ (SVG प्रतिबंधित या सर्वर स्टोरेज अनुपलब्ध हो सकता है)।",
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-foreground">
            मीडिया लाइब्रेरी (Media Library)
          </h1>
          <p className="mt-1 text-xs text-muted">
            नोट: अपलोड इंटरफ़ेस केवल स्थानीय ब्राउज़र प्रीव्यू हेतु है; फ़ाइलें सर्वर पर स्थायी रूप से सेव नहीं होतीं।
          </p>
        </div>

        {canManage && (
          <label className="min-h-[40px] inline-flex items-center rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white hover:opacity-95 cursor-pointer">
            {uploading ? "अपलोड व सत्यापन जारी..." : "+ मीडिया फ़ाइल अपलोड करें"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif,application/pdf"
              multiple
              disabled={uploading}
              onChange={(e) => void handleFileUpload(e.target.files)}
              className="sr-only"
            />
          </label>
        )}
      </div>

      {errorMsg && (
        <p role="alert" className="rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs font-semibold text-red-900 dark:text-red-200">
          {errorMsg}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-lg border border-blue-300 bg-blue-50 dark:bg-blue-950/40 px-4 py-2.5 text-xs font-semibold text-blue-900 dark:text-blue-200">
          {notice}
        </p>
      )}

      {/* Search & Filter */}
      <search>
        <div className="rounded-xl border border-border bg-surface p-3.5 flex flex-wrap gap-3 items-center">
          <label htmlFor="media-search" className="sr-only">
            फ़ाइल नाम से खोजें
          </label>
          <input
            id="media-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="फ़ाइल नाम (filename) से खोजें..."
            className="flex-1 min-w-[200px] min-h-[38px] rounded-lg border border-border bg-background px-3 py-1.5 text-xs"
          />

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", "सभी"],
                ["image", "चित्र (Images)"],
                ["graphic", "ग्राफ़िक्स (SVG)"],
                ["pdf", "PDF"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                aria-pressed={typeFilter === val}
                onClick={() => setTypeFilter(val)}
                className={`min-h-[34px] rounded-full px-3 py-1 text-xs font-semibold border cursor-pointer ${
                  typeFilter === val
                    ? "bg-accent text-white border-accent"
                    : "bg-background text-foreground border-border hover:border-accent"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </search>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Media Grid */}
        <div className="lg:col-span-8">
          {filtered.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {filtered.map((item) => {
                const isSelected = selectedItem?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={`text-left rounded-xl border bg-surface overflow-hidden transition-all cursor-pointer ${
                      isSelected
                        ? "border-accent ring-2 ring-accent/30"
                        : "border-border hover:border-accent/50"
                    }`}
                  >
                    <div className="aspect-video bg-background relative flex items-center justify-center overflow-hidden">
                      {item.mediaType === "pdf" ? (
                        <span className="text-xs font-bold text-accent">📄 PDF दस्तावेज़</span>
                      ) : (
                        <Image
                          src={item.url}
                          alt={item.altText}
                          width={400}
                          height={225}
                          className="w-full h-full object-cover"
                        />
                      )}
                      {item.isLocalPreviewOnly && (
                        <span className="absolute top-1.5 right-1.5 rounded bg-amber-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          स्थानीय प्रीव्यू
                        </span>
                      )}
                    </div>
                    <div className="p-2.5">
                      <p className="text-xs font-semibold text-foreground truncate">
                        {item.filename}
                      </p>
                      <p className="text-[11px] text-muted">{item.sizeLabel}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted">
              कोई मीडिया आइटम नहीं मिला।
            </div>
          )}
        </div>

        {/* Selected File Inspector */}
        <aside className="lg:col-span-4 rounded-2xl border border-border bg-surface p-5 space-y-4">
          <h2 className="font-serif text-lg font-bold text-foreground border-b border-border pb-2">
            फ़ाइल विवरण व मेटाडेटा
          </h2>

          {selectedItem ? (
            <div className="space-y-3 text-xs">
              <div className="aspect-video rounded-lg overflow-hidden border border-border bg-background flex items-center justify-center">
                {selectedItem.mediaType === "pdf" ? (
                  <a
                    href={selectedItem.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-accent hover:underline"
                  >
                    PDF प्रीव्यू खोलें ↗
                  </a>
                ) : (
                  <Image
                    src={selectedItem.url}
                    alt={selectedItem.altText}
                    width={400}
                    height={225}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>

              <dl className="grid grid-cols-2 gap-2 text-[11px] bg-background rounded-lg p-3 border border-border">
                <div>
                  <dt className="text-muted">फ़ाइल नाम</dt>
                  <dd className="font-semibold truncate">{selectedItem.filename}</dd>
                </div>
                <div>
                  <dt className="text-muted">आकार / आयाम</dt>
                  <dd className="font-semibold">
                    {selectedItem.sizeLabel} • {selectedItem.dimensions}
                  </dd>
                </div>
              </dl>

              <div>
                <label htmlFor="med-alt" className="block font-semibold mb-1">
                  Alt टेक्स्ट
                </label>
                <input
                  id="med-alt"
                  type="text"
                  disabled={!canManage}
                  value={selectedEdit?.altText ?? ""}
                  onChange={(e) =>
                    setMetaEdits((prev) => ({
                      ...prev,
                      [selectedItem.id]: {
                        ...selectedEdit!,
                        altText: e.target.value,
                      },
                    }))
                  }
                  className="w-full min-h-[36px] rounded-lg border border-border bg-background px-2.5 py-1.5"
                />
              </div>

              <div>
                <label htmlFor="med-cap" className="block font-semibold mb-1">
                  कैप्शन
                </label>
                <input
                  id="med-cap"
                  type="text"
                  disabled={!canManage}
                  value={selectedEdit?.caption ?? ""}
                  onChange={(e) =>
                    setMetaEdits((prev) => ({
                      ...prev,
                      [selectedItem.id]: {
                        ...selectedEdit!,
                        caption: e.target.value,
                      },
                    }))
                  }
                  className="w-full min-h-[36px] rounded-lg border border-border bg-background px-2.5 py-1.5"
                />
              </div>

              <div>
                <label htmlFor="med-attr" className="block font-semibold mb-1">
                  एट्रिब्यूशन (Credit)
                </label>
                <input
                  id="med-attr"
                  type="text"
                  disabled={!canManage}
                  value={selectedEdit?.attribution ?? ""}
                  onChange={(e) =>
                    setMetaEdits((prev) => ({
                      ...prev,
                      [selectedItem.id]: {
                        ...selectedEdit!,
                        attribution: e.target.value,
                      },
                    }))
                  }
                  className="w-full min-h-[36px] rounded-lg border border-border bg-background px-2.5 py-1.5"
                />
              </div>

              {canManage && selectedEdit && (
                <div className="pt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={savingMeta}
                    onClick={async () => {
                      setSavingMeta(true);
                      setErrorMsg("");
                      setNotice("");
                      try {
                        await updateMediaItem({
                          ...selectedItem,
                          ...selectedEdit,
                        });
                        setNotice("मीडिया मेटाडेटा सहेजा गया।");
                      } catch (err: unknown) {
                        setErrorMsg(
                          err instanceof Error ? err.message : "मेटाडेटा अपडेट विफल रहा।",
                        );
                      } finally {
                        setSavingMeta(false);
                      }
                    }}
                    className="min-h-[36px] flex-1 rounded-lg bg-accent px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    {savingMeta ? "सहेजा जा रहा..." : "मेटाडेटा सहेजें"}
                  </button>
                  <button
                    type="button"
                    disabled={savingMeta}
                    onClick={async () => {
                      setSavingMeta(true);
                      setErrorMsg("");
                      setNotice("");
                      try {
                        await deleteMediaItem(selectedItem.id);
                        setNotice("मीडिया फ़ाइल हटाई गई।");
                      } catch (err: unknown) {
                        setErrorMsg(
                          err instanceof Error ? err.message : "फ़ाइल हटाने में त्रुटि।",
                        );
                      } finally {
                        setSavingMeta(false);
                      }
                    }}
                    className="min-h-[36px] rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                  >
                    हटाएं
                  </button>
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-muted">विवरण देखने के लिए कोई मीडिया चुनें।</p>
          )}
        </aside>
      </div>
    </div>
  );
}
