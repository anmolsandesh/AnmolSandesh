import crypto from "node:crypto";
import { SCRYPT_PARAMS } from "./constants";

function scryptAsync(
  password: string,
  salt: Buffer,
  keylen: number,
  options: crypto.ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keylen, options, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

/**
 * Hashes a user password with per-user 16-byte CSPRNG salt and Node.js scrypt,
 * returning a portable PHC-formatted string (`$scrypt$ln=15,r=8,p=1$salt$hash`).
 */
export async function hashPassword(plaintext: string): Promise<string> {
  if (!plaintext || plaintext.length > 256) {
    throw new Error("Password length out of valid bounds.");
  }
  const salt = crypto.randomBytes(16);
  const derived = await scryptAsync(plaintext, salt, SCRYPT_PARAMS.keylen, {
    N: SCRYPT_PARAMS.N,
    r: SCRYPT_PARAMS.r,
    p: SCRYPT_PARAMS.p,
    maxmem: SCRYPT_PARAMS.maxmem,
  });
  return `$scrypt$ln=${SCRYPT_PARAMS.ln},r=${SCRYPT_PARAMS.r},p=${SCRYPT_PARAMS.p}$${salt.toString("base64url")}$${derived.toString("base64url")}`;
}

/**
 * Verifies a plaintext password against a stored `$scrypt$...` PHC hash
 * using constant-time equality (`crypto.timingSafeEqual`).
 */
export async function verifyPassword(
  plaintext: string,
  storedHash: string,
): Promise<boolean> {
  if (!plaintext || !storedHash) return false;
  const parts = storedHash.split("$");
  // Expected format: ["", "scrypt", "ln=15,r=8,p=1", "<salt>", "<digest>"]
  if (parts.length !== 5 || parts[1] !== "scrypt") {
    return false;
  }

  const paramMatch = /^ln=(\d+),r=(\d+),p=(\d+)$/.exec(parts[2]);
  if (!paramMatch) return false;

  const ln = Number.parseInt(paramMatch[1], 10);
  const r = Number.parseInt(paramMatch[2], 10);
  const p = Number.parseInt(paramMatch[3], 10);
  if (ln < 12 || ln > 20 || r < 1 || r > 32 || p < 1 || p > 8) {
    return false;
  }

  try {
    const salt = Buffer.from(parts[3], "base64url");
    const expected = Buffer.from(parts[4], "base64url");
    if (salt.length < 8 || expected.length < 16 || expected.length > 128) {
      return false;
    }

    const N = 2 ** ln;
    const derived = await scryptAsync(plaintext, salt, expected.length, {
      N,
      r,
      p,
      maxmem: 128 * N * r * 2,
    });

    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

let cachedDummyHash: string | null = null;

/**
 * Performs dummy scrypt verification work when an email is not found so
 * login latency does not leak user existence via timing analysis.
 */
export async function verifyDummyPassword(plaintext: string): Promise<void> {
  if (!cachedDummyHash) {
    cachedDummyHash = await hashPassword(crypto.randomBytes(24).toString("hex"));
  }
  await verifyPassword(plaintext, cachedDummyHash);
}
