import test from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword } from "../../src/lib/auth/password";
import {
  generateSessionToken,
  hashSessionToken,
  isPlausibleSessionTokenFormat,
} from "../../src/lib/auth/tokens";

test("password hashing produces salted scrypt PHC format and verifies matching password", async () => {
  const secret = "TestJournalistPass!2026#Secure";
  const hash1 = await hashPassword(secret);
  const hash2 = await hashPassword(secret);

  assert.ok(hash1.startsWith("$scrypt$ln=15,r=8,p=1$"));
  assert.notEqual(hash1, hash2, "Different salts must produce distinct hashes");
  assert.equal(await verifyPassword(secret, hash1), true);
  assert.equal(await verifyPassword(secret, hash2), true);
});

test("incorrect password and malformed hash strings are cleanly rejected", async () => {
  const hash = await hashPassword("ValidEditorialSecret99!");
  assert.equal(await verifyPassword("WrongEditorialSecret99!", hash), false);
  assert.equal(await verifyPassword("", hash), false);
  assert.equal(await verifyPassword("anything", "plain-text-password"), false);
  assert.equal(await verifyPassword("anything", "$scrypt$ln=2,r=8,p=1$abc$def"), false);
});

test("session token generation creates unique CSPRNG tokens and deterministic SHA-256 digests", () => {
  const t1 = generateSessionToken();
  const t2 = generateSessionToken();

  assert.notEqual(t1, t2);
  assert.equal(isPlausibleSessionTokenFormat(t1), true);
  assert.equal(isPlausibleSessionTokenFormat("short"), false);
  assert.equal(isPlausibleSessionTokenFormat("bad token with spaces!"), false);

  const h1 = hashSessionToken(t1);
  const h1Repeat = hashSessionToken(t1);
  const h2 = hashSessionToken(t2);

  assert.equal(h1.length, 64);
  assert.equal(h1, h1Repeat);
  assert.notEqual(h1, t1, "Stored token hash must never equal raw token");
  assert.notEqual(h1, h2);
});
