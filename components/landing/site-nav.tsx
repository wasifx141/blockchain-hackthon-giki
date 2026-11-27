"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { Logo } from "@/components/app/logo";

export function SiteNav() {
  return (
    <header className="sticky top-0 z-30 border-b border-border/40 bg-background/90 md:bg-background/40 md:backdrop-blur-2xl md:backdrop-saturate-150">
      <div className="mx-auto grid h-16 max-w-7xl grid-cols-[auto_1fr_auto] items-center gap-3 px-4 sm:gap-8 sm:px-6 md:px-11">
        <Link href="/" aria-label="ChainPilot home" className="min-w-0">
          {/* Text hidden on very small screens so CTA stays visible */}
          <span className="sm:hidden">
            <Logo hideText />
          </span>
          <span className="hidden sm:inline-flex">
            <Logo />
          </span>
        </Link>
        <nav className="glass mx-auto hidden items-center gap-1.5 rounded-full border p-1.5 md:flex">
          {(
            [
              ["#how", "Method"],
              ["#chains", "Networks"],
              ["#security", "Security"],
              ["#customers", "Field notes"],
            ] as const
          ).map(([h, l]) => (
            <a
              key={h}
              href={h}
              className="rounded-full px-5 py-2 text-sm text-muted-foreground transition-colors hover:bg-card/70 hover:text-foreground"
            >
              {l}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-1.5">
          <Link
            href="/docs"
            className="hidden rounded-md px-4 py-2 text-sm text-muted-foreground hover:text-foreground sm:block"
          >
            Docs
          </Link>
          <ThemeToggle />
          <Link
            href="/sign-in"
            className="hidden rounded-md px-4 py-2 text-sm text-muted-foreground hover:text-foreground sm:block"
          >
            Sign in
          </Link>
          <Link
            href="/sign-up"
            className="group inline-flex h-8 items-center gap-1.5 rounded-full bg-foreground px-3 text-sm font-medium text-background transition-colors hover:bg-primary hover:text-primary-foreground sm:gap-2 sm:px-4"
          >
            <span className="sm:hidden">Start</span>
            <span className="hidden sm:inline">Start building</span>{" "}
            <ArrowUpRight className="size-3.5 transition-transform group-hover:-translate-y-px group-hover:translate-x-px" />
          </Link>
        </div>
      </div>
    </header>
  );
}
