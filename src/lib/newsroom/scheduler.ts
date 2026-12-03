import crypto from "node:crypto";

export function computeNextRetryDate(attemptCount: number, now = new Date()): Date {
  const safeAttempt = Math.max(1, attemptCount);
  const delaySeconds = Math.min(30 * 60, 60 * Math.pow(2, safeAttempt - 1));
  return new Date(now.getTime() + delaySeconds * 1000);
}

export function isSourceDueForFetch(
  source: {
    isActive: boolean;
    fetchIntervalMinutes: number;
    lastAttemptAt: Date | null;
  },
  now = new Date(),
): boolean {
  if (!source.isActive) return false;
  if (!source.lastAttemptAt) return true;
  const intervalMs = Math.max(5, source.fetchIntervalMinutes) * 60 * 1000;
  return now.getTime() - source.lastAttemptAt.getTime() >= intervalMs;
}

export interface CronVerificationResult {
  ok: boolean;
  code?: "CRON_NOT_CONFIGURED" | "UNAUTHORIZED" | "REPLAY_EXPIRED";
  message?: string;
}

export function verifyCronRequest(
  request: Request,
  configuredSecret = process.env.NEWSROOM_CRON_SECRET,
  nowMs = Date.now(),
): CronVerificationResult {
  const expected = configuredSecret?.trim();
  if (!expected) {
    return {
      ok: false,
      code: "CRON_NOT_CONFIGURED",
      message: "NEWSROOM_CRON_SECRET पर्यावरण चर कॉन्फ़िगर नहीं है।",
    };
  }

  const authHeader = request.headers.get("authorization")?.trim() ?? "";
  const bearer = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const headerSecret = request.headers.get("x-cron-secret")?.trim() ?? "";
  const provided = bearer || headerSecret;

  if (!provided) {
    return { ok: false, code: "UNAUTHORIZED", message: "अमान्य क्रॉन प्रमाणीकरण।" };
  }

  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, code: "UNAUTHORIZED", message: "अमान्य क्रॉन प्रमाणीकरण।" };
  }

  const tsHeader = request.headers.get("x-cron-timestamp")?.trim();
  if (tsHeader) {
    const ts = Number(tsHeader);
    if (!Number.isFinite(ts) || Math.abs(nowMs - ts) > 5 * 60 * 1000) {
      return {
        ok: false,
        code: "REPLAY_EXPIRED",
        message: "क्रॉन अनुरोध समय-सीमा समाप्त या अमान्य है।",
      };
    }
  }

  return { ok: true };
}
