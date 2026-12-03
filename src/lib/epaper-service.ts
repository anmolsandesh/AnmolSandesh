import { SAMPLE_EPAPER_EDITIONS } from "@/data/epaper-editions";
import type { EPaperEdition } from "@/types/news";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(dateStr: string): boolean {
  if (!ISO_DATE_RE.test(dateStr)) return false;
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toISOString().slice(0, 10) === dateStr;
}

export function formatEditionDateHindi(dateStr: string): string {
  if (!isValidIsoDate(dateStr)) return dateStr;
  try {
    return new Intl.DateTimeFormat("hi-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${dateStr}T00:00:00Z`));
  } catch {
    return dateStr;
  }
}

export function getPublishedEditions(): EPaperEdition[] {
  return SAMPLE_EPAPER_EDITIONS.filter((e) => e.status === "published").sort((a, b) =>
    b.publicationDate.localeCompare(a.publicationDate),
  );
}

export function getLatestPublishedEdition(): EPaperEdition {
  return getPublishedEditions()[0] ?? SAMPLE_EPAPER_EDITIONS[0];
}

export function getEditionByDate(dateStr: string): EPaperEdition | undefined {
  if (!isValidIsoDate(dateStr)) return undefined;
  return getPublishedEditions().find((e) => e.publicationDate === dateStr);
}

export function getAdjacentEditions(dateStr: string): {
  previousEdition?: EPaperEdition;
  nextEdition?: EPaperEdition;
} {
  const editions = getPublishedEditions(); // newest first
  const idx = editions.findIndex((e) => e.publicationDate === dateStr);
  if (idx === -1) return {};

  return {
    nextEdition: idx > 0 ? editions[idx - 1] : undefined, // newer date
    previousEdition: idx < editions.length - 1 ? editions[idx + 1] : undefined, // older date
  };
}
