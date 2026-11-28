/**
 * Hashing helpers for OTP codes and session tokens.
 */

import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

/** Pepper hashes with AUTH_SECRET when set (recommended in production). */
function peppered(value: string): string {
  const secret = process.env.AUTH_SECRET?.trim() ?? "";
  return secret ? `${secret}:${value}` : value;
}

export function hashSecret(value: string): string {
  return createHash("sha256").update(peppered(value)).digest("hex");
}

export function secretsEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/** Cryptographically strong 6-digit numeric OTP (000000–999999). */
export function generateOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/** Opaque session token stored in the httpOnly cookie. */
export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}
