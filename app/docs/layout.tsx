"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Logo } from "@/components/app/logo";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { docs, docSections } from "@/lib/docs-content";
import { cn } from "@/lib/utils";

export default function DocsLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [q, setQ] = useState("");
  const filtered = docs.filter((d) =>
    (d.title + d.lead).toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <div className="bg-aura min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b bg-background/90 md:bg-background/60 md:backdrop-blur-2xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-6 md:px-11">
          <Link href="/" aria-label="ChainPilot home">
            <Logo />
          </Link>
          <span className="hidden text-sm text-muted-foreground sm:inline">
            Docs
          </span>
          <div className="ml-auto flex items-center gap-2">
            <Link
              href="/dashboard"
              className="hidden rounded-md px-4 py-2 text-sm text-muted-foreground hover:text-foreground sm:block"
            >
              Open app
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-7xl gap-10 px-6 md:px-11 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)] lg:overflow-y-auto lg:py-11">
          <label className="glass mt-8 flex h-10 items-center gap-3 rounded-xl border px-4 lg:mt-0">
            <Search className="size-4 text-muted-foreground" />
            <input
              aria-label="Search docs"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search docs"
              className="w-full bg-transparent text-sm outline-hidden placeholder:text-muted-foreground"
            />
          </label>
          <nav aria-label="Documentation" className="mt-8 space-y-8">
            {docSections.map((s) => {
              const pages = filtered.filter((d) => d.section === s);
              if (!pages.length) return null;
              return (
                <div key={s}>
                  <p className="eyebrow px-3">{s}</p>
                  <ul className="mt-3 space-y-0.5">
                    {pages.map((d) => {
                      const href = `/docs/${d.slug}`;
                      const active = pathname === href;
                      return (
                        <li key={d.slug}>
                          <Link
                            href={href}
                            className={cn(
                              "block rounded-lg px-3 py-2 text-sm transition-colors",
                              active
                                ? "bg-accent font-medium text-foreground"
                                : "text-muted-foreground hover:text-foreground",
                            )}
                          >
                            {d.title}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
            {!filtered.length && (
              <p className="px-3 text-sm text-muted-foreground">
                No pages match “{q}”.
              </p>
            )}
          </nav>
        </aside>
        <main className="min-w-0 py-11">{children}</main>
      </div>
    </div>
  );
}
