"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ShieldCheck } from "lucide-react";
import { Logo } from "@/components/app/logo";

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-2">
      <div className="flex flex-col px-8 py-11 sm:px-16">
        <Link href="/" aria-label="AvaCore home">
          <Logo />
        </Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-16">
          <div className="animate-fade-up">{children}</div>
        </div>
        <p className="text-xs text-muted-foreground">© 2026 AvaCore Labs</p>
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
