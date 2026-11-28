"use client";

import { useState } from "react";
import { Check, Copy, ChevronDown, FileCode2 } from "lucide-react";
import { cn } from "@/lib/utils";

const KW = "\\b(pragma|solidity|import|from|contract|is|function|external|public|private|payable|returns|require|constructor|constant|memory|emit|event|mapping|return)\\b";
const TYPES = "\\b(uint256|address|bool|string|bytes32|ether)\\b";

function inferLang(filename: string) {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".sol")) return "solidity";
  if (lower.endsWith(".tsx")) return "tsx";
  if (lower.endsWith(".ts")) return "ts";
  if (lower.endsWith(".js") || lower.endsWith(".jsx")) return "js";
  if (lower.endsWith(".json")) return "json";
  if (lower === "bash" || lower === "sh" || lower === "shell") return "bash";
  if (lower === "text" || lower === "txt") return "text";
  return filename || "text";
}

function highlight(line: string) {
  const ci = line.indexOf("//");
  const code = ci >= 0 ? line.slice(0, ci) : line;
  const comment = ci >= 0 ? line.slice(ci) : "";
  const parts: React.ReactNode[] = [];
  const re = new RegExp(`${KW}|${TYPES}|("[^"]*")|(\\b\\d[\\d_.]*\\b)|(\\b[A-Z][A-Za-z0-9]+\\b)`, "g");
  let last = 0, i = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code))) {
    if (m.index > last) parts.push(code.slice(last, m.index));
    const cls = m[1] ? "text-primary" : m[2] ? "text-chart-2" : m[3] ? "text-success" : m[4] ? "text-warning" : "text-ink-foreground";
    parts.push(<span key={i++} className={cls}>{m[0]}</span>);
    last = m.index + m[0].length;
  }
  parts.push(code.slice(last));
  if (comment) parts.push(<span key="c" className="text-ink-muted/60 italic">{comment}</span>);
  return parts;
}

export function CodeBlock({
  code,
  filename = "Contract.sol",
  lang,
  className,
  collapsedLines = 12,
}: {
  code: string;
  filename?: string;
  lang?: string;
  className?: string;
  collapsedLines?: number;
}) {
  const [copied, setCopied] = useState(false);
  const lines = code.split("\n");
  const [open, setOpen] = useState(lines.length <= collapsedLines);
  const shown = open ? lines : lines.slice(0, collapsedLines);
  const language = (lang ?? inferLang(filename)).toLowerCase();
  const applyHighlight = language === "solidity" || language === "sol";

  return (
    <div className={cn("overflow-hidden rounded-2xl border border-ink-border bg-ink", className)}>
      <div className="flex items-center gap-3 border-b border-ink-border bg-ink-border/20 px-4 py-3">
        <FileCode2 className="size-3.5 text-primary" />
        <span className="font-mono text-xs text-ink-foreground">{filename}</span>
        <span className="rounded-full border border-ink-border px-2 py-px font-mono text-[10px] text-ink-muted">
          {language}
        </span>
        <span className="ml-auto font-mono text-[10px] text-ink-muted">{lines.length} lines</span>
        <button
          type="button"
          onClick={() => { void navigator.clipboard?.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
          className="inline-flex h-6 items-center gap-1.5 rounded-full px-3 text-[11px] text-ink-muted transition-colors hover:bg-ink-border/60 hover:text-ink-foreground"
        >
          {copied ? <Check className="size-3 text-success" /> : <Copy className="size-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <div className="relative">
        <pre className="overflow-x-auto py-4 font-mono text-[12.5px] leading-[1.7] text-ink-foreground">
          {shown.map((l, idx) => (
            <div key={idx} className="flex px-4 hover:bg-ink-border/20">
              <span className="mr-4 w-5 shrink-0 select-none text-right text-ink-muted/35">{idx + 1}</span>
              <code className="whitespace-pre">
                {applyHighlight ? highlight(l) : l}
              </code>
            </div>
          ))}
        </pre>
        {!open && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-ink to-transparent" />}
      </div>
      {lines.length > collapsedLines && (
        <button type="button" onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center justify-center gap-1.5 border-t border-ink-border py-3 text-xs text-ink-muted transition-colors hover:text-ink-foreground">
          {open ? "Collapse" : `Show all ${lines.length} lines`} <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
        </button>
      )}
    </div>
  );
}
