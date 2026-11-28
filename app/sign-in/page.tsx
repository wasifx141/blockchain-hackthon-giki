"use client";

import Link from "next/link";
import { Suspense } from "react";

import { EmailOtpForm } from "@/components/landing/email-otp-form";
import { AuthShell } from "@/components/landing/auth-shell";

function SignInForm() {
  return (
    <EmailOtpForm
      purpose="signin"
      title="Welcome back"
      description="Sign in with a one-time code sent to your email."
      submitEmailLabel="Send sign-in code"
      recoverLink
      footer={
        <p className="text-sm text-muted-foreground">
          New to AvaCore?{" "}
          <Link
            href="/sign-up"
            className="font-medium text-primary hover:underline"
          >
            Create an account
          </Link>
        </p>
      }
    />
  );
}

export default function SignInPage() {
  return (
    <AuthShell>
      <Suspense
        fallback={
          <p className="text-sm text-muted-foreground">Loading…</p>
        }
      >
        <SignInForm />
      </Suspense>
    </AuthShell>
  );
}
