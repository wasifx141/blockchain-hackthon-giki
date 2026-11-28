"use client";

import Link from "next/link";
import { Suspense } from "react";

import { EmailOtpForm } from "@/components/landing/email-otp-form";
import { AuthShell } from "@/components/landing/auth-shell";

function SignUpForm() {
  return (
    <EmailOtpForm
      purpose="signup"
      title="Create your account"
      description="Enter your email and we’ll send a verification code. No password needed."
      submitEmailLabel="Send verification code"
      footer={
        <>
          <p className="text-xs text-muted-foreground">
            By creating an account you agree to our Terms and Privacy Policy.
          </p>
          <p className="mt-6 text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link
              href="/sign-in"
              className="font-medium text-primary hover:underline"
            >
              Sign in
            </Link>
          </p>
        </>
      }
    />
  );
}

export default function SignUpPage() {
  return (
    <AuthShell>
      <Suspense
        fallback={
          <p className="text-sm text-muted-foreground">Loading…</p>
        }
      >
        <SignUpForm />
      </Suspense>
    </AuthShell>
  );
}
