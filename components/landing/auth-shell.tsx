"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ShieldCheck } from "lucide-react";
import { Logo } from "@/components/app/logo";

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-2">
      <div className="flex flex-col px-8 py-11 sm:px-16">
        <Link href="/" aria-label="ChainPilot home">
          <Logo />
        </Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-16">
          <div className="animate-fade-up">{children}</div>
        </div>
        <p className="text-xs text-muted-foreground">© 2026 ChainPilot Labs</p>
      </div>
      <div className="relative hidden overflow-hidden bg-ink p-16 text-ink-foreground lg:flex lg:flex-col lg:justify-end">
        <div className="bg-hero-glow pointer-events-none absolute inset-0" />
        <div className="relative max-w-md">
          <ShieldCheck className="size-8 text-primary-glow" />
          <blockquote className="mt-6 font-display text-4xl leading-[1.1]">
            &ldquo;We launched our membership NFT in an afternoon — and I
            understood every line of it.&rdquo;
          </blockquote>
          <p className="mt-6 text-sm text-ink-muted">
            Maya Chen · Founder, Lumen Studio
          </p>
          <div className="mt-10 grid grid-cols-3 gap-8 border-t border-ink-border pt-8 text-sm">
            {(
              [
                ["38k+", "Contracts"],
                ["7", "Networks"],
                ["0", "Keys held"],
              ] as const
            ).map(([v, l]) => (
              <div key={l}>
                <div className="font-display text-3xl">{v}</div>
                <div className="text-ink-muted">{l}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SocialButtons() {
  const btn =
    "inline-flex h-10 items-center justify-center gap-3 rounded-2xl border glass text-sm font-medium text-foreground shadow-soft transition-colors hover:bg-accent";
  return (
    <div className="grid grid-cols-3 gap-3">
      {/* TODO: Wire real OAuth / wallet social login */}
      <button type="button" className={btn} aria-label="Continue with Google">
        <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
          <path
            fill="currentColor"
            d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3ZM12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22ZM6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2L6.4 14ZM12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10c.8-2.3 3-4.1 5.6-4.1Z"
          />
        </svg>
        Google
      </button>
      <button type="button" className={btn} aria-label="Continue with GitHub">
        <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
          <path
            fill="currentColor"
            d="M12 2a10 10 0 0 0-3.2 19.5c.5.1.7-.2.7-.5v-1.7c-2.8.6-3.4-1.3-3.4-1.3-.4-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.6 2.4 1.1 3 .9.1-.7.4-1.1.6-1.4-2.2-.3-4.6-1.1-4.6-5 0-1.1.4-2 1-2.7-.1-.3-.4-1.3.1-2.7 0 0 .8-.3 2.8 1a9.6 9.6 0 0 1 5 0c1.9-1.3 2.8-1 2.8-1 .5 1.4.2 2.4.1 2.7.6.7 1 1.6 1 2.7 0 3.9-2.3 4.7-4.6 5 .4.3.7.9.7 1.9v2.8c0 .3.2.6.7.5A10 10 0 0 0 12 2Z"
          />
        </svg>
        GitHub
      </button>
      <button type="button" className={btn} aria-label="Continue with wallet">
        <span className="size-3.5 rounded-sm bg-gradient-primary" /> Wallet
      </button>
    </div>
  );
}

export function Divider() {
  return (
    <div className="relative my-6 text-center text-xs text-muted-foreground">
      <span className="absolute inset-x-0 top-1/2 h-px bg-border" />
      <span className="relative bg-background px-4">or continue with email</span>
    </div>
  );
}
