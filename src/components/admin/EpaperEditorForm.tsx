"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAdmin } from "@/lib/admin/admin-context";
import { hasPermission } from "@/lib/admin/permissions";
import { EpaperStatusBadge } from "@/components/admin/StatusBadge";
import type { EPaperEdition, EPaperPage, EPaperStatus } from "@/types/news";

interface EpaperEditorFormProps {
  mode: "create" | "edit";
  editionId?: string;
}

export function EpaperEditorForm({ mode, editionId }: EpaperEditorFormProps) {
  const router = useRouter();
  const { activeRole, epapers, saveEpaperEdition, updateEpaperStatus } = useAdmin();

  const existing = useMemo(
    () => (editionId ? epapers.find((e) => e.id === editionId) : undefined),
    [epapers, editionId],
  );

  const [publicationDate, setPublicationDate] = useState(
    existing?.publicationDate ?? "2026-12-04",
  );
  const [editionName, setEditionName] = useState(
    existing?.editionName ?? "भोपाल एवं राष्ट्रीय मुख्य संस्करण",
  );
  const [editionNumber, setEditionNumber] = useState(
    existing?.editionNumber ?? "अंक 105 (डेमो)",
  );
  const [cityEdition, setCityEdition] = useState(
    existing?.cityEdition ?? "भोपाल",
  );
  const [coverUrl, setCoverUrl] = useState(
    existing?.coverUrl ?? "/images/epaper/2026-12-03/page-1.svg",
  );
  const [pdfUrl, setPdfUrl] = useState(existing?.pdfUrl ?? "");
  const [selectedLocalPdfName, setSelectedLocalPdfName] = useState("");
  const [allowDownload, setAllowDownload] = useState(
    existing?.allowDownload ?? false,
  );
  const [status, setStatus] = useState<EPaperStatus>(
    existing?.status ?? "draft",
  );
  const [pages, setPages] = useState<EPaperPage[]>(
    () =>
      existing?.pages ?? [
        {
          id: "pg-draft-1",
          pageNumber: 1,
          sectionLabel: "प्रथम पृष्ठ",
          title: "मुख्य पृष्ठ (डेमो प्रीव्यू)",
          imageUrl: "/images/epaper/2026-12-03/page-1.svg",
          thumbnailUrl: "/images/epaper/2026-12-03/page-1.svg",
          width: 600,
          height: 800,
        },
      ],
  );
  const [notice, setNotice] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [saving, setSaving] = useState(false);

  const canManage = hasPermission(activeRole, "epaper:manage");

  if (mode === "edit" && !existing) {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center space-y-3">
        <h1 className="font-serif text-xl font-bold">ई-पेपर संस्करण नहीं मिला</h1>
        <Link
          href="/admin/epaper"
          className="inline-flex rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white"
        >
          ई-पेपर सूची पर लौटें
        </Link>
      </div>
    );
  }

  function movePage(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= pages.length) return;
    const copy = [...pages];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    setPages(
      copy.map((p, idx) => ({
        ...p,
        pageNumber: idx + 1,
      })),
    );
  }

  function removePage(index: number) {
    if (pages.length <= 1) return;
    const next = pages
      .filter((_, i) => i !== index)
      .map((p, idx) => ({ ...p, pageNumber: idx + 1 }));
    setPages(next);
  }

  function handleAddPageFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const added: EPaperPage[] = Array.from(files).map((file, idx) => {
      const previewUrl = URL.createObjectURL(file);
      const nextNum = pages.length + idx + 1;
      return {
        id: `pg-local-${Date.now()}-${idx}`,
        pageNumber: nextNum,
        sectionLabel: `पृष्ठ ${nextNum}`,
        title: file.name,
        imageUrl: previewUrl,
        thumbnailUrl: previewUrl,
        width: 600,
        height: 800,
      };
    });
    setPages((prev) => [...prev, ...added]);
    setNotice(
      `${added.length} स्थानीय पृष्ठ छवि प्रीव्यू जोड़े गए (नोट: स्थायी अपलोड सर्वर स्टोरेज Phase 5 में जुड़ेगा)।`,
    );
  }

  async function handleSave(nextStatus: EPaperStatus = status) {
    if (!canManage) return;
    setNotice("");
    setErrorMsg("");
    setSaving(true);
    const resolvedId = existing?.id ?? `epaper-${publicationDate}`;
    const payload: EPaperEdition = {
      id: resolvedId,
      publicationDate,
      editionName: editionName.trim() || "भोपाल एवं राष्ट्रीय मुख्य संस्करण",
      editionNumber: editionNumber.trim() || undefined,
      cityEdition: cityEdition.trim() || "भोपाल",
      dateLabel: `${publicationDate} • ${pages.length} पृष्ठ`,
      pageCount: pages.length,
      coverUrl: pages[0]?.imageUrl ?? coverUrl,
      pdfUrl: pdfUrl.trim() || undefined,
      allowDownload: Boolean(pdfUrl.trim()) && allowDownload,
      status: nextStatus,
      pages: pages.map((p, idx) => ({ ...p, pageNumber: idx + 1 })),
      highlights: existing?.highlights ?? ["अनमोल संदेश डिजिटल ई-पेपर संस्करण"],
      editionsAvailable: existing?.editionsAvailable ?? [
        "भोपाल",
        "इंदौर",
        "जबलपुर",
        "ग्वालियर",
        "उज्जैन",
        "राष्ट्रीय",
      ],
      isSample: existing?.isSample ?? false,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    try {
      const saved = await saveEpaperEdition(payload, mode === "create");
      if (nextStatus !== saved.status) {
        await updateEpaperStatus(saved.id, nextStatus);
      }
      setStatus(nextStatus);
      setNotice(`ई-पेपर संस्करण (${nextStatus}) सफलतापूर्वक सहेजा गया।`);
      if (mode === "create") {
        router.push(`/admin/epaper/${saved.id}/edit`);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "ई-पेपर सहेजने में त्रुटि हुई।");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <h1 className="font-serif text-xl sm:text-2xl font-bold text-foreground">
              {mode === "create" ? "नया ई-पेपर संस्करण बनाएं" : "ई-पेपर संस्करण संपादित करें"}
            </h1>
            <EpaperStatusBadge status={status} />
          </div>
          <p className="text-xs text-muted">
            नोट: PDF चयन और पृष्ठ छवियाँ केवल स्थानीय ब्राउज़र प्रीव्यू हेतु हैं; सर्वर-साइड PDF रूपांतरण अभी जुड़ा नहीं है।
          </p>
        </div>

        <div className="flex items-center gap-2">
          {existing && (
            <Link
              href={`/epaper/${existing.publicationDate}`}
              className="min-h-[38px] inline-flex items-center rounded-lg border border-border bg-surface px-3.5 py-1.5 text-xs font-semibold hover:border-accent"
            >
              पब्लिक रीडर प्रीव्यू ↗
            </Link>
          )}
          <Link
            href="/admin/epaper"
            className="min-h-[38px] inline-flex items-center rounded-lg border border-border bg-background px-3.5 py-1.5 text-xs font-semibold hover:border-accent"
          >
            ← संस्करण सूची
          </Link>
        </div>
      </div>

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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5 rounded-2xl border border-border bg-surface p-5">
          <h2 className="font-serif text-lg font-bold text-foreground border-b border-border pb-2">
            संस्करण विवरण और फ़ाइल चयन
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ep-date" className="block text-xs font-semibold mb-1">
                प्रकाशन तिथि
              </label>
              <input
                id="ep-date"
                type="date"
                value={publicationDate}
                onChange={(e) => setPublicationDate(e.target.value)}
                className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="ep-city" className="block text-xs font-semibold mb-1">
                शहर संस्करण
              </label>
              <select
                id="ep-city"
                value={cityEdition}
                onChange={(e) => setCityEdition(e.target.value)}
                className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                {["भोपाल", "इंदौर", "जबलपुर", "ग्वालियर", "उज्जैन", "राष्ट्रीय"].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ep-name" className="block text-xs font-semibold mb-1">
                संस्करण नाम
              </label>
              <input
                id="ep-name"
                type="text"
                value={editionName}
                onChange={(e) => setEditionName(e.target.value)}
                className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="ep-number" className="block text-xs font-semibold mb-1">
                अंक संख्या
              </label>
              <input
                id="ep-number"
                type="text"
                value={editionNumber}
                onChange={(e) => setEditionNumber(e.target.value)}
                className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ep-cover" className="block text-xs font-semibold mb-1">
                कवर इमेज URL
              </label>
              <input
                id="ep-cover"
                type="text"
                value={coverUrl}
                onChange={(e) => setCoverUrl(e.target.value)}
                className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="ep-pdf-url" className="block text-xs font-semibold mb-1">
                डेमो PDF URL (वैकल्पिक)
              </label>
              <input
                id="ep-pdf-url"
                type="text"
                value={pdfUrl}
                onChange={(e) => setPdfUrl(e.target.value)}
                placeholder="/epaper/anmol-sandesh-demo-2026-12-03.pdf"
                className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ep-local-pdf" className="block text-xs font-semibold mb-1">
              स्थानीय PDF फ़ाइल चुनें (केवल UI डेमो — सर्वर रूपांतरण नहीं)
            </label>
            <input
              id="ep-local-pdf"
              type="file"
              accept="application/pdf"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  setSelectedLocalPdfName(f.name);
                  setNotice(`चयनित स्थानीय PDF: ${f.name} (केवल UI डेमो चयन)।`);
                }
              }}
              className="block w-full text-xs text-muted file:mr-3 file:rounded-lg file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-xs file:font-semibold"
            />
            {selectedLocalPdfName && (
              <p className="mt-1 text-[11px] text-accent">चयनित: {selectedLocalPdfName}</p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              id="ep-allow-dl"
              type="checkbox"
              checked={allowDownload}
              onChange={(e) => setAllowDownload(e.target.checked)}
              className="size-4 accent-accent"
            />
            <label htmlFor="ep-allow-dl" className="text-xs font-medium text-foreground">
              पाठकों को PDF डाउनलोड की अनुमति दें (केवल वैध PDF URL होने पर)
            </label>
          </div>

          <div className="pt-2 flex flex-wrap gap-2.5 border-t border-border">
            <button
              type="button"
              disabled={!canManage || saving}
              onClick={() => void handleSave("draft")}
              className="min-h-[38px] rounded-lg border border-border bg-background px-4 py-2 text-xs font-semibold hover:border-accent cursor-pointer disabled:opacity-40"
            >
              {saving ? "..." : "ड्राफ्ट सहेजें"}
            </button>
            <button
              type="button"
              disabled={!canManage || saving}
              onClick={() => void handleSave("published")}
              className="min-h-[38px] rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white hover:opacity-95 cursor-pointer disabled:opacity-40"
            >
              {saving ? "..." : "प्रकाशित करें (Publish)"}
            </button>
            <button
              type="button"
              disabled={!canManage || saving}
              onClick={() => void handleSave("archived")}
              className="min-h-[38px] rounded-lg border border-border text-muted px-4 py-2 text-xs font-semibold hover:text-foreground cursor-pointer disabled:opacity-40"
            >
              आर्काइव करें
            </button>
          </div>
        </div>

        {/* Page Management & Ordering */}
        <div className="lg:col-span-5 space-y-4 rounded-2xl border border-border bg-surface p-5">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <h2 className="font-serif text-lg font-bold text-foreground">
              पृष्ठ प्रबंधन व क्रम ({pages.length} पृष्ठ)
            </h2>
          </div>

          <div>
            <label htmlFor="ep-add-pages" className="block text-xs font-semibold mb-1">
              पृष्ठ छवियाँ जोड़ें (स्थानीय प्रीव्यू)
            </label>
            <input
              id="ep-add-pages"
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => handleAddPageFiles(e.target.files)}
              className="block w-full text-xs text-muted file:mr-3 file:rounded-lg file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-xs file:font-semibold"
            />
          </div>

          <ul className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
            {pages.map((page, index) => (
              <li
                key={page.id}
                className="flex items-center gap-3 rounded-xl border border-border bg-background p-2.5"
              >
                <div className="w-12 aspect-[3/4] rounded overflow-hidden border border-border bg-white shrink-0">
                  <Image
                    src={page.thumbnailUrl}
                    alt={`पृष्ठ ${page.pageNumber}`}
                    width={90}
                    height={120}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-foreground">
                    पृष्ठ {page.pageNumber} — {page.sectionLabel}
                  </p>
                  <p className="text-[11px] text-muted truncate">{page.title}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label={`पृष्ठ ${page.pageNumber} ऊपर ले जाएं`}
                    onClick={() => movePage(index, -1)}
                    disabled={index === 0}
                    className="size-8 rounded border border-border text-xs hover:border-accent disabled:opacity-35 cursor-pointer"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`पृष्ठ ${page.pageNumber} नीचे ले जाएं`}
                    onClick={() => movePage(index, 1)}
                    disabled={index === pages.length - 1}
                    className="size-8 rounded border border-border text-xs hover:border-accent disabled:opacity-35 cursor-pointer"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    aria-label={`पृष्ठ ${page.pageNumber} हटाएं`}
                    onClick={() => removePage(index)}
                    disabled={pages.length <= 1}
                    className="size-8 rounded border border-red-300 text-xs text-red-700 hover:bg-red-50 disabled:opacity-35 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
