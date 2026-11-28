// Six-digit one-time codes for password recovery.
//  - Generated with the operating system's cryptographic random source (crypto.randomInt).
//  - Never stored: the database keeps only HMAC-SHA256(server key, user id + expiry + code). Six digits alone would be
//    easy to brute-force from a plain hash; the keyed hash cannot be checked without the server key, which never
//    leaves the API process. The key is derived from JWT_SECRET, so rotating that secret also cancels open codes.
//  - Compared in constant time.
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { config } from "../config.js";

export const OTP_PATTERN = /^\d{6}$/;

let key: Buffer | null = null;
const otpKey = () => (key ??= createHash("sha256").update(`password-reset-otp:v1:${config.jwtSecret}`).digest());

/** A uniformly random six-digit code, "000000" to "999999". */
export function generateOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/** The value stored in password_reset_token.token_hash (64 hex characters). */
export function otpHash(userId: number, expiresAt: Date, code: string): string {
  return createHmac("sha256", otpKey()).update(`${userId}:${expiresAt.toISOString()}:${code}`).digest("hex");
}

/** Constant-time check of a submitted code against a stored hash. */
export function otpMatches(storedHash: string, userId: number, expiresAt: Date, code: string): boolean {
  if (!OTP_PATTERN.test(code)) return false;
  const a = Buffer.from(otpHash(userId, expiresAt, code), "hex");
  const b = Buffer.from(storedHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

// ---------------------------------------------------------------- reset authorization ("grant")
// After a code is verified it is consumed, and the server issues a one-time reset authorization: 32 random bytes,
// returned to the browser once (kept in memory there), stored only as a keyed hash in the same password_reset_token
// table. The hash uses a different label than code hashes, so a code row can never be presented as an authorization.
// The authorization alone identifies the account; nothing the client sends can point it at another account.

export const RESET_GRANT_PATTERN = /^[A-Za-z0-9_-]{43}$/; // base64url of 32 bytes

/** A new reset authorization (base64url, 43 characters). */
export function generateResetGrant(): string {
  return randomBytes(32).toString("base64url");
}

/** The value stored in password_reset_token.token_hash for a reset authorization (64 hex characters). */
export function resetGrantHash(grant: string): string {
  return createHmac("sha256", otpKey()).update(`reset-grant:v1:${grant}`).digest("hex");
}
