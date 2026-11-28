"use client";

import Link from "next/link";
import { Suspense } from "react";

import { EmailOtpForm } from "@/components/landing/email-otp-form";
import { AuthShell } from "@/components/landing/auth-shell";

function RecoverForm() {
  return (
    <EmailOtpForm
      purpose="recovery"
      title="Recover access"
      description="Enter the email on your account. We’ll send a one-time code so you can sign back in."
      submitEmailLabel="Send recovery code"
      footer={
        <p className="text-sm text-muted-foreground">
          Remembered your email?{" "}
          <Link
            href="/sign-in"
            className="font-medium text-primary hover:underline"
          >
            Back to sign in
          </Link>
        </p>
      }
    />
  );
}

export default function RecoverPage() {
  return (
    <AuthShell>
      <Suspense
        fallback={
          <p className="text-sm text-muted-foreground">Loading…</p>
        }
      >
        <RecoverForm />
      </Suspense>
    </AuthShell>
  );
}
