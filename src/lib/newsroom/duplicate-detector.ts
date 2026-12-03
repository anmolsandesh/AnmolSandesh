import type { DuplicateMatchReason } from "@/types/newsroom";
import { normalizeHeadline } from "./url-normalizer";

export interface DuplicateCandidateRecord {
  id: string;
  kind: "imported" | "cms";
  sourceId?: string;
  guid?: string | null;
  canonicalUrlHash?: string;
  title: string;
  normalizedTitle?: string;
  contentHash?: string | null;
  text?: string | null;
}

export interface DuplicateMatchResult {
  matchedId: string;
  matchedKind: "imported" | "cms";
  reason: DuplicateMatchReason;
  confidenceScore: number;
}

function tokenizeNormalizedText(text: string): Set<string> {
  const norm = normalizeHeadline(text);
  const tokens = norm.split(" ").filter((t) => t.length >= 2);
  return new Set(tokens);
}

export function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function buildWordShingles(text: string, k = 3): Set<string> {
  const words = normalizeHeadline(text).split(" ").filter(Boolean);
  const shingles = new Set<string>();
  if (words.length < k) {
    if (words.length > 0) shingles.add(words.join(" "));
    return shingles;
  }
  for (let i = 0; i <= words.length - k; i += 1) {
    shingles.add(words.slice(i, i + k).join(" "));
  }
  return shingles;
}

export function detectDuplicatesForArticle(
  target: {
    sourceId: string;
    guid?: string | null;
    canonicalUrlHash: string;
    title: string;
    contentHash?: string | null;
    text?: string | null;
  },
  existing: DuplicateCandidateRecord[],
): DuplicateMatchResult[] {
  const matches: DuplicateMatchResult[] = [];
  const targetTitleTokens = tokenizeNormalizedText(target.title);
  const targetNormalizedTitle = normalizeHeadline(target.title);
  const targetShingles =
    target.text && target.text.length >= 120 ? buildWordShingles(target.text) : null;

  for (const candidate of existing) {
    // 1. Canonical URL hash exact match
    if (
      candidate.canonicalUrlHash &&
      candidate.canonicalUrlHash === target.canonicalUrlHash
    ) {
      matches.push({
        matchedId: candidate.id,
        matchedKind: candidate.kind,
        reason: "canonical_url",
        confidenceScore: 100,
      });
      continue;
    }

    // 2. Source GUID exact match within same source
    if (
      target.guid &&
      candidate.kind === "imported" &&
      candidate.sourceId === target.sourceId &&
      candidate.guid &&
      candidate.guid === target.guid
    ) {
      matches.push({
        matchedId: candidate.id,
        matchedKind: candidate.kind,
        reason: "guid",
        confidenceScore: 99,
      });
      continue;
    }

    // 3. Exact or high-similarity headline match
    const candNormalized =
      candidate.normalizedTitle ?? normalizeHeadline(candidate.title);
    if (targetNormalizedTitle && candNormalized === targetNormalizedTitle) {
      matches.push({
        matchedId: candidate.id,
        matchedKind: candidate.kind,
        reason: "headline_similarity",
        confidenceScore: 96,
      });
      continue;
    }

    const titleSim = jaccardSimilarity(
      targetTitleTokens,
      tokenizeNormalizedText(candidate.title),
    );
    if (titleSim >= 0.78 && targetTitleTokens.size >= 4) {
      matches.push({
        matchedId: candidate.id,
        matchedKind: candidate.kind,
        reason: "headline_similarity",
        confidenceScore: Math.round(titleSim * 100),
      });
      continue;
    }

    // 4. Content hash or shingle similarity
    if (
      target.contentHash &&
      candidate.contentHash &&
      target.contentHash === candidate.contentHash
    ) {
      matches.push({
        matchedId: candidate.id,
        matchedKind: candidate.kind,
        reason: "content_similarity",
        confidenceScore: 95,
      });
      continue;
    }

    if (targetShingles && candidate.text && candidate.text.length >= 120) {
      const contentSim = jaccardSimilarity(
        targetShingles,
        buildWordShingles(candidate.text),
      );
      if (contentSim >= 0.65) {
        matches.push({
          matchedId: candidate.id,
          matchedKind: candidate.kind,
          reason: "content_similarity",
          confidenceScore: Math.round(contentSim * 100),
        });
      }
    }
  }

  return matches.sort((a, b) => b.confidenceScore - a.confidenceScore);
}
