"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AuthShell,
  Divider,
  SocialButtons,
} from "@/components/landing/auth-shell";
import { setDummyAuthSession } from "@/lib/dummy-auth";

/**
 * Demo sign-in. No real backend — stores a localStorage flag then goes to dashboard.
 * TODO: Connect to real auth endpoint when available. Wallet identity remains primary.
 */
export default function SignInPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? "");
    const pw = String(f.get("password") ?? "");
    if (!/^\S+@\S+\.\S+$/.test(email))
      return setError("Enter a valid email address.");
    if (pw.length < 8)
      return setError("Password must be at least 8 characters.");
    setError("");
    setLoading(true);
    setDummyAuthSession({
      email,
      signedInAt: new Date().toISOString(),
    });
    setTimeout(() => {
      router.push("/dashboard");
    }, 900);
  };

  return (
    <AuthShell>
      <h1 className="font-display text-5xl leading-none text-foreground">
        Welcome back
      </h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        Sign in to manage your contracts.
      </p>
      <div className="mt-8">
        <SocialButtons />
      </div>
      <Divider />
      <form onSubmit={onSubmit} noValidate className="space-y-6">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            placeholder="you@company.com"
            className="h-10"
            aria-invalid={!!error}
          />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <a
              href="#"
              className="text-xs font-medium text-primary hover:underline"
            >
              Forgot password?
            </a>
          </div>
          <Input
            id="password"
            name="password"
            type="password"
            placeholder="••••••••"
            className="h-10"
            aria-invalid={!!error}
          />
        </div>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Button
          type="submit"
          disabled={loading}
          className="h-10 w-full bg-gradient-primary shadow-button active:scale-[0.99]"
        >
          {loading ? <Loader2 className="animate-spin" /> : null}{" "}
          {loading ? "Please wait…" : "Sign in"}
        </Button>
      </form>
      <p className="mt-8 text-sm text-muted-foreground">
        New to ChainPilot?{" "}
        <Link
          href="/sign-up"
          className="font-medium text-primary hover:underline"
        >
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}
