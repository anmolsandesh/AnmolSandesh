"use client";

import { useEffect, useRef, useState } from "react";

interface ArticleActionsProps {
  title: string;
  canonicalUrl: string;
}

export function ArticleActions({ title, canonicalUrl }: ArticleActionsProps) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  async function handleCopyLink() {
    if (timerRef.current) clearTimeout(timerRef.current);

    const urlToCopy =
      typeof window !== "undefined" ? window.location.href : canonicalUrl;

    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }

    timerRef.current = setTimeout(() => {
      setCopyState("idle");
    }, 2500);
  }

  function handlePrint() {
    if (typeof window !== "undefined") {
      window.print();
    }
  }

  const encodedUrl = encodeURIComponent(canonicalUrl);
  const encodedTitle = encodeURIComponent(title);

  const shareLinks = [
    {
      label: "WhatsApp",
      href: `https://wa.me/?text=${encodedTitle}%20${encodedUrl}`,
      ariaLabel: "WhatsApp पर साझा करें",
    },
    {
      label: "X (Twitter)",
      href: `https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`,
      ariaLabel: "X पर साझा करें",
    },
    {
      label: "Facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
      ariaLabel: "Facebook पर साझा करें",
    },
  ];

  const statusMessage =
    copyState === "copied"
      ? "लेख का लिंक कॉपी हो गया।"
      : copyState === "failed"
        ? "लिंक कॉपी नहीं हो सका।"
        : "";

  return (
    <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-muted mr-1">साझा करें:</span>
        {shareLinks.map((item) => (
          <a
            key={item.label}
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={item.ariaLabel}
            className="inline-flex items-center justify-center min-h-[36px] rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:border-accent hover:text-accent transition-colors"
          >
            {item.label}
          </a>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 min-h-[36px] rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:border-accent hover:text-accent transition-colors cursor-pointer"
          >
            <svg
              className="size-3.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              {copyState === "copied" ? (
                <path d="M20 6 9 17l-5-5" />
              ) : (
                <>
                  <rect x="9" y="9" width="13" height="13" rx="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </>
              )}
            </svg>
            <span>{copyState === "copied" ? "लिंक कॉपी हुआ" : "लिंक कॉपी करें"}</span>
          </button>
          <span
            role="status"
            className={`text-xs font-medium text-accent transition-opacity ${
              statusMessage ? "opacity-100" : "opacity-0 sr-only"
            }`}
          >
            {statusMessage}
          </span>
        </span>

        <button
          type="button"
          onClick={handlePrint}
          className="inline-flex items-center gap-1.5 min-h-[36px] rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:border-accent hover:text-accent transition-colors cursor-pointer"
        >
          <svg
            className="size-3.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M6 9V2h12v7" />
            <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
            <rect x="6" y="14" width="12" height="8" />
          </svg>
          <span>प्रिंट करें</span>
        </button>
      </div>
    </div>
  );
}
