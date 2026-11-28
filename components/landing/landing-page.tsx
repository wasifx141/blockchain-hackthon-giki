"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  KeyRound,
  FlaskConical,
  FileCheck2,
} from "lucide-react";
import { SiteNav } from "@/components/landing/site-nav";
import { HeroTerminal } from "@/components/landing/hero-terminal";
import { PixelShaderBg } from "@/components/landing/pixel-shader-bg";
import { Logo } from "@/components/app/logo";
import { ChainIcon } from "@/components/app/chain-icon";
import { chains } from "@/lib/mock-data";

const steps = [
  {
    n: "01",
    title: "Describe",
    body: "Write what you need the way you'd explain it to a colleague. A token, an NFT drop, a revenue split.",
    meta: "~30 sec",
  },
  {
    n: "02",
    title: "Review",
    body: "Read Solidity composed from OpenZeppelin, with a plain-English note beside every function.",
    meta: "~5 min",
  },
  {
    n: "03",
    title: "Deploy",
    body: "Ship to a free testnet, then promote to mainnet. You sign every transaction in your own wallet.",
    meta: "~40 sec",
  },
  {
    n: "04",
    title: "Integrate",
    body: "Download the ABI, a typed SDK and React hooks. Paste them into your app and you're done.",
    meta: "~2 min",
  },
];

