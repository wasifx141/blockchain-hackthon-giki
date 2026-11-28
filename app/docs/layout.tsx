"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Logo } from "@/components/app/logo";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { DocsMobileNav } from "@/components/docs/docs-mobile-nav";
import { DocsSidebar } from "@/components/docs/docs-sidebar";

export default function DocsLayout({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState("");

  return (
    <div className="bg-aura min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/90 md:bg-background/55 md:backdrop-blur-2xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-5 sm:gap-4 md:px-10">
          <DocsMobileNav query={query} onQueryChange={setQuery} />
          <Link href="/" aria-label="ChainPilot home" className="shrink-0">
            <Logo />
          </Link>
          <span className="hidden h-5 w-px bg-border/80 sm:block" aria-hidden />
          <span className="hidden rounded-md border border-border/70 bg-accent/50 px-2 py-0.5 text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase sm:inline">
            Docs
          </span>
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <Link
              href="/dashboard"
              className="hidden rounded-lg px-3.5 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground sm:inline-flex"
            >
              Open app
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-0 px-5 md:px-10 lg:grid-cols-[16.25rem_minmax(0,1fr)] lg:gap-12">
        <DocsSidebar query={query} onQueryChange={setQuery} />
        <main className="min-w-0 py-10 lg:py-11">{children}</main>
      </div>
    </div>
  );
}
