"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { EPaperEdition } from "@/types/news";

interface EPaperReaderProps {
  edition: EPaperEdition;
  formattedDate: string;
  activeCity: string;
  previousEditionDate?: string;
  nextEditionDate?: string;
}

type FitMode = "page" | "width";
type ViewMode = "pages" | "pdf";

const MIN_ZOOM = 75;
const MAX_ZOOM = 200;
const ZOOM_STEP = 25;

export function EPaperReader({
  edition,
  formattedDate,
  activeCity,
  previousEditionDate,
  nextEditionDate,
}: EPaperReaderProps) {
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [fitMode, setFitMode] = useState<FitMode>("page");
  const [viewMode, setViewMode] = useState<ViewMode>("pages");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [imageStatus, setImageStatus] = useState<{
    url: string;
    state: "loading" | "loaded" | "error";
  }>({ url: edition.pages[0]?.imageUrl ?? "", state: "loaded" });
  const [statusMessage, setStatusMessage] = useState("");

  const readerRootRef = useRef<HTMLDivElement>(null);
  const thumbRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const pages = edition.pages;
  const totalPages = pages.length;
  const currentPage = pages[currentPageIndex] ?? pages[0];
  const hasRealPdf = Boolean(edition.pdfUrl && edition.allowDownload);

  const goToPage = useCallback(
    (index: number) => {
      if (index < 0 || index >= totalPages) return;
      const targetUrl = pages[index]?.imageUrl ?? "";
      setCurrentPageIndex(index);
      setImageStatus({ url: targetUrl, state: "loading" });
      setStatusMessage(`पृष्ठ ${index + 1} / ${totalPages}: ${pages[index]?.sectionLabel ?? ""}`);
    },
    [pages, totalPages],
  );

  // Sync fullscreen state with browser Fullscreen API
  useEffect(() => {
    function handleFsChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  // Scroll active thumbnail into view smoothly
  useEffect(() => {
    const activeThumb = thumbRefs.current[currentPageIndex];
    if (activeThumb) {
      const reducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      activeThumb.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  }, [currentPageIndex]);

  // Keyboard navigation (ArrowLeft / ArrowRight)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "SELECT" ||
          target.tagName === "TEXTAREA")
      ) {
        return;
      }
      if (viewMode !== "pages") return;

      if (e.key === "ArrowLeft" && currentPageIndex > 0) {
        e.preventDefault();
        goToPage(currentPageIndex - 1);
      } else if (e.key === "ArrowRight" && currentPageIndex < totalPages - 1) {
        e.preventDefault();
        goToPage(currentPageIndex + 1);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentPageIndex, totalPages, viewMode, goToPage]);

  async function toggleFullscreen() {
    if (!readerRootRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await readerRootRef.current.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setStatusMessage("फ़ुलस्क्रीन मोड इस ब्राउज़र में उपलब्ध नहीं है।");
    }
  }

  function handleZoomIn() {
    if (zoomPercent >= MAX_ZOOM) return;
    const next = Math.min(MAX_ZOOM, zoomPercent + ZOOM_STEP);
    setZoomPercent(next);
    setStatusMessage(`ज़ूम ${next}%`);
  }

  function handleZoomOut() {
    if (zoomPercent <= MIN_ZOOM) return;
    const next = Math.max(MIN_ZOOM, zoomPercent - ZOOM_STEP);
    setZoomPercent(next);
    setStatusMessage(`ज़ूम ${next}%`);
  }

  function handleFitWidth() {
    setFitMode("width");
    setZoomPercent(100);
    setStatusMessage("पृष्ठ चौड़ाई के अनुसार फ़िट किया गया");
  }

  function handleFitPage() {
    setFitMode("page");
    setZoomPercent(100);
    setStatusMessage("पूरा पृष्ठ स्क्रीन में फ़िट किया गया");
  }

  const isPrevDisabled = currentPageIndex <= 0;
  const isNextDisabled = currentPageIndex >= totalPages - 1;
  const isZoomOutDisabled = zoomPercent <= MIN_ZOOM;
  const isZoomInDisabled = zoomPercent >= MAX_ZOOM;

  // Compute responsive canvas base width based on FitMode and Zoom
  const baseWidthPx = fitMode === "width" ? 900 : 620;
  const scaledWidthPx = Math.round((baseWidthPx * zoomPercent) / 100);

  return (
    <div
      ref={readerRootRef}
      className={`flex flex-col bg-[#1e1b18] text-white ${
        isFullscreen ? "h-dvh w-full overflow-hidden" : "rounded-2xl border border-border overflow-hidden shadow-lg"
      }`}
    >
      {/* Top Edition Info & Return Bar */}
      <div className="bg-[#141210] border-b border-white/10 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Link
            href="/epaper"
            className="inline-flex items-center gap-1 rounded-md border border-white/20 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-white/15 transition-colors shrink-0"
          >
            <span aria-hidden="true">←</span>
            <span>ई-पेपर आर्काइव</span>
          </Link>
          <div className="min-w-0">
            <h1 className="font-serif text-sm sm:text-base font-bold text-white truncate">
              अनमोल संदेश ई-पेपर • {activeCity} संस्करण
            </h1>
            <p className="text-[11px] text-[#c7bfb5] truncate">
              {formattedDate} {edition.editionNumber ? `• ${edition.editionNumber}` : ""}
              {edition.isSample ? " • नमूना डेमो संस्करण" : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs shrink-0">
          {previousEditionDate && (
            <Link
              href={`/epaper/${previousEditionDate}?edition=${encodeURIComponent(activeCity)}`}
              className="rounded border border-white/20 px-2.5 py-1 hover:bg-white/10 transition-colors"
            >
              ‹ पिछला अंक
            </Link>
          )}
          {nextEditionDate && (
            <Link
              href={`/epaper/${nextEditionDate}?edition=${encodeURIComponent(activeCity)}`}
              className="rounded border border-white/20 px-2.5 py-1 hover:bg-white/10 transition-colors"
            >
              अगला अंक ›
            </Link>
          )}
        </div>
      </div>

      {/* Reader Toolbar */}
      <div
        role="toolbar"
        aria-label="ई-पेपर रीडर नियंत्रण"
        aria-controls="epaper-reading-canvas"
        className="bg-[#26221f] border-b border-white/10 px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2"
      >
        {/* Page Navigation Group */}
        <div role="group" aria-label="पृष्ठ नेविगेशन" className="flex items-center gap-1.5">
          <button
            type="button"
            aria-disabled={isPrevDisabled}
            aria-label="पिछला पृष्ठ"
            title="पिछला पृष्ठ"
            onClick={() => {
              if (!isPrevDisabled) goToPage(currentPageIndex - 1);
            }}
            className={`min-h-[38px] min-w-[38px] px-2.5 rounded-md border border-white/20 text-xs font-semibold inline-flex items-center justify-center transition-colors ${
              isPrevDisabled
                ? "opacity-40 cursor-not-allowed"
                : "bg-white/5 hover:bg-white/15 cursor-pointer"
            }`}
          >
            ‹ पिछला
          </button>

          <label htmlFor="epaper-page-select" className="sr-only">
            पृष्ठ संख्या चुनें
          </label>
          <select
            id="epaper-page-select"
            value={currentPageIndex}
            disabled={viewMode !== "pages"}
            onChange={(e) => goToPage(Number(e.target.value))}
            className="min-h-[38px] rounded-md border border-white/20 bg-[#141210] px-2 py-1 text-xs font-semibold text-white"
          >
            {pages.map((p, idx) => (
              <option key={p.id} value={idx}>
                पृष्ठ {p.pageNumber} / {totalPages} — {p.sectionLabel}
              </option>
            ))}
          </select>

          <button
            type="button"
            aria-disabled={isNextDisabled}
            aria-label="अगला पृष्ठ"
            title="अगला पृष्ठ"
            onClick={() => {
              if (!isNextDisabled) goToPage(currentPageIndex + 1);
            }}
            className={`min-h-[38px] min-w-[38px] px-2.5 rounded-md border border-white/20 text-xs font-semibold inline-flex items-center justify-center transition-colors ${
              isNextDisabled
                ? "opacity-40 cursor-not-allowed"
                : "bg-white/5 hover:bg-white/15 cursor-pointer"
            }`}
          >
            अगला ›
          </button>
        </div>

        {/* Zoom & Fit Controls Group */}
        <div role="group" aria-label="ज़ूम और फ़िट विकल्प" className="flex flex-wrap items-center gap-1.5">
          {viewMode === "pages" && (
            <>
              <button
                type="button"
                aria-disabled={isZoomOutDisabled}
                aria-label="ज़ूम आउट"
                title="ज़ूम आउट"
                onClick={handleZoomOut}
                className={`min-h-[38px] min-w-[38px] rounded-md border border-white/20 text-sm font-bold inline-flex items-center justify-center ${
                  isZoomOutDisabled
                    ? "opacity-40 cursor-not-allowed"
                    : "bg-white/5 hover:bg-white/15 cursor-pointer"
                }`}
              >
                −
              </button>

              <span className="px-2 text-xs font-semibold tabular-nums text-[#fde68a]">
                {zoomPercent}%
              </span>

              <button
                type="button"
                aria-disabled={isZoomInDisabled}
                aria-label="ज़ूम इन"
                title="ज़ूम इन"
                onClick={handleZoomIn}
                className={`min-h-[38px] min-w-[38px] rounded-md border border-white/20 text-sm font-bold inline-flex items-center justify-center ${
                  isZoomInDisabled
                    ? "opacity-40 cursor-not-allowed"
                    : "bg-white/5 hover:bg-white/15 cursor-pointer"
                }`}
              >
                +
              </button>

              <span
                role="separator"
                aria-orientation="vertical"
                className="hidden sm:inline-block h-5 w-px bg-white/20 mx-1"
              />

              <button
                type="button"
                aria-pressed={fitMode === "width"}
                onClick={handleFitWidth}
                className={`min-h-[38px] rounded-md border px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  fitMode === "width"
                    ? "bg-[#0c306a] border-[#cddefc] text-white"
                    : "border-white/20 bg-white/5 hover:bg-white/15 text-white"
                }`}
              >
                चौड़ाई फ़िट
              </button>

              <button
                type="button"
                aria-pressed={fitMode === "page"}
                onClick={handleFitPage}
                className={`min-h-[38px] rounded-md border px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  fitMode === "page"
                    ? "bg-[#0c306a] border-[#cddefc] text-white"
                    : "border-white/20 bg-white/5 hover:bg-white/15 text-white"
                }`}
              >
                पूरा पृष्ठ
              </button>
            </>
          )}

          <button
            type="button"
            aria-pressed={isFullscreen}
            onClick={toggleFullscreen}
            className={`min-h-[38px] rounded-md border px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
              isFullscreen
                ? "bg-[#0c306a] border-[#cddefc] text-white"
                : "border-white/20 bg-white/5 hover:bg-white/15 text-white"
            }`}
          >
            {isFullscreen ? "फ़ुलस्क्रीन बंद" : "फ़ुलस्क्रीन"}
          </button>

          {hasRealPdf && edition.pdfUrl && (
            <>
              <button
                type="button"
                aria-pressed={viewMode === "pdf"}
                onClick={() =>
                  setViewMode((prev) => (prev === "pages" ? "pdf" : "pages"))
                }
                className={`min-h-[38px] rounded-md border px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === "pdf"
                    ? "bg-[#fbbf24] border-[#fbbf24] text-[#1a1816]"
                    : "border-white/20 bg-white/5 hover:bg-white/15 text-white"
                }`}
              >
                {viewMode === "pdf" ? "पृष्ठ व्यू" : "PDF व्यू"}
              </button>

              <a
                href={edition.pdfUrl}
                download
                className="min-h-[38px] inline-flex items-center rounded-md bg-[#fbbf24] px-3 text-xs font-bold text-[#1a1816] hover:opacity-90 transition-opacity"
              >
                PDF डाउनलोड ↓
              </a>
            </>
          )}
        </div>
      </div>

      {/* Live Status Region outside Toolbar */}
      <p role="status" className="sr-only">
        {statusMessage}
      </p>

      {/* Main Reading Canvas */}
      <div
        id="epaper-reading-canvas"
        className={`flex-1 bg-[#2b2723] overflow-auto p-3 sm:p-6 flex justify-center items-start ${
          isFullscreen ? "min-h-0" : "min-h-[60dvh] max-h-[78dvh]"
        }`}
      >
        {viewMode === "pdf" && hasRealPdf && edition.pdfUrl ? (
          <div className="w-full max-w-4xl h-[70dvh] rounded-lg overflow-hidden border border-white/15 bg-white">
            <object
              data={edition.pdfUrl}
              type="application/pdf"
              width="100%"
              height="100%"
              aria-label={`अनमोल संदेश ई-पेपर PDF ${edition.publicationDate}`}
            >
              <div className="p-8 text-center text-[#181615] space-y-3">
                <p className="text-sm font-medium">
                  आपके ब्राउज़र में इन-लाइन PDF प्रीव्यू उपलब्ध नहीं है।
                </p>
                <a
                  href={edition.pdfUrl}
                  download
                  className="inline-flex rounded-lg bg-[#0c306a] px-4 py-2 text-xs font-bold text-white"
                >
                  डेमो PDF डाउनलोड करें ↓
                </a>
              </div>
            </object>
          </div>
        ) : (
          <div
            style={{ width: `min(100%, ${scaledWidthPx}px)` }}
            className="mx-auto shrink-0 transition-[width] duration-150"
          >
            {currentPage && (
              <figure className="relative rounded-lg overflow-hidden bg-white shadow-2xl border border-white/20">
                <div className="aspect-[3/4] w-full relative bg-[#f7f3ea]">
                  {imageStatus.url === currentPage.imageUrl &&
                    imageStatus.state === "loading" && (
                      <div className="absolute inset-0 flex items-center justify-center bg-[#f7f3ea]/80 text-[#181615] text-xs font-semibold z-10">
                        पृष्ठ {currentPage.pageNumber} लोड हो रहा है...
                      </div>
                    )}

                  {imageStatus.url === currentPage.imageUrl &&
                  imageStatus.state === "error" ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-[#181615] space-y-2">
                      <p className="text-sm font-bold">
                        पृष्ठ {currentPage.pageNumber} लोड नहीं हो सका।
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          setImageStatus({ url: currentPage.imageUrl, state: "loading" })
                        }
                        className="rounded-md bg-[#0c306a] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                      >
                        पुनः प्रयास करें
                      </button>
                    </div>
                  ) : (
                    <Image
                      src={currentPage.imageUrl}
                      alt={`अनमोल संदेश ${formattedDate} — पृष्ठ ${currentPage.pageNumber}: ${currentPage.title}`}
                      width={currentPage.width}
                      height={currentPage.height}
                      priority
                      onLoad={() =>
                        setImageStatus({ url: currentPage.imageUrl, state: "loaded" })
                      }
                      onError={() =>
                        setImageStatus({ url: currentPage.imageUrl, state: "error" })
                      }
                      className="w-full h-full object-contain block"
                    />
                  )}
                </div>

                <figcaption className="bg-[#f3efe6] text-[#181615] px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2 border-t border-[#d6cfc2]">
                  <span className="font-bold">
                    पृष्ठ {currentPage.pageNumber} / {totalPages} — {currentPage.sectionLabel}
                  </span>
                  <span className="text-[#57534e]">{currentPage.title}</span>
                </figcaption>
              </figure>
            )}
          </div>
        )}
      </div>

      {/* Horizontal Page Thumbnail Strip */}
      {viewMode === "pages" && (
        <div
          aria-label="पृष्ठ थंबनेल सूची"
          className="bg-[#141210] border-t border-white/10 px-3 py-3 overflow-x-auto"
        >
          <div className="flex items-center gap-3 w-max mx-auto">
            {pages.map((page, index) => {
              const isActive = index === currentPageIndex;
              return (
                <button
                  key={page.id}
                  ref={(el) => {
                    thumbRefs.current[index] = el;
                  }}
                  type="button"
                  aria-current={isActive ? "true" : undefined}
                  aria-label={`पृष्ठ ${page.pageNumber}: ${page.sectionLabel}`}
                  onClick={() => goToPage(index)}
                  className={`group flex flex-col items-center gap-1 rounded-lg p-1.5 transition-all cursor-pointer shrink-0 border-2 ${
                    isActive
                      ? "border-[#fbbf24] bg-white/10"
                      : "border-transparent hover:border-white/30 bg-white/5"
                  }`}
                >
                  <div className="w-16 sm:w-20 aspect-[3/4] rounded overflow-hidden bg-white">
                    <Image
                      src={page.thumbnailUrl}
                      alt={`पृष्ठ ${page.pageNumber}`}
                      width={120}
                      height={160}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <span
                    className={`text-[11px] font-semibold ${
                      isActive ? "text-[#fbbf24]" : "text-[#d6cfc2]"
                    }`}
                  >
                    पृष्ठ {page.pageNumber}
                  </span>
                  <span className="text-[10px] text-[#a8a096] max-w-20 truncate">
                    {page.sectionLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
