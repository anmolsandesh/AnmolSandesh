export const SESSION_COOKIE_NAME = "__Host-anmol_session";
export const OAUTH_TX_COOKIE_NAME = "__Host-anmol_oauth_tx";
export const OAUTH_TX_TTL_MS = 10 * 60 * 1000; // 10 minutes

export const SESSION_IDLE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
export const SESSION_ABSOLUTE_MAX_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const SESSION_RENEW_THRESHOLD_MS = 6 * 60 * 60 * 1000; // Renew when < 6h left

export const LOGIN_MAX_FAILED_ATTEMPTS = 5;
export const LOGIN_LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes

export const IP_THROTTLE_MAX_REQUESTS = 20;
export const IP_THROTTLE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

export const SCRYPT_PARAMS = {
  N: 32768, // 2^15
  ln: 15,
  r: 8,
  p: 1,
  keylen: 64,
  maxmem: 64 * 1024 * 1024, // 64 MiB required for N=32768, r=8 in Node.js crypto.scrypt
} as const;
