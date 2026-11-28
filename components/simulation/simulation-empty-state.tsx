"use client";

import Link from "next/link";
import { MessageSquare, Rocket, Workflow } from "lucide-react";

type SimulationEmptyStateProps = {
  variant: "empty" | "missing" | "not_found" | "error";
  message?: string;
  contractName?: string;
};

const COPY: Record<
  SimulationEmptyStateProps["variant"],
  { title: string; body: string }
> = {
  empty: {
    title: "No contract to simulate yet",
    body: "Generate a contract in Chat, or open a deployment that includes a simulation model. This page only shows real walkthroughs — never sample data.",
  },
  missing: {
    title: "Simulation not available",
    body: "This contract was saved without an AI walkthrough model. Generate a new contract in Chat to get a simulation that matches its logic.",
  },
  not_found: {
    title: "Deployment not found",
    body: "That deployment id isn’t in ChainPilot. Check the link, or open Simulation from a deployment on your dashboard.",
  },
  error: {
    title: "Couldn’t load simulation",
    body: "Something went wrong loading this walkthrough. Try again, or open a draft from Chat.",
  },
};

export function SimulationEmptyState({
  variant,
  message,
  contractName,
}: SimulationEmptyStateProps) {
  const copy = COPY[variant];
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-start gap-6 px-6 py-16 md:px-11">
      <span className="grid size-12 place-items-center rounded-2xl border border-border/70 bg-card/60 text-primary">
        <Workflow className="size-5" />
      </span>
      <div>
        <p className="eyebrow">Contract simulation</p>
        <h1 className="mt-3 font-display text-3xl leading-none text-foreground sm:text-4xl">
          {copy.title}
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
          {message ??
            (contractName
              ? `${contractName} was saved without an AI walkthrough model. Generate a new contract in Chat to get a simulation that matches its logic.`
              : copy.body)}
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Link
          href="/chat"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-button hover:bg-primary/90"
        >
          <MessageSquare className="size-3.5" />
          Generate a contract
        </Link>
        <Link
          href="/deployments"
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-muted"
        >
          <Rocket className="size-3.5" />
          View deployments
        </Link>
      </div>
    </div>
  );
}
