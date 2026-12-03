import {
  IP_THROTTLE_MAX_REQUESTS,
  IP_THROTTLE_WINDOW_MS,
} from "./constants";

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * In-memory sliding-window throttler for login endpoints.
 * Suitable for single-worker Hostinger Node.js deployments; multi-worker horizontal
 * scaling should back this interface with shared MySQL or Redis storage.
 */
export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly maxRequests = IP_THROTTLE_MAX_REQUESTS,
    private readonly windowMs = IP_THROTTLE_WINDOW_MS,
  ) {}

  check(key: string, nowMs = Date.now()): RateLimitDecision {
    const normalizedKey = key || "unknown";
    const cutoff = nowMs - this.windowMs;
    const existing = (this.hits.get(normalizedKey) ?? []).filter((ts) => ts > cutoff);

    if (existing.length >= this.maxRequests) {
      const oldest = existing[0];
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((oldest + this.windowMs - nowMs) / 1000),
      );
      this.hits.set(normalizedKey, existing);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
      };
    }

    existing.push(nowMs);
    this.hits.set(normalizedKey, existing);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - existing.length),
      retryAfterSeconds: 0,
    };
  }

  reset(key?: string): void {
    if (key) {
      this.hits.delete(key);
    } else {
      this.hits.clear();
    }
  }
}

export const loginIpRateLimiter = new SlidingWindowRateLimiter();

export function extractClientIp(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 45);
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp ? realIp.slice(0, 45) : null;
}
