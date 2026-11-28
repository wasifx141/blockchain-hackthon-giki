"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { InteractiveHoverButton } from "@/components/ui/interactive-hover-button";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { Logo } from "@/components/app/logo";

const navLinkClass =
  "whitespace-nowrap rounded-full px-3.5 py-2 text-[13px] font-bold uppercase tracking-wide text-muted-foreground underline-offset-4 transition-colors hover:bg-card/70 hover:text-foreground hover:underline";

const textLinkClass =
  "hidden whitespace-nowrap rounded-md px-3 py-2 text-[13px] font-bold uppercase tracking-wide text-muted-foreground underline-offset-4 hover:text-foreground hover:underline sm:block";

export function SiteNav() {
  const router = useRouter();

  return (
    <header className="sticky top-0 z-30 border-b border-border/40 bg-background/90 md:bg-background/40 md:backdrop-blur-2xl md:backdrop-saturate-150">
      <div className="mx-auto grid h-16 max-w-7xl grid-cols-[auto_1fr_auto] items-center gap-3 px-4 sm:gap-8 sm:px-6 md:px-11">
        <Link href="/" aria-label="AvaCore home" className="min-w-0">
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
              ["#pricing", "Pricing"],
            ] as const
          ).map(([h, l]) => (
            <a key={h} href={h} className={navLinkClass}>
              {l}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-1.5">
          <Link href="/docs" className={textLinkClass}>
            Docs
          </Link>
          <ThemeToggle />
          <Link href="/sign-in" className={textLinkClass}>
            Sign in
          </Link>
          <InteractiveHoverButton
            text="Start building"
            onClick={() => router.push("/sign-up")}
            className="h-9 w-36 shrink-0 whitespace-nowrap rounded-md border-primary py-0 text-[13px] uppercase tracking-wide sm:w-44 [&_svg]:size-4"
          />
        </div>
      </div>
    </header>
  );
}