function Eyebrow({ n, children }: { n: string; children: string }) {
  return (
    <div className="flex items-center gap-4">
      <span className="glass rounded-full border px-3.5 py-0.5 font-mono text-[13px] text-primary">
        {n}
      </span>
      <span className="eyebrow">{children}</span>
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

/**
 * Marketing landing — visual match to frontend (Anton outline hero, pixel bg).
 */
export function LandingPage() {
  return (
    <div className="bg-aura relative isolate min-h-screen bg-background">
      <PixelShaderBg />
      <SiteNav />

      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-x-0 bottom-0 h-40 bg-linear-to-b from-transparent to-background" />
        </div>
        <div className="relative mx-auto grid max-w-7xl gap-20 px-6 pb-32 pt-16 md:px-11 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:pt-20 lg:pb-40">
          <div>
            <a
              href="#chains"
              className="animate-fade-up glass inline-flex items-center gap-3 rounded-full border px-4 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <span className="relative flex size-1.5">
                <span className="absolute inset-0 animate-ping rounded-full bg-primary/70" />
                <span className="size-1.5 rounded-full bg-primary" />
              </span>{" "}
              v2.4 — Avalanche & BNB Chain now live
            </a>
            <h1 className="mt-6 font-display text-[56px] leading-[0.92] text-foreground sm:text-[76px] xl:text-[84px]">
              <span className="text-outline">Smart contracts,</span>
              <br /> written in <em>plain</em>
              <br /> <em>English.</em>
            </h1>
            <p
              className="animate-fade-up mt-6 max-w-md text-lg leading-relaxed text-muted-foreground"
              style={{ animationDelay: "120ms" }}
            >
              AvaCore turns a conversation into audited Solidity and deploys
              it from{" "}
              <span className="text-foreground">your own wallet</span>. No
              toolchain. No guesswork. No custody.
            </p>
            <div
              className="animate-fade-up mt-8"
              style={{ animationDelay: "180ms" }}
            >
              <Link
                href="/sign-up"
                className="group relative inline-flex h-14 items-center gap-4 rounded-full bg-gradient-primary pl-10 pr-3 text-[15px] font-medium text-primary-foreground shadow-(--shadow-button) transition-transform hover:-translate-y-0.5 active:scale-[0.98]"
              >
                Deploy your first contract
                <span className="grid size-10 place-items-center rounded-full bg-background/90 text-primary transition-transform group-hover:rotate-45">
                  <ArrowUpRight className="size-4" />
                </span>
              </Link>
              <p className="mt-4 text-xs text-muted-foreground">
                Free on testnets · No card required
              </p>
            </div>
          </div>
          <div
            className="animate-fade-up relative lg:pl-8"
            style={{ animationDelay: "200ms" }}
          >
            <div
              aria-hidden
              className="glass absolute -inset-x-4 -bottom-6 top-8 hidden rotate-[-3deg] rounded-[2rem] border opacity-60 md:block"
            />
            <div
              aria-hidden
              className="glass absolute -inset-x-2 -bottom-3 top-4 hidden rotate-[1.5deg] rounded-[2rem] border opacity-80 md:block"
            />
            <div className="relative rounded-[1.75rem] shadow-(--shadow-elevated)">
              <HeroTerminal />
            </div>
          </div>
        </div>
      </section>

      <section id="chains" className="scroll-mt-14">
        <div className="mx-auto max-w-7xl">
          <div className="glass mx-4 grid overflow-hidden rounded-3xl border md:mx-8 md:grid-cols-[260px_1fr]">
            <div className="border-b p-8 md:border-b-0 md:border-r">
              <p className="eyebrow">Deploys to</p>
              <p className="mt-2 text-sm text-foreground">
                7 networks, each with a free testnet. Solana in Q1.
              </p>
            </div>
            <div className="relative overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]">
              <div className="animate-marquee flex w-max">
                {[...chains, ...chains].map((c, i) => (
                  <div
                    key={`${c.id}-${i}`}
                    className="flex items-center gap-4 border-r px-11 py-8"
                  >
                    <ChainIcon chain={c.id} />
                    <span className="text-sm font-medium text-foreground">
                      {c.name}
                    </span>
                    <span className="font-mono text-[13px] text-muted-foreground">
                      {c.avgFee}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="how" className="scroll-mt-14">
        <div className="mx-auto max-w-7xl px-6 py-32 md:px-11">
          <Eyebrow n="01">The method</Eyebrow>
          <div className="mt-10 grid gap-14 lg:grid-cols-[1fr_1.4fr]">
            <h2 className="font-display text-5xl leading-[1] text-foreground sm:text-7xl">
              Idea to mainnet,
              <br />
              <em className="text-muted-foreground">in four honest steps.</em>
            </h2>
            <ol className="divide-y border-y">
              {steps.map((s) => (
                <li
                  key={s.n}
                  className="group grid grid-cols-[48px_minmax(0,1fr)_auto] items-baseline gap-6 py-8 transition-colors"
                >
                  <span className="font-mono text-xs text-primary">{s.n}</span>
                  <div>
                    <h3 className="text-lg font-medium text-foreground transition-transform group-hover:translate-x-1">
                      {s.title}
                    </h3>
                    <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">
                      {s.body}
                    </p>
                  </div>
                  <span className="eyebrow">{s.meta}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section id="security" className="scroll-mt-14">
        <div className="mx-auto max-w-7xl px-6 py-32 md:px-11">
          <Eyebrow n="02">Security model</Eyebrow>
          <h2 className="mt-10 max-w-3xl font-display text-5xl leading-[1] text-foreground sm:text-7xl">
            Contracts are permanent.{" "}
            <em className="text-primary">So is our caution.</em>
          </h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {(
              [
                {
                  icon: FileCheck2,
                  t: "Audited parts only",
                  d: "Every contract is composed from OpenZeppelin modules. Nothing security-critical is ever generated from scratch.",
                  k: "OZ 5.1",
                },
                {
                  icon: FlaskConical,
                  t: "Testnet by default",
                  d: "New contracts land on a free testnet. Mainnet requires an explicit, separate confirmation.",
                  k: "Sepolia+",
                },
                {
                  icon: KeyRound,
                  t: "Non-custodial",
                  d: "You sign in your own wallet. We never see, store or request a private key — ever.",
                  k: "0 keys",
                },
              ] as const
            ).map((x) => (
              <div
                key={x.t}
                className="group glass relative flex min-h-[300px] flex-col rounded-3xl border p-10 transition-[translate,box-shadow] hover:-translate-y-1 hover:shadow-elevated"
              >
                <div className="flex items-center justify-between">
                  <x.icon className="size-8 text-primary" strokeWidth={1.5} />
                  <span className="eyebrow">{x.k}</span>
                </div>
                <h3 className="mt-auto pt-10 text-2xl font-semibold text-foreground">
                  {x.t}
                </h3>
                <p className="mt-3 text-base leading-relaxed text-muted-foreground">
                  {x.d}
                </p>
              </div>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap gap-3 font-mono text-sm">
            {[
              "Reentrancy",
              "Overflow",
              "Access control",
              "External calls",
              "ERC-2981",
              "Supply caps",
            ].map((c) => (
              <div
                key={c}
                className="glass flex items-center gap-3 rounded-full border px-7 py-4 font-semibold text-foreground"
              >
                <Check className="size-4 text-success" strokeWidth={2.5} /> {c}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="customers" className="scroll-mt-14">
        <div className="mx-auto max-w-7xl px-6 py-32 md:px-11">
          <Eyebrow n="03">Field notes</Eyebrow>
          <figure className="mt-12 max-w-4xl">
            <blockquote className="font-display text-4xl leading-[1.1] text-foreground sm:text-5xl">
              &ldquo;We launched our membership pass in an afternoon. I&apos;d
              put it off for a year because I didn&apos;t know Solidity —{" "}
              <em className="text-primary">
                now I can read every line of it.
              </em>
              &rdquo;
            </blockquote>
            <figcaption className="mt-8 flex items-center gap-4">
              <span className="grid size-10 place-items-center rounded-full bg-primary-soft font-mono text-xs text-primary">
                MC
              </span>
              <div>
                <div className="text-sm font-medium text-foreground">
                  Maya Chen
                </div>
                <div className="eyebrow">Founder · Lumen Studio</div>
              </div>
            </figcaption>
          </figure>
          <div className="mt-16 grid gap-6 md:grid-cols-4">
            {(
              [
                ["38,400", "contracts deployed"],
                ["$210M", "value secured"],
                ["4,900", "teams shipping"],
                ["2m 41s", "median to mainnet"],
              ] as const
            ).map(([v, l]) => (
              <div key={l} className="glass rounded-3xl border p-8">
                <div className="font-display text-5xl text-foreground tabular-nums">
                  {v}
                </div>
                <div className="eyebrow mt-2">{l}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="scroll-mt-14">
        <div className="mx-auto max-w-7xl px-6 py-32 md:px-11">
          <Eyebrow n="04">Pricing</Eyebrow>
          <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_1.15fr] lg:items-end">
            <h2 className="font-display text-5xl leading-[1] text-foreground sm:text-7xl">
              Start free.
              <br />
              <em className="text-muted-foreground">Scale when you ship.</em>
            </h2>
            <p className="max-w-md text-base leading-relaxed text-muted-foreground lg:justify-self-end lg:text-right">
              Testnets are free. Upgrade when you need mainnet, unlimited
              deploys, and full AI assistance.
            </p>
          </div>

          <div className="mt-14 grid gap-6 md:grid-cols-2 md:items-stretch lg:mx-auto lg:max-w-4xl">
            <div className="glass flex flex-col rounded-3xl border p-8 sm:p-10">
              <div className="flex items-baseline justify-between gap-4">
                <h3 className="text-xl font-semibold text-foreground">Free</h3>
                <span className="eyebrow">Testnets</span>
              </div>
              <div className="mt-6 flex items-baseline gap-1">
                <span className="font-display text-5xl text-foreground tabular-nums">
                  $0
                </span>
                <span className="text-sm text-muted-foreground">/ forever</span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Everything you need to learn, prototype, and ship to testnet.
              </p>
              <ul className="mt-8 flex flex-1 flex-col gap-3.5">
                {[
                  "5 deployments per month",
                  "5 AI contract generations via MCP",
                  "Testnets only",
                  "Basic simulation & dashboard",
                ].map((f) => (
                  <li
                    key={f}
                    className="flex items-start gap-3 text-sm text-foreground"
                  >
                    <Check
                      className="mt-0.5 size-4 shrink-0 text-success"
                      strokeWidth={2.5}
                    />
                    {f}
                  </li>
                ))}
              </ul>
              <Link
                href="/sign-up"
                className="mt-10 inline-flex h-12 items-center justify-center rounded-full border px-8 text-sm font-medium text-foreground transition-[background,transform] hover:bg-card active:scale-[0.98]"
              >
                Get Started
              </Link>
            </div>

            <div className="relative flex flex-col rounded-3xl border border-primary/40 bg-primary-soft p-8 shadow-elevated sm:p-10">
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-8 top-0 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent"
              />
              <div className="flex items-baseline justify-between gap-4">
                <h3 className="text-xl font-semibold text-foreground">Pro</h3>
                <span className="rounded-full bg-primary px-3 py-0.5 font-mono text-[11px] font-medium uppercase tracking-wide text-primary-foreground">
                  Recommended
                </span>
              </div>
              <div className="mt-6 flex items-baseline gap-1">
                <span className="font-display text-5xl text-foreground tabular-nums">
                  $19
                </span>
                <span className="text-sm text-muted-foreground">/ month</span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Unlimited power for teams shipping to mainnet with confidence.
              </p>
              <ul className="mt-8 flex flex-1 flex-col gap-3.5">
                {[
                  "Unlimited deployments",
                  "Unlimited AI generations & MCP",
                  "All chains — including mainnet",
                  "One-click verification",
                  "Activity feed",
                  "Priority support",
                ].map((f) => (
                  <li
                    key={f}
                    className="flex items-start gap-3 text-sm text-foreground"
                  >
                    <Check
                      className="mt-0.5 size-4 shrink-0 text-primary"
                      strokeWidth={2.5}
                    />
                    {f}
                  </li>
                ))}
              </ul>
              <Link
                href="/sign-up"
                className="mt-10 inline-flex h-12 items-center justify-center gap-2 rounded-full bg-gradient-primary px-8 text-sm font-medium text-primary-foreground shadow-(--shadow-button) transition-transform hover:-translate-y-0.5 active:scale-[0.98]"
              >
                Upgrade to Pro
                <ArrowUpRight className="size-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="px-6 md:px-11">
        <div className="mx-auto max-w-7xl">
          <div className="relative overflow-hidden rounded-[2rem] bg-primary px-8 py-32 text-primary-foreground shadow-elevated md:px-24">
            <div className="bg-dots pointer-events-none absolute inset-0 opacity-30 mix-blend-overlay" />
            <div className="relative grid gap-14 lg:grid-cols-[1fr_auto] lg:items-end">
              <h2 className="font-display text-5xl leading-[0.95] sm:text-7xl">
                Your first contract
                <br />
                <em>is one sentence away.</em>
              </h2>
              <Link
                href="/sign-up"
                className="group inline-flex h-12 items-center gap-3 self-start rounded-full bg-background px-8 text-sm font-medium text-foreground transition-transform active:scale-[0.98] lg:self-end"
              >
                Start on testnet — free{" "}
                <ArrowUpRight className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="overflow-hidden">
        <div aria-hidden className="mt-32 border-t px-6 md:px-11">
          <div className="select-none whitespace-nowrap font-display text-[27vw] leading-[0.85] text-primary">
            avacore
          </div>
        </div>
        <div className="mx-auto grid max-w-7xl gap-8 px-6 py-14 md:grid-cols-[1fr_auto_auto] md:items-center md:px-11">
          <Logo />
          <p className="eyebrow">
            © 2026 AvaCore Labs · Non-custodial by design
          </p>
          <div className="flex gap-7 text-sm text-muted-foreground">
            <Link href="/docs" className="hover:text-foreground">
              Docs
            </Link>
            <a href="#" className="hover:text-foreground">
              Status
            </a>
            <a href="#" className="hover:text-foreground">
              Privacy
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
