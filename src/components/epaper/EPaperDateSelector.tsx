"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface EPaperDateSelectorProps {
  defaultDate: string;
  availableDates: string[];
  activeCity?: string;
}

export function EPaperDateSelector({
  defaultDate,
  availableDates,
  activeCity,
}: EPaperDateSelectorProps) {
  const router = useRouter();
  const [selectedDate, setSelectedDate] = useState(defaultDate);

  function handleDateSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedDate) return;
    const suffix = activeCity ? `?edition=${encodeURIComponent(activeCity)}` : "";
    router.push(`/epaper/${selectedDate}${suffix}`);
  }

  return (
    <form
      onSubmit={handleDateSubmit}
      className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface p-4"
    >
      <div className="flex-1 min-w-[180px]">
        <label
          htmlFor="epaper-date-picker"
          className="block text-xs font-semibold text-muted mb-1.5"
        >
          तारीख चुनकर ई-पेपर खोलें
        </label>
        <input
          id="epaper-date-picker"
          type="date"
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
          className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground"
        />
      </div>

      <button
        type="submit"
        className="min-h-[40px] rounded-lg bg-accent px-4 py-2 text-xs sm:text-sm font-bold text-white hover:opacity-95 transition-opacity cursor-pointer"
      >
        अंक देखें →
      </button>

      <div className="w-full text-[11px] text-muted">
        उपलब्ध डेमो तिथियाँ:{" "}
        {availableDates.map((d, i) => (
          <span key={d}>
            <button
              type="button"
              onClick={() => {
                setSelectedDate(d);
                const suffix = activeCity ? `?edition=${encodeURIComponent(activeCity)}` : "";
                router.push(`/epaper/${d}${suffix}`);
              }}
              className="font-semibold text-accent hover:underline cursor-pointer"
            >
              {d}
            </button>
            {i < availableDates.length - 1 ? " • " : ""}
          </span>
        ))}
      </div>
    </form>
  );
}
