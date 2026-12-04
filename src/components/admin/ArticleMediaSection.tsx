"use client";

import { useEffect, useRef, useState } from "react";
import type { MediaItem } from "@/types/admin";
import type { SocialEmbedItem, SocialEmbedPlatform } from "@/types/news";

type ThumbnailTemplate =
  | "photo_overlay"
  | "anmol_navy"
  | "breaking_red"
  | "editorial_dark";

interface ArticleMediaSectionProps {
  headline: string;
  categoryName: string;
  imageUrl: string;
  onChangeImageUrl: (url: string) => void;
  imageAlt: string;
  onChangeImageAlt: (val: string) => void;
  imageCaption: string;
  onChangeImageCaption: (val: string) => void;
  imageAttribution: string;
  onChangeImageAttribution: (val: string) => void;
  additionalImages: string[];
  onChangeAdditionalImages: (urls: string[]) => void;
  socialEmbeds: SocialEmbedItem[];
  onChangeSocialEmbeds: (embeds: SocialEmbedItem[]) => void;
  mediaItems: MediaItem[];
  onUploadMedia: (
    file: File,
    meta?: { altText?: string; caption?: string; attribution?: string },
  ) => Promise<MediaItem>;
}

const DEFAULT_GRAPHIC = "/images/news/lead-digital-india.svg";

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      if (lines.length >= maxLines) break;
      current = words[i];
    }
  }
  if (lines.length < maxLines) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

