/**
 * Resend email delivery for verification / recovery codes.
 */

import { Resend } from "resend";
import { AUTH_EMAIL_FROM, type AuthPurpose } from "@/lib/auth/constants";
import { AuthError } from "@/lib/auth/errors";

/** Brand hex values aligned with app/globals.css dark theme. */
const brand = {
  ink: "#080503",
  background: "#130e0a",
  card: "#1e1711",
  cardElevated: "#261e16",
  border: "#3a3026",
  primary: "#dea645",
  primaryGlow: "#eec96c",
  foreground: "#f3e7ce",
  muted: "#c8bca9",
  mutedDim: "#8a7f6e",
} as const;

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

function publicOrigin(): string {
  return process.env.AVACORE_PUBLIC_URL?.trim() || "http://localhost:3000";
}

function purposeCopy(purpose: AuthPurpose): {
  subject: string;
  headline: string;
  actionLabel: string;
  path: string;
} {
  switch (purpose) {
    case "signup":
      return {
        subject: "Your AvaCore verification code",
        headline: "Verify your email",
        actionLabel: "Finish creating your account",
        path: "/sign-up",
      };
    case "signin":
      return {
        subject: "Your AvaCore sign-in code",
        headline: "Sign in to AvaCore",
        actionLabel: "Continue to sign in",
        path: "/sign-in",
      };
    case "recovery":
      return {
        subject: "Your AvaCore recovery code",
        headline: "Recover your account",
        actionLabel: "Continue recovery",
        path: "/recover",
      };
  }
}

function logoMarkHtml(): string {
  return `
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;">
      <tr>
        <td width="36" height="36" align="center" valign="middle" style="width:36px;height:36px;background:linear-gradient(135deg, ${brand.primaryGlow}, ${brand.primary});background-color:${brand.primary};border-radius:9px;font-family:Georgia,'Times New Roman',serif;font-size:18px;font-weight:700;line-height:36px;color:${brand.background};">
          A
        </td>
        <td width="12" style="width:12px;font-size:0;line-height:0;">&nbsp;</td>
        <td style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:16px;font-weight:600;letter-spacing:-0.02em;color:${brand.foreground};">
          AvaCore
        </td>
      </tr>
    </table>`.trim();
}

function codeDigitsHtml(code: string): string {
  const digits = code.replace(/\s+/g, "").split("");
  const cells = digits
    .map(
      (digit, index) => `
        <td align="center" valign="middle" style="width:44px;height:52px;background:${brand.cardElevated};border:1px solid ${brand.border};border-radius:10px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:24px;font-weight:700;letter-spacing:0;line-height:52px;color:${brand.foreground};">${digit}</td>
        ${
          index < digits.length - 1
            ? `<td width="8" style="width:8px;font-size:0;line-height:0;">&nbsp;</td>`
            : ""
        }`,
    )
    .join("");

  return `
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin:0 auto;border-collapse:collapse;">
      <tr>
        ${cells}
      </tr>
    </table>`.trim();
}

function buildVerificationEmailHtml(input: {
  headline: string;
  actionLabel: string;
  code: string;
  ttlMinutes: number;
  ctaUrl: string;
}): string {
  const preheader = `Your code is ${input.code}. It expires in ${input.ttlMinutes} minutes.`;

  return `
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="dark" />
    <meta name="supported-color-schemes" content="dark" />
    <title>AvaCore</title>
    <!--[if mso]>
    <style type="text/css">
      body, table, td { font-family: Arial, Helvetica, sans-serif !important; }
    </style>
    <![endif]-->
  </head>
  <body style="margin:0;padding:0;background:${brand.background};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:${brand.foreground};-webkit-font-smoothing:antialiased;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">
      ${preheader}
    </div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:${brand.background};">
      <tr>
        <td align="center" style="padding:40px 16px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;border-collapse:collapse;">
            <tr>
              <td style="padding:0 4px 28px;">
                ${logoMarkHtml()}
              </td>
            </tr>
            <tr>
              <td style="background:${brand.card};border:1px solid ${brand.border};border-radius:18px;padding:0;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td style="height:3px;background:linear-gradient(90deg, ${brand.primaryGlow}, ${brand.primary});background-color:${brand.primary};border-radius:18px 18px 0 0;font-size:0;line-height:0;">&nbsp;</td>
                  </tr>
                  <tr>
                    <td style="padding:36px 36px 40px;">
                      <p style="margin:0 0 10px;font-size:12px;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;color:${brand.primary};">
                        One-time code
                      </p>
                      <h1 style="margin:0 0 12px;font-family:Impact,Haettenschweiler,'Arial Narrow Bold',sans-serif;font-size:34px;font-weight:400;line-height:1.05;letter-spacing:0.01em;text-transform:uppercase;color:${brand.foreground};">
                        ${input.headline}
                      </h1>
                      <p style="margin:0 0 32px;font-size:15px;line-height:1.55;color:${brand.muted};">
                        Enter this code in AvaCore. It expires in
                        <strong style="color:${brand.foreground};font-weight:600;">${input.ttlMinutes} minutes</strong>
                        and can only be used once.
                      </p>
                      ${codeDigitsHtml(input.code)}
                      <p style="margin:28px 0 0;font-size:13px;line-height:1.5;text-align:center;color:${brand.mutedDim};">
                        Tip: type or paste the code on the sign-in screen — no need to memorize it.
                      </p>
                      <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin:28px auto 0;border-collapse:collapse;">
                        <tr>
                          <td align="center" style="border-radius:10px;background:linear-gradient(135deg, ${brand.primaryGlow}, ${brand.primary});background-color:${brand.primary};">
                            <a href="${input.ctaUrl}" style="display:inline-block;padding:13px 28px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;font-weight:600;line-height:1;color:${brand.background};text-decoration:none;border-radius:10px;">
                              ${input.actionLabel}
                            </a>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:28px 8px 0;text-align:center;">
                <p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:${brand.mutedDim};">
                  If you did not request this, you can ignore this email.
                </p>
                <p style="margin:0;font-size:12px;line-height:1.5;color:${brand.mutedDim};">
                  © 2026 AvaCore Labs
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`.trim();
}

export async function sendVerificationEmail(input: {
  email: string;
  code: string;
  purpose: AuthPurpose;
  ttlMinutes: number;
}): Promise<void> {
  const { subject, headline, actionLabel, path } = purposeCopy(input.purpose);
  const resend = getResendClient();
  const ctaUrl = `${publicOrigin()}${path}`;

  const html = buildVerificationEmailHtml({
    headline,
    actionLabel,
    code: input.code,
    ttlMinutes: input.ttlMinutes,
    ctaUrl,
  });

  const text = [
    "AvaCore",
    headline,
    "",
    `Your code: ${input.code}`,
    `Expires in ${input.ttlMinutes} minutes. Single use only.`,
    "",
    `${actionLabel}: ${ctaUrl}`,
    "",
    "If you did not request this, ignore this email.",
    "© 2026 AvaCore Labs",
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
