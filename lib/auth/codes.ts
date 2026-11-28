/**
 * Email OTP issue + verify (hashed at rest, single-use, short TTL).
 */

import { getDb } from "@/lib/db";
import {
  AUTH_CODE_MAX_ATTEMPTS,
  AUTH_CODE_RATE_LIMIT_MAX,
  AUTH_CODE_RATE_LIMIT_WINDOW_MS,
  AUTH_CODE_RESEND_COOLDOWN_MS,
  AUTH_CODE_TTL_MS,
  type AuthPurpose,
} from "@/lib/auth/constants";
import { generateOtpCode, hashSecret, secretsEqual } from "@/lib/auth/crypto";
import { sendVerificationEmail } from "@/lib/auth/email";
import { AuthError } from "@/lib/auth/errors";
import { EmailVerificationPurpose } from "@/lib/generated/prisma";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new AuthError("INVALID_EMAIL", "Enter a valid email address.", 400);
  }
  const email = raw.trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) {
    throw new AuthError("INVALID_EMAIL", "Enter a valid email address.", 400);
  }
  return email;
}

function toPrismaPurpose(purpose: AuthPurpose): EmailVerificationPurpose {
  switch (purpose) {
    case "signup":
      return EmailVerificationPurpose.signup;
    case "signin":
      return EmailVerificationPurpose.signin;
    case "recovery":
      return EmailVerificationPurpose.recovery;
  }
}

async function assertCanRequestCode(email: string, purpose: AuthPurpose) {
  const db = getDb();
  const since = new Date(Date.now() - AUTH_CODE_RATE_LIMIT_WINDOW_MS);
  const recent = await db.emailVerification.count({
    where: {
      email,
      purpose: toPrismaPurpose(purpose),
      createdAt: { gte: since },
    },
  });
  if (recent >= AUTH_CODE_RATE_LIMIT_MAX) {
    throw new AuthError(
      "RATE_LIMITED",
      "Too many codes requested. Wait a few minutes and try again.",
      429,
    );
  }

  const latest = await db.emailVerification.findFirst({
    where: {
      email,
      purpose: toPrismaPurpose(purpose),
      consumedAt: null,
    },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (
    latest &&
    Date.now() - latest.createdAt.getTime() < AUTH_CODE_RESEND_COOLDOWN_MS
  ) {
    throw new AuthError(
      "RATE_LIMITED",
      "A code was just sent. Wait a minute before requesting another.",
      429,
    );
  }
}

/**
 * Issue a new OTP for the given purpose and email it via Resend.
 * Invalidates prior unused codes for the same email+purpose.
 */
export async function requestVerificationCode(input: {
  email: string;
  purpose: AuthPurpose;
}): Promise<{ ok: true; email: string; expiresInSeconds: number }> {
  const email = normalizeEmail(input.email);
  const db = getDb();

  const existing = await db.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (input.purpose === "signup" && existing) {
    throw new AuthError(
      "USER_EXISTS",
      "An account with this email already exists. Sign in instead.",
      409,
    );
  }
  if (
    (input.purpose === "signin" || input.purpose === "recovery") &&
    !existing
  ) {
    throw new AuthError(
      "USER_NOT_FOUND",
      "No account found for this email. Create an account first.",
      404,
    );
  }

  await assertCanRequestCode(email, input.purpose);

  const code = generateOtpCode();
  const expiresAt = new Date(Date.now() + AUTH_CODE_TTL_MS);

  // Neon HTTP adapter does not support $transaction — sequential writes.
  await db.emailVerification.updateMany({
    where: {
      email,
      purpose: toPrismaPurpose(input.purpose),
      consumedAt: null,
    },
    data: { consumedAt: new Date() },
  });
  await db.emailVerification.create({
    data: {
      email,
      purpose: toPrismaPurpose(input.purpose),
      codeHash: hashSecret(code),
      expiresAt,
    },
  });

  await sendVerificationEmail({
    email,
    code,
    purpose: input.purpose,
    ttlMinutes: Math.round(AUTH_CODE_TTL_MS / 60_000),
  });

  return {
    ok: true,
    email,
    expiresInSeconds: Math.round(AUTH_CODE_TTL_MS / 1000),
  };
}

/**
 * Validate a submitted OTP. Marks the row consumed on success.
 */
export async function consumeVerificationCode(input: {
  email: string;
  code: string;
  purpose: AuthPurpose;
}): Promise<{ email: string }> {
  const email = normalizeEmail(input.email);
  const code =
    typeof input.code === "string" ? input.code.trim().replace(/\s+/g, "") : "";
  if (!/^\d{6}$/.test(code)) {
    throw new AuthError(
      "INVALID_CODE",
      "Enter the 6-digit code from your email.",
      400,
    );
  }

  const db = getDb();
  const row = await db.emailVerification.findFirst({
    where: {
      email,
      purpose: toPrismaPurpose(input.purpose),
      consumedAt: null,
    },
    orderBy: { createdAt: "desc" },
  });

  if (!row) {
    throw new AuthError(
      "INVALID_CODE",
      "No active code found. Request a new one.",
      400,
    );
  }

  if (row.expiresAt.getTime() <= Date.now()) {
    await db.emailVerification.update({
      where: { id: row.id },
      data: { consumedAt: new Date() },
    });
    throw new AuthError(
      "EXPIRED_CODE",
      "This code has expired. Request a new one.",
      400,
    );
  }

  if (row.attemptCount >= AUTH_CODE_MAX_ATTEMPTS) {
    await db.emailVerification.update({
      where: { id: row.id },
      data: { consumedAt: new Date() },
    });
    throw new AuthError(
      "TOO_MANY_ATTEMPTS",
      "Too many incorrect attempts. Request a new code.",
      429,
    );
  }

  const matches = secretsEqual(row.codeHash, hashSecret(code));
  if (!matches) {
    const updated = await db.emailVerification.update({
      where: { id: row.id },
      data: { attemptCount: { increment: 1 } },
      select: { attemptCount: true },
    });
    if (updated.attemptCount >= AUTH_CODE_MAX_ATTEMPTS) {
      await db.emailVerification.update({
        where: { id: row.id },
        data: { consumedAt: new Date() },
      });
      throw new AuthError(
        "TOO_MANY_ATTEMPTS",
        "Too many incorrect attempts. Request a new code.",
        429,
      );
    }
    throw new AuthError(
      "INVALID_CODE",
      "That code is incorrect. Check the email and try again.",
      400,
    );
  }

  await db.emailVerification.update({
    where: { id: row.id },
    data: { consumedAt: new Date() },
  });

  return { email };
}
