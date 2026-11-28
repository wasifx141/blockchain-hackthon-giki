/**
 * Resend email delivery for verification / recovery codes.
 */

import { Resend } from "resend";
import { AUTH_EMAIL_FROM, type AuthPurpose } from "@/lib/auth/constants";
import { AuthError } from "@/lib/auth/errors";

function getResendClient(): Resend {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    throw new AuthError(
      "MISCONFIGURED",
      "RESEND_API_KEY is not set. Add it to .env.local to send verification emails.",
      503,
    );
  }
  return new Resend(apiKey);
}

function purposeCopy(purpose: AuthPurpose): { subject: string; headline: string } {
  switch (purpose) {
    case "signup":
      return {
        subject: "Your AvaCore verification code",
        headline: "Verify your email to create your AvaCore account",
      };
    case "signin":
      return {
        subject: "Your AvaCore sign-in code",
        headline: "Use this code to sign in to AvaCore",
      };
    case "recovery":
      return {
        subject: "Your AvaCore recovery code",
        headline: "Use this code to recover access to your AvaCore account",
      };
  }
}

export async function sendVerificationEmail(input: {
  email: string;
  code: string;
  purpose: AuthPurpose;
  ttlMinutes: number;
}): Promise<void> {
  const { subject, headline } = purposeCopy(input.purpose);
  const resend = getResendClient();

  const html = `
<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background:#0b0f14;font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#e8eef7;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0b0f14;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background:#121820;border:1px solid #243041;border-radius:16px;padding:32px;">
            <tr>
              <td>
                <p style="margin:0 0 8px;font-size:13px;letter-spacing:0.08em;text-transform:uppercase;color:#7dd3c0;">AvaCore</p>
                <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#e8eef7;">${headline}</h1>
                <p style="margin:0 0 24px;font-size:15px;line-height:1.5;color:#9db0c7;">Enter this one-time code. It expires in ${input.ttlMinutes} minutes and can only be used once.</p>
                <p style="margin:0 0 24px;font-size:36px;letter-spacing:0.28em;font-weight:700;color:#e8eef7;text-align:center;">${input.code}</p>
                <p style="margin:0;font-size:13px;line-height:1.5;color:#6b7f96;">If you did not request this, you can ignore this email.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`.trim();

  const text = [
    "AvaCore",
    headline,
    "",
    `Your code: ${input.code}`,
    `Expires in ${input.ttlMinutes} minutes. Single use only.`,
    "",
    "If you did not request this, ignore this email.",
  ].join("\n");

  const { error } = await resend.emails.send({
    from: AUTH_EMAIL_FROM,
    to: input.email,
    subject,
    html,
    text,
  });

  if (error) {
    console.error("[auth-email] Resend error:", error);
    throw new AuthError(
      "EMAIL_SEND_FAILED",
      "Could not send the verification email. Try again shortly.",
      502,
    );
  }
}
