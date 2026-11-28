"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import type { AuthPurpose } from "@/lib/auth/constants";
import {
  requestAuthCode,
  verifyAuthCode,
} from "@/lib/client/auth-api";

type Step = "email" | "code";

type EmailOtpFormProps = {
  purpose: AuthPurpose;
  title: string;
  description: string;
  submitEmailLabel: string;
  footer: ReactNode;
  recoverLink?: boolean;
};

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/dashboard";
  }
  return raw;
}

export function EmailOtpForm({
  purpose,
  title,
  description,
  submitEmailLabel,
  footer,
  recoverLink = false,
}: EmailOtpFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get("next"));

  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const sendCode = useCallback(
    async (targetEmail: string) => {
      setError("");
      setInfo("");
      setSending(true);
      const result = await requestAuthCode({
        email: targetEmail,
        purpose,
      });
      setSending(false);

      if (!result.ok) {
        setError(result.error.message);
        return false;
      }

      setEmail(result.email);
      setStep("code");
      setInfo(
        `Code sent to ${result.email}. It expires in ${Math.round(result.expiresInSeconds / 60)} minutes.`,
      );
      setCode("");
      return true;
    },
    [purpose],
  );

  const onEmailSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const value = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setError("Enter a valid email address.");
      return;
    }
    await sendCode(value);
  };

  const onVerify = async (value: string) => {
    if (value.length !== 6 || verifying) return;
    setError("");
    setVerifying(true);
    const result = await verifyAuthCode({
      email,
      code: value,
      purpose,
    });
    setVerifying(false);

    if (!result.ok) {
      setError(result.error.message);
      if (
        result.error.code === "EXPIRED_CODE" ||
        result.error.code === "TOO_MANY_ATTEMPTS" ||
        result.error.code === "CODE_CONSUMED"
      ) {
        setCode("");
      }
      return;
    }

    setInfo("Signed in. Redirecting…");
    router.replace(nextPath);
    router.refresh();
  };

  return (
    <>
      <h1 className="font-display text-5xl leading-none text-foreground">
        {title}
      </h1>
      <p className="mt-1.5 text-sm text-muted-foreground">{description}</p>

      {step === "email" ? (
        <form onSubmit={onEmailSubmit} noValidate className="mt-8 space-y-6">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              className="h-10"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={!!error}
              disabled={sending}
            />
          </div>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <Button
            type="submit"
            disabled={sending}
            className="h-10 w-full bg-gradient-primary shadow-button active:scale-[0.99]"
          >
            {sending ? <Loader2 className="animate-spin" /> : null}{" "}
            {sending ? "Sending code…" : submitEmailLabel}
          </Button>
          {recoverLink ? (
            <p className="text-center text-xs text-muted-foreground">
              Lost access?{" "}
              <Link
                href="/recover"
                className="font-medium text-primary hover:underline"
              >
                Recover account
              </Link>
            </p>
          ) : null}
        </form>
      ) : (
        <div className="mt-8 space-y-6">
          {info ? (
            <p className="text-sm text-muted-foreground" role="status">
              {info}
            </p>
          ) : null}
          <div className="space-y-2">
            <Label htmlFor="otp">Verification code</Label>
            <InputOTP
              id="otp"
              maxLength={6}
              value={code}
              onChange={(value) => {
                setCode(value);
                setError("");
                if (value.length === 6) {
                  void onVerify(value);
                }
              }}
              disabled={verifying}
              autoFocus
            >
              <InputOTPGroup>
                <InputOTPSlot index={0} className="h-11 w-11 text-base" />
                <InputOTPSlot index={1} className="h-11 w-11 text-base" />
                <InputOTPSlot index={2} className="h-11 w-11 text-base" />
                <InputOTPSlot index={3} className="h-11 w-11 text-base" />
                <InputOTPSlot index={4} className="h-11 w-11 text-base" />
                <InputOTPSlot index={5} className="h-11 w-11 text-base" />
              </InputOTPGroup>
            </InputOTP>
          </div>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <Button
            type="button"
            disabled={verifying || code.length !== 6}
            onClick={() => void onVerify(code)}
            className="h-10 w-full bg-gradient-primary shadow-button active:scale-[0.99]"
          >
            {verifying ? <Loader2 className="animate-spin" /> : null}{" "}
            {verifying ? "Verifying…" : "Verify and continue"}
          </Button>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <button
              type="button"
              className="font-medium text-primary hover:underline disabled:opacity-50"
              disabled={sending}
              onClick={() => void sendCode(email)}
            >
              {sending ? "Resending…" : "Resend code"}
            </button>
            <button
              type="button"
              className="hover:underline"
              disabled={sending || verifying}
              onClick={() => {
                setStep("email");
                setCode("");
                setError("");
                setInfo("");
              }}
            >
              Use a different email
            </button>
          </div>
        </div>
      )}

      <div className="mt-8">{footer}</div>
    </>
  );
}
