"use client";

import { FileJson, FileCode2, Atom, FileText, Download, Package } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

const files = [
  { icon: FileJson, name: "ABI", file: "abi.json", size: "12 KB" },
  { icon: FileCode2, name: "TypeScript SDK", file: "sdk.ts", size: "8 KB" },
  { icon: Atom, name: "React hooks", file: "hooks.tsx", size: "6 KB" },
  { icon: FileText, name: "Integration guide", file: "README.md", size: "4 KB" },
];

export function IntegrationPack({ contractName }: { contractName: string }) {
  return (
    <div className="rounded-2xl border glass p-7 shadow-soft">
      <div className="flex items-start justify-between gap-6">
        <div className="flex items-start gap-4">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary"><Package className="size-4" /></span>
          <div>
            <h3 className="text-sm font-semibold text-foreground">Integration pack</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">Everything to wire {contractName} into your app.</p>
          </div>
        </div>
        <Button size="sm" className="shadow-button" onClick={() => toast.success("Integration pack ready", { description: `${contractName}.zip · 30 KB` })}>
          <Download /> Download all
        </Button>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {files.map((f) => (
          <button key={f.file} type="button" onClick={() => toast(`Downloading ${f.file}`)}
            className="group flex items-center gap-4 rounded-2xl border bg-background px-4 py-3.5 text-left transition-all hover:-translate-y-px hover:border-primary/30 hover:shadow-soft">
            <f.icon className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-foreground">{f.name}</span>
              <span className="block font-mono text-[11px] text-muted-foreground">{f.file} · {f.size}</span>
            </span>
            <Download className="size-3.5 shrink-0 text-muted-foreground opacity-60 group-hover:text-primary group-hover:opacity-100" />
          </button>
        ))}
      </div>
    </div>
  );
}
