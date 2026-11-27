"use client";

import { useState } from "react";
import { Download, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/app/page-header";
import { ChainIcon } from "@/components/app/chain-icon";
import { activityIcon } from "@/components/app/activity-icon";
import {
  activity,
  formatDate,
  formatDateTime,
  type ActivityKind,
} from "@/lib/mock-data";
import { cn } from "@/lib/utils";

const kinds: { id: "all" | ActivityKind; label: string }[] = [
  { id: "all", label: "All events" },
  { id: "deploy", label: "Deploys" },
  { id: "verify", label: "Verifications" },
  { id: "transfer", label: "Transfers" },
  { id: "pause", label: "Pauses" },
  { id: "upgrade", label: "Upgrades" },
];

/**
 * History timeline — dummy activity from mock-data.
 * TODO: Replace with real wallet / deployment event feed from backend.
 */
export default function HistoryPage() {
  const [kind, setKind] = useState<"all" | ActivityKind>("all");
  const items = activity.filter((a) => kind === "all" || a.kind === kind);
  const groups = items.reduce<Record<string, typeof items>>((acc, a) => {
    const d = formatDate(a.at);
    (acc[d] ??= []).push(a);
    return acc;
  }, {});

  return (
    <div className="mx-auto max-w-4xl space-y-8 p-6 md:p-11">
      <PageHeader
        eyebrow="Ledger"
        title="History"
        description="Every on-chain action and AI session, in order."
        actions={
          <Button
            variant="outline"
            onClick={() => {
              // TODO: Wire CSV export to real activity API.
            }}
          >
            <Download /> Export CSV
          </Button>
        }
      />
      <div className="flex flex-wrap gap-3">
        {kinds.map((k) => (
          <button
            key={k.id}
            type="button"
            onClick={() => setKind(k.id)}
            className={cn(
              "rounded-full border px-4 py-1.5 text-sm transition-colors",
              kind === k.id
                ? "border-primary bg-primary-soft font-medium text-primary"
                : "glass text-muted-foreground hover:text-foreground",
            )}
          >
            {k.label}
          </button>
        ))}
      </div>
      <div className="space-y-11">
        {Object.entries(groups).map(([date, list]) => (
          <section key={date}>
            <h2 className="mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {date}
            </h2>
            <ol className="relative space-y-4 border-l pl-8">
              {list.map((a) => {
                const Icon = activityIcon[a.kind];
                return (
                  <li
                    key={a.id}
                    className="animate-fade-up relative rounded-2xl border glass p-6 shadow-soft"
                  >
                    <span className="absolute -left-[37px] top-4 grid size-6 place-items-center rounded-full border bg-background text-primary">
                      <Icon className="size-3" />
                    </span>
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">
                          {a.title}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {a.detail}
                        </p>
                        {a.hash && (
                          <a
                            href="#"
                            className="mt-2 inline-flex items-center gap-1.5 font-mono text-xs text-primary hover:underline"
                            onClick={(e) => e.preventDefault()}
                          >
                            {a.hash} <ExternalLink className="size-3" />
                          </a>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        {a.chain && <ChainIcon chain={a.chain} size="sm" />}
                        <span className="text-xs text-muted-foreground">
                          {formatDateTime(a.at).split(", ")[1]}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}
