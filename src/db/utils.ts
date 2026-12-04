import crypto from "node:crypto";

/**
 * Generates a deterministic RFC-4122-shaped UUID from a namespace key.
 * Enables repeatable, idempotent seeding and upsert keys without random duplication.
 */
export function stableUuid(key: string): string {
  const hash = crypto.createHash("sha256").update(`anmol-sandesh:${key}`).digest();
  const bytes = Uint8Array.from(hash.subarray(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Buffer.from(bytes).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Generates a URL-safe deterministic slug from Hindi or ASCII text.
 */
export function toSafeSlug(input: string, fallbackPrefix = "item"): string {
  const normalized = input
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^\p{L}\p{M}\p{N}-]+/gu, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  if (normalized.length > 0) {
    return normalized.slice(0, 110);
  }
  const digest = crypto.createHash("sha1").update(input).digest("hex").slice(0, 8);
  return `${fallbackPrefix}-${digest}`;
}

export function formatHindiRelativeOrDate(date: Date | null): string {
  if (!date || Number.isNaN(date.getTime())) {
    return "हाल ही में";
  }
  return new Intl.DateTimeFormat("hi-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(date);
}