export function ArticleMediaSection({
  headline,
  categoryName,
  imageUrl,
  onChangeImageUrl,
  imageAlt,
  onChangeImageAlt,
  imageCaption,
  onChangeImageCaption,
  imageAttribution,
  onChangeImageAttribution,
  additionalImages,
  onChangeAdditionalImages,
  socialEmbeds,
  onChangeSocialEmbeds,
  mediaItems,
  onUploadMedia,
}: ArticleMediaSectionProps) {
  const imageMediaOptions = mediaItems.filter((m) => m.mediaType !== "pdf");

  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [mirroringUrl, setMirroringUrl] = useState(false);
  const [uploadingExtra, setUploadingExtra] = useState(false);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [extraUrlInput, setExtraUrlInput] = useState("");
  const [embedPlatform, setEmbedPlatform] = useState<SocialEmbedPlatform>("youtube");
  const [embedUrlInput, setEmbedUrlInput] = useState("");
  const [embedCaptionInput, setEmbedCaptionInput] = useState("");
  const [showMediaPicker, setShowMediaPicker] = useState(false);

  // Thumbnail Maker state
  const [showMaker, setShowMaker] = useState(false);
  const [makerTemplate, setMakerTemplate] =
    useState<ThumbnailTemplate>("photo_overlay");
  const [makerLocalBgUrl, setMakerLocalBgUrl] = useState<string | null>(null);
  const [makerTitle, setMakerTitle] = useState("");
  const [makerBadge, setMakerBadge] = useState("");
  const [makerShowBrand, setMakerShowBrand] = useState(true);
  const [makerBrightness, setMakerBrightness] = useState(100);
  const [makerContrast, setMakerContrast] = useState(105);
  const [makerShade, setMakerShade] = useState(55);
  const [makerZoom, setMakerZoom] = useState(100);
  const [makerFontSize, setMakerFontSize] = useState(44);
  const [makerSaving, setMakerSaving] = useState(false);
  const [makerCorsBlocked, setMakerCorsBlocked] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const thumbFileInputRef = useRef<HTMLInputElement | null>(null);
  const makerBgInputRef = useRef<HTMLInputElement | null>(null);
  const extraFileInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveOverlayTitle = (makerTitle || headline || "अनमोल संदेश").trim();
  const effectiveBadgeText = (makerBadge || categoryName || "बड़ी ख़बर").trim();

  // Render live 1280x720 preview whenever Thumbnail Maker controls change
  useEffect(() => {
    if (!showMaker) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let cancelled = false;

    const drawTemplateAndOverlay = (bgImg?: HTMLImageElement) => {
      if (cancelled) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // 1. Base background fill / gradient
      const grad = ctx.createLinearGradient(0, 0, w, h);
      if (makerTemplate === "breaking_red") {
        grad.addColorStop(0, "#7a0000");
        grad.addColorStop(1, "#e30900");
      } else if (makerTemplate === "editorial_dark") {
        grad.addColorStop(0, "#0f172a");
        grad.addColorStop(1, "#1e293b");
      } else {
        grad.addColorStop(0, "#081c3d");
        grad.addColorStop(1, "#0c306a");
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 2. Photo layer with brightness/contrast/zoom
      if (bgImg && makerTemplate === "photo_overlay") {
        const scale = Math.max(1, makerZoom / 100);
        const imgAspect = bgImg.width / Math.max(1, bgImg.height);
        const canvasAspect = w / h;
        let drawW = w;
        let drawH = h;
        if (imgAspect > canvasAspect) {
          drawH = h * scale;
          drawW = drawH * imgAspect;
        } else {
          drawW = w * scale;
          drawH = drawW / imgAspect;
        }
        const dx = (w - drawW) / 2;
        const dy = (h - drawH) / 2;
        ctx.save();
        ctx.filter = `brightness(${makerBrightness}%) contrast(${makerContrast}%)`;
        ctx.drawImage(bgImg, dx, dy, drawW, drawH);
        ctx.restore();
      }

      // 3. Gradient vignette for readable Hindi headline text
      const shadeAlpha = Math.max(0, Math.min(0.92, makerShade / 100));
      const overlayGrad = ctx.createLinearGradient(0, 0, 0, h);
      overlayGrad.addColorStop(0, `rgba(8, 28, 61, ${shadeAlpha * 0.35})`);
      overlayGrad.addColorStop(0.45, `rgba(8, 28, 61, ${shadeAlpha * 0.4})`);
      overlayGrad.addColorStop(1, `rgba(8, 28, 61, ${Math.min(0.95, shadeAlpha + 0.3)})`);
      ctx.fillStyle = overlayGrad;
      ctx.fillRect(0, 0, w, h);

      // 4. Top crimson accent line
      ctx.fillStyle = "#e30900";
      ctx.fillRect(0, 0, w, 10);

      // 5. Anmol Sandesh Brand Badge (top right)
      if (makerShowBrand) {
        ctx.save();
        ctx.fillStyle = "rgba(12, 48, 106, 0.94)";
        ctx.strokeStyle = "#cddefc";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(w - 290, 34, 246, 56, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#e30900";
        ctx.beginPath();
        ctx.roundRect(w - 280, 42, 42, 40, 8);
        ctx.fill();

        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 20px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("अस", w - 259, 63);

        ctx.textAlign = "left";
        ctx.font = "bold 24px sans-serif";
        ctx.fillText("अनमोल संदेश", w - 226, 63);
        ctx.restore();
      }

      // 6. Category / Breaking Ribbon (above headline)
      ctx.save();
      ctx.font = "bold 24px sans-serif";
      const badgeLabel = effectiveBadgeText.slice(0, 28);
      const badgeWidth = Math.min(480, Math.max(150, ctx.measureText(badgeLabel).width + 44));
      ctx.fillStyle = "#e30900";
      ctx.beginPath();
      ctx.roundRect(48, 435, badgeWidth, 46, 8);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.textBaseline = "middle";
      ctx.fillText(badgeLabel, 70, 459);
      ctx.restore();

      // 7. Main Hindi Headline Overlay
      ctx.save();
      const size = Math.max(28, Math.min(60, makerFontSize));
      ctx.font = `bold ${size}px "Noto Sans Devanagari", "Segoe UI", sans-serif`;
      ctx.fillStyle = "#ffffff";
      ctx.textBaseline = "top";
      ctx.shadowColor = "rgba(0,0,0,0.75)";
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 3;
      const lines = wrapCanvasLines(ctx, effectiveOverlayTitle, w - 96, 3);
      const lineHeight = Math.round(size * 1.28);
      lines.forEach((line, idx) => {
        ctx.fillText(line, 48, 502 + idx * lineHeight);
      });
      ctx.restore();
    };

    const candidateSrc = makerLocalBgUrl || imageUrl || DEFAULT_GRAPHIC;
    if (makerTemplate !== "photo_overlay") {
      drawTemplateAndOverlay();
      return () => {
        cancelled = true;
      };
    }

    const img = new window.Image();
    const isRemote =
      /^https?:\/\//i.test(candidateSrc) &&
      (typeof window === "undefined" || !candidateSrc.startsWith(window.location.origin));
    if (isRemote) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => {
      if (cancelled) return;
      setMakerCorsBlocked(false);
      drawTemplateAndOverlay(img);
    };
    img.onerror = () => {
      if (cancelled) return;
      setMakerCorsBlocked(true);
      drawTemplateAndOverlay();
    };
    img.src = candidateSrc;

    return () => {
      cancelled = true;
    };
  }, [
    showMaker,
    makerTemplate,
    makerLocalBgUrl,
    imageUrl,
    effectiveOverlayTitle,
    effectiveBadgeText,
    makerShowBrand,
    makerBrightness,
    makerContrast,
    makerShade,
    makerZoom,
    makerFontSize,
  ]);

  async function handleThumbnailUpload(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setMediaError(null);
    setMediaNotice(null);
    setUploadingThumb(true);
    try {
      const saved = await onUploadMedia(file, {
        altText: imageAlt || headline || "थंबनेल चित्र",
        caption: imageCaption || undefined,
      });
      onChangeImageUrl(saved.url);
      if (!imageAlt.trim() && headline.trim()) {
        onChangeImageAlt(headline.trim().slice(0, 200));
      }
      setMediaNotice("नया थंबनेल सफलतापूर्वक अपलोड और सेट किया गया।");
    } catch (err) {
      setMediaError(
        err instanceof Error ? err.message : "थंबनेल अपलोड करने में समस्या हुई।",
      );
    } finally {
      setUploadingThumb(false);
      if (thumbFileInputRef.current) thumbFileInputRef.current.value = "";
    }
  }

  async function handleSaveMadeThumbnail() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setMediaError(null);
    setMediaNotice(null);
    setMakerSaving(true);
    try {
      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((b) => resolve(b), "image/png");
      });
      if (!blob) {
        throw new Error(
          "थंबनेल एक्सपोर्ट नहीं हो सका। यदि बाहरी फोटो CORS से लॉक है तो नया फोटो अपलोड करें या ब्रांड टेम्पलेट चुनें।",
        );
      }
      const file = new File([blob], `anmol-thumb-${Date.now()}.png`, {
        type: "image/png",
      });
      const saved = await onUploadMedia(file, {
        altText: imageAlt || effectiveOverlayTitle,
        caption: imageCaption || undefined,
      });
      onChangeImageUrl(saved.url);
      setShowMaker(false);
      setMediaNotice("बनाया गया थंबनेल मीडिया लाइब्रेरी में सहेजा गया और लेख पर लागू हो गया!");
    } catch (err) {
      setMediaError(
        err instanceof Error ? err.message : "थंबनेल बनाने में समस्या आई।",
      );
    } finally {
      setMakerSaving(false);
    }
  }

  async function handleAdditionalFilesUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setMediaError(null);
    setMediaNotice(null);
    setUploadingExtra(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of Array.from(files).slice(0, 6)) {
        const saved = await onUploadMedia(file, {
          altText: headline || "समाचार अतिरिक्त चित्र",
        });
        uploadedUrls.push(saved.url);
      }
      const merged = Array.from(new Set([...additionalImages, ...uploadedUrls])).slice(0, 12);
      onChangeAdditionalImages(merged);
      setMediaNotice(`${uploadedUrls.length} अतिरिक्त चित्र सफलतापूर्वक जोड़े गए।`);
    } catch (err) {
      setMediaError(
        err instanceof Error ? err.message : "अतिरिक्त चित्र अपलोड करने में त्रुटि हुई।",
      );
    } finally {
      setUploadingExtra(false);
      if (extraFileInputRef.current) extraFileInputRef.current.value = "";
    }
  }

  function addAdditionalUrl(rawUrl: string) {
    const trimmed = rawUrl.trim();
    if (!trimmed) return;
    if (
      !trimmed.startsWith("/") &&
      !/^https?:\/\//i.test(trimmed)
    ) {
      setMediaError("कृपया वैध फोटो URL (https://... या /uploads/...) दर्ज करें।");
      return;
    }
    if (!additionalImages.includes(trimmed)) {
      onChangeAdditionalImages([...additionalImages, trimmed].slice(0, 12));
    }
    setExtraUrlInput("");
    setMediaError(null);
  }

  function moveAdditional(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= additionalImages.length) return;
    const copy = [...additionalImages];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    onChangeAdditionalImages(copy);
  }

  return (
    <fieldset className="border-t border-border pt-4 space-y-5">
      <legend className="text-sm font-bold text-foreground">
        चित्र, थंबनेल मेकर व अतिरिक्त फोटो
      </legend>

      {mediaNotice && (
        <p
          role="status"
          className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800"
        >
          {mediaNotice}
        </p>
      )}
      {mediaError && (
        <p
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700"
        >
          {mediaError}
        </p>
      )}

      {/* Visual Thumbnail Preview Box */}
      <div className="rounded-2xl border border-[#cddefc] bg-[#eef4ff]/40 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#0c306a]">
              मुख्य थंबनेल फोटो (Thumbnail Box)
            </h3>
            <p className="text-xs text-muted">
              बाहरी चैनल का वॉटरमार्क वाला थंबनेल हो तो यहीं से नया फोटो लगाएं या थंबनेल मेकर से नया थंबनेल बनाएं।
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              ref={thumbFileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => void handleThumbnailUpload(e.target.files)}
            />
            <button
              type="button"
              disabled={uploadingThumb}
              onClick={() => thumbFileInputRef.current?.click()}
              className="rounded-lg bg-[#0c306a] px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
            >
              {uploadingThumb ? "अपलोड हो रहा है..." : "नया थंबनेल अपलोड करें"}
            </button>
            <button
              type="button"
              onClick={() => setShowMediaPicker((p) => !p)}
              className="rounded-lg border border-[#0c306a] bg-white px-3 py-1.5 text-xs font-semibold text-[#0c306a] hover:bg-[#eef4ff] cursor-pointer"
            >
              {showMediaPicker ? "लाइब्रेरी छुपाएं" : "मीडिया लाइब्रेरी से बदलें"}
            </button>
            <button
              type="button"
              onClick={() => setShowMaker((p) => !p)}
              className="rounded-lg bg-[#e30900] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              {showMaker ? "थंबनेल मेकर बंद करें" : "थंबनेल मेकर / एडिट करें"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          <div className="md:col-span-5">
            <div className="aspect-video w-full rounded-xl overflow-hidden border border-border bg-white shadow-2xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageUrl || DEFAULT_GRAPHIC}
                alt={imageAlt || headline || "थंबनेल पूर्वावलोकन"}
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="md:col-span-7 space-y-3">
            <div>
              <label htmlFor="art-img-url" className="block text-xs font-semibold mb-1">
                थंबनेल इमेज URL (बदलने के लिए पेस्ट करें या चुनें)
              </label>
              <div className="flex gap-2">
                <input
                  id="art-img-url"
                  type="text"
                  value={imageUrl}
                  onChange={(e) => onChangeImageUrl(e.target.value)}
                  placeholder="/images/news/lead-digital-india.svg या https://..."
                  className="flex-1 min-h-[38px] rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-foreground"
                />
                {/^https?:\/\//i.test(imageUrl.trim()) && (
                  <button
                    type="button"
                    disabled={mirroringUrl}
                    onClick={async () => {
                      setMediaError(null);
                      setMediaNotice(null);
                      setMirroringUrl(true);
                      try {
                        const res = await fetch("/api/media/import-url", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            url: imageUrl.trim(),
                            altText: imageAlt || headline || "अनमोल संदेश समाचार चित्र",
                          }),
                        });
                        const text = await res.text();
                        const json = JSON.parse(text) as {
                          ok?: boolean;
                          data?: { publicUrl?: string };
                          error?: { message?: string };
                        };
                        if (!res.ok || !json.ok || !json.data?.publicUrl) {
                          throw new Error(json.error?.message ?? "चित्र सहेजने में त्रुटि हुई।");
                        }
                        onChangeImageUrl(json.data.publicUrl);
                        setMediaNotice("चित्र अनमोल संदेश सर्वर पर सहेजा गया — बाहरी URL हटाया गया!");
                      } catch (err) {
                        setMediaError(
                          err instanceof Error ? err.message : "सर्वर पर चित्र सहेजने में समस्या हुई।",
                        );
                      } finally {
                        setMirroringUrl(false);
                      }
                    }}
                    className="rounded-lg border border-[#0c306a] bg-[#eef4ff] px-2.5 py-1.5 text-xs font-bold text-[#0c306a] hover:bg-blue-100 cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {mirroringUrl ? "सहेज रहा..." : "सर्वर पर सेव करें"}
                  </button>
                )}
                {imageUrl !== DEFAULT_GRAPHIC && (
                  <button
                    type="button"
                    onClick={() => onChangeImageUrl(DEFAULT_GRAPHIC)}
                    className="rounded-lg border border-border bg-white px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100 cursor-pointer shrink-0"
                  >
                    डिफ़ॉल्ट लगाएं
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="art-img-alt" className="block text-xs font-semibold mb-1">
                  इमेज Alt टेक्स्ट
                </label>
                <input
                  id="art-img-alt"
                  type="text"
                  value={imageAlt}
                  onChange={(e) => onChangeImageAlt(e.target.value)}
                  placeholder="चित्र का वर्णनात्मक विवरण"
                  className="w-full min-h-[38px] rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-foreground"
                />
              </div>
              <div>
                <label htmlFor="art-caption" className="block text-xs font-semibold mb-1">
                  इमेज कैप्शन
                </label>
                <input
                  id="art-caption"
                  type="text"
                  value={imageCaption}
                  onChange={(e) => onChangeImageCaption(e.target.value)}
                  placeholder="अनमोल संदेश प्रतीकात्मक चित्र"
                  className="w-full min-h-[38px] rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-foreground"
                />
              </div>
            </div>

            <div>
              <label htmlFor="art-img-attr" className="block text-xs font-semibold mb-1">
                इमेज क्रेडिट (वैकल्पिक — बाहरी चैनल नाम न लिखें)
              </label>
              <input
                id="art-img-attr"
                type="text"
                value={imageAttribution}
                onChange={(e) => onChangeImageAttribution(e.target.value)}
                placeholder="जैसे: अनमोल संदेश डेस्क (या खाली छोड़ें)"
                className="w-full min-h-[38px] rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-foreground"
              />
            </div>
          </div>
        </div>

        {/* Inline Visual Media Picker */}
        {showMediaPicker && (
          <div className="rounded-xl border border-border bg-white p-3 space-y-2">
            <p className="text-xs font-bold text-foreground">
              मीडिया लाइब्रेरी से थंबनेल चुनें ({imageMediaOptions.length + 1} विकल्प)
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5 max-h-52 overflow-y-auto">
              <button
                type="button"
                onClick={() => {
                  onChangeImageUrl(DEFAULT_GRAPHIC);
                  setShowMediaPicker(false);
                }}
                className={`rounded-lg border p-1.5 text-left cursor-pointer ${
                  imageUrl === DEFAULT_GRAPHIC
                    ? "border-[#0c306a] bg-[#eef4ff]"
                    : "border-border hover:border-[#0c306a]"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={DEFAULT_GRAPHIC}
                  alt="डिफ़ॉल्ट ग्राफिक"
                  className="aspect-video w-full object-cover rounded"
                />
                <span className="mt-1 block truncate text-[11px] font-medium">
                  अनमोल डिफ़ॉल्ट चित्र
                </span>
              </button>
              {imageMediaOptions.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onChangeImageUrl(m.url);
                    setShowMediaPicker(false);
                  }}
                  className={`rounded-lg border p-1.5 text-left cursor-pointer ${
                    imageUrl === m.url
                      ? "border-[#0c306a] bg-[#eef4ff]"
                      : "border-border hover:border-[#0c306a]"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={m.url}
                    alt={m.altText || m.filename}
                    className="aspect-video w-full object-cover rounded"
                  />
                  <span className="mt-1 block truncate text-[11px] font-medium">
                    {m.filename}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Built-in 1280x720 Canvas Thumbnail Maker */}
        {showMaker && (
          <div className="rounded-xl border-2 border-[#0c306a] bg-white p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
              <div>
                <h4 className="text-sm font-bold text-[#0c306a]">
                  अनमोल संदेश थंबनेल मेकर (1280×720 HD)
                </h4>
                <p className="text-[11px] text-muted">
                  फोटो पर चमक/कॉन्ट्रास्ट, ब्रांड बैज, रिबन टैग और हिंदी शीर्षक जोड़कर सीधे थंबनेल बनाएं।
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  ref={makerBgInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setMakerLocalBgUrl(URL.createObjectURL(f));
                      setMakerTemplate("photo_overlay");
                      setMakerCorsBlocked(false);
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => makerBgInputRef.current?.click()}
                  className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-[#eef4ff] cursor-pointer"
                >
                  लोकल फोटो चुनें
                </button>
                <button
                  type="button"
                  disabled={makerSaving}
                  onClick={() => void handleSaveMadeThumbnail()}
                  className="rounded-lg bg-[#e30900] px-4 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
                >
                  {makerSaving ? "सेव हो रहा है..." : "थंबनेल बनाकर सहेजें ✓"}
                </button>
              </div>
            </div>

            {makerCorsBlocked && makerTemplate === "photo_overlay" && (
              <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                बाहरी साइट की फोटो पर CORS सुरक्षा लगी है — आप ऊपर <strong>&ldquo;लोकल फोटो चुनें&rdquo;</strong> से फोटो ले सकते हैं या सीधे <strong>अनमोल संदेश टेम्पलेट</strong> से ब्रांडेड थंबनेल बना सकते हैं।
              </p>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-7">
                <canvas
                  ref={canvasRef}
                  width={1280}
                  height={720}
                  className="w-full aspect-video rounded-xl border border-border shadow-xs bg-[#081c3d]"
                />
              </div>

              <div className="lg:col-span-5 space-y-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1">टेम्पलेट चुनें</label>
                  <select
                    value={makerTemplate}
                    onChange={(e) => setMakerTemplate(e.target.value as ThumbnailTemplate)}
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5"
                  >
                    <option value="photo_overlay">फोटो + डार्क शेड</option>
                    <option value="anmol_navy">अनमोल संदेश नेवी कार्ड</option>
                    <option value="breaking_red">ब्रेकिंग रेड न्यूज़ कार्ड</option>
                    <option value="editorial_dark">संपादकीय स्लेट कार्ड</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">रिबन / कैटेगरी टैग</label>
                  <input
                    type="text"
                    value={makerBadge}
                    onChange={(e) => setMakerBadge(e.target.value)}
                    placeholder={categoryName || "बड़ी ख़बर"}
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">थंबनेल हेडलाइन</label>
                  <textarea
                    rows={2}
                    value={makerTitle}
                    onChange={(e) => setMakerTitle(e.target.value)}
                    placeholder={headline || "थंबनेल के लिए संक्षिप्त शीर्षक लिखें"}
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold mb-0.5">
                      चमक ({makerBrightness}%)
                    </label>
                    <input
                      type="range"
                      min={60}
                      max={140}
                      value={makerBrightness}
                      onChange={(e) => setMakerBrightness(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-0.5">
                      कॉन्ट्रास्ट ({makerContrast}%)
                    </label>
                    <input
                      type="range"
                      min={70}
                      max={150}
                      value={makerContrast}
                      onChange={(e) => setMakerContrast(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-0.5">
                      डार्क शेड ({makerShade}%)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={85}
                      value={makerShade}
                      onChange={(e) => setMakerShade(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-0.5">
                      फ़ॉन्ट आकार ({makerFontSize}px)
                    </label>
                    <input
                      type="range"
                      min={30}
                      max={58}
                      value={makerFontSize}
                      onChange={(e) => setMakerFontSize(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex-1">
                    <label className="block font-semibold mb-0.5">
                      ज़ूम ({makerZoom}%)
                    </label>
                    <input
                      type="range"
                      min={100}
                      max={145}
                      value={makerZoom}
                      onChange={(e) => setMakerZoom(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                  <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer pt-3">
                    <input
                      type="checkbox"
                      checked={makerShowBrand}
                      onChange={(e) => setMakerShowBrand(e.target.checked)}
                    />
                    अनमोल संदेश बैज
                  </label>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Additional Article Photos Gallery Manager */}
      <div className="rounded-2xl border border-border bg-background/60 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-foreground">
              लेख के बीच अतिरिक्त फोटो — कॉलम/ब्लॉक ({additionalImages.length})
            </h3>
            <p className="text-xs text-muted">
              यहाँ जोड़ी गई 2–3 या अधिक फोटो लेख के अनुच्छेदों के बीच स्वचालित रूप से कॉलम-बाय-कॉलम प्रदर्शित होंगी।
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              ref={extraFileInputRef}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => void handleAdditionalFilesUpload(e.target.files)}
            />
            <button
              type="button"
              disabled={uploadingExtra}
              onClick={() => extraFileInputRef.current?.click()}
              className="rounded-lg bg-[#0c306a] px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
            >
              {uploadingExtra ? "अपलोड हो रहा है..." : "+ अतिरिक्त फोटो अपलोड करें"}
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={extraUrlInput}
            onChange={(e) => setExtraUrlInput(e.target.value)}
            placeholder="अतिरिक्त फोटो का URL पेस्ट करें (https://... या /uploads/...)"
            className="flex-1 rounded-lg border border-border bg-white px-3 py-1.5 text-xs"
          />
          <button
            type="button"
            onClick={() => addAdditionalUrl(extraUrlInput)}
            className="rounded-lg border border-[#0c306a] bg-white px-3 py-1.5 text-xs font-semibold text-[#0c306a] hover:bg-[#eef4ff] cursor-pointer"
          >
            URL जोड़ें
          </button>
          {imageMediaOptions.length > 0 && (
            <select
              aria-label="मीडिया लाइब्रेरी से अतिरिक्त फोटो जोड़ें"
              value=""
              onChange={(e) => {
                if (e.target.value) addAdditionalUrl(e.target.value);
              }}
              className="rounded-lg border border-border bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="">लाइब्रेरी से चुनें...</option>
              {imageMediaOptions.map((m) => (
                <option key={m.id} value={m.url}>
                  {m.filename}
                </option>
              ))}
            </select>
          )}
        </div>

        {additionalImages.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
            {additionalImages.map((src, idx) => (
              <div
                key={`${src}-${idx}`}
                className="rounded-xl border border-border bg-white p-2 space-y-2"
              >
                <div className="aspect-video w-full rounded-lg overflow-hidden bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={src}
                    alt={`अतिरिक्त चित्र ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex items-center justify-between gap-1 text-[11px]">
                  <span className="font-semibold text-muted">फोटो #{idx + 1}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveAdditional(idx, -1)}
                      disabled={idx === 0}
                      className="rounded border border-border px-1.5 py-0.5 disabled:opacity-40 cursor-pointer"
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      onClick={() => moveAdditional(idx, 1)}
                      disabled={idx === additionalImages.length - 1}
                      className="rounded border border-border px-1.5 py-0.5 disabled:opacity-40 cursor-pointer"
                    >
                      →
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeImageUrl(src)}
                      className="rounded border border-[#0c306a] px-1.5 py-0.5 text-[#0c306a] font-semibold cursor-pointer"
                    >
                      थंबनेल बनाएं
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeAdditionalImages(
                          additionalImages.filter((_, i) => i !== idx),
                        )
                      }
                      className="rounded border border-red-300 px-1.5 py-0.5 text-[#e30900] font-bold cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Social Media Feeds / Post Embeds */}
      <div className="rounded-2xl border border-border bg-background/60 p-4 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-foreground">
            सोशल मीडिया फ़ीड व वीडियो जोड़ें ({socialEmbeds.length})
          </h3>
          <p className="text-xs text-muted">
            YouTube वीडियो/Shorts, X (Twitter), Instagram, Facebook, WhatsApp या Telegram पोस्ट लिंक जोड़ें — यह लेख के अंदर दिखेगा।
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <select
            aria-label="सोशल मीडिया प्लेटफ़ॉर्म"
            value={embedPlatform}
            onChange={(e) => setEmbedPlatform(e.target.value as SocialEmbedPlatform)}
            className="sm:col-span-3 rounded-lg border border-border bg-white px-2.5 py-1.5 text-xs font-semibold"
          >
            <option value="youtube">YouTube वीडियो / Shorts</option>
            <option value="x">X (Twitter) पोस्ट</option>
            <option value="instagram">Instagram पोस्ट / रील</option>
            <option value="facebook">Facebook पोस्ट / वीडियो</option>
            <option value="whatsapp">WhatsApp चैनल अपडेट</option>
            <option value="telegram">Telegram फ़ीड</option>
            <option value="other">अन्य फ़ीड लिंक</option>
          </select>
          <input
            type="url"
            value={embedUrlInput}
            onChange={(e) => setEmbedUrlInput(e.target.value)}
            placeholder="https://youtube.com/... या https://x.com/..."
            className="sm:col-span-5 rounded-lg border border-border bg-white px-3 py-1.5 text-xs"
          />
          <input
            type="text"
            value={embedCaptionInput}
            onChange={(e) => setEmbedCaptionInput(e.target.value)}
            placeholder="कैप्शन / शीर्षक (वैकल्पिक)"
            className="sm:col-span-3 rounded-lg border border-border bg-white px-3 py-1.5 text-xs"
          />
          <button
            type="button"
            onClick={() => {
              const url = embedUrlInput.trim();
              if (!url) return;
              onChangeSocialEmbeds([
                ...socialEmbeds,
                {
                  platform: embedPlatform,
                  url,
                  caption: embedCaptionInput.trim() || undefined,
                },
              ]);
              setEmbedUrlInput("");
              setEmbedCaptionInput("");
            }}
            className="sm:col-span-1 rounded-lg bg-[#0c306a] px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer"
          >
            + जोड़ें
          </button>
        </div>

        {socialEmbeds.length > 0 && (
          <div className="space-y-2 pt-1">
            {socialEmbeds.map((emb, idx) => (
              <div
                key={`${emb.url}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-white px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="inline-block rounded bg-[#eef4ff] text-[#0c306a] px-2 py-0.5 font-bold uppercase mr-2">
                    {emb.platform}
                  </span>
                  {emb.caption && <strong className="mr-2">{emb.caption}</strong>}
                  <span className="text-muted break-all">{emb.url}</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onChangeSocialEmbeds(socialEmbeds.filter((_, i) => i !== idx))
                  }
                  className="rounded border border-red-300 px-2 py-0.5 text-xs font-bold text-[#e30900] cursor-pointer"
                >
                  हटाएं
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </fieldset>
  );
}
