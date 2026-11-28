"use client";

import { useState } from "react";
import { Check, Copy, ChevronDown, FileCode2 } from "lucide-react";
import { cn } from "@/lib/utils";

const KW =
  "\\b(pragma|solidity|import|from|contract|is|function|external|public|private|payable|returns|require|constructor|constant|memory|emit|event|mapping|return)\\b";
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
  const re = new RegExp(
    `${KW}|${TYPES}|("[^"]*")|(\\b\\d[\\d_.]*\\b)|(\\b[A-Z][A-Za-z0-9]+\\b)`,
    "g",
  );
  let last = 0,
    i = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code))) {
    if (m.index > last) parts.push(code.slice(last, m.index));
    const cls = m[1]
      ? "text-primary-glow"
      : m[2]
        ? "text-[#7dd3c0]"
        : m[3]
          ? "text-success"
          : m[4]
            ? "text-warning"
            : "text-[#e8d5b5]";
    parts.push(
      <span key={i++} className={cls}>
        {m[0]}
      </span>,
    );
    last = m.index + m[0].length;
  }
  parts.push(code.slice(last));
  if (comment)
    parts.push(
      <span key="c" className="text-ink-muted/55 italic">
        {comment}
      </span>,
    );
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
  const gutterWidth = Math.max(2, String(lines.length).length);

  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border border-ink-border bg-ink shadow-elevated",
        className,
      )}
    >
      <div className="flex items-center gap-3 border-b border-ink-border bg-[oklch(0.12_0.004_80)] px-4 py-2.5">
        <div className="flex items-center gap-1.5" aria-hidden>
          <span className="size-2.5 rounded-full bg-[#ff5f57]/span>
          <span className="size-2.5 rounded-full bg-[#febc2e]" />
          <span className="size-2.5 rounded-full bg-[#28c840]" />
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <FileCode2 className="size-3.5 shrink-0 text-primary" />
          <span className="truncate font-mono text-[12px] text-ink-foreground">
            {filename}
          </span>
          <span className="hidden rounded-md bg-ink-border/50 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-ink-muted sm:inline">
            {language}
          </span>
        </div>
        <span className="hidden font-mono text-[10px] text-ink-muted/70 sm:inline">
          {lines.length} lines
        </span>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className={cn(
            "inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] transition-colors",
            copied
              ? "border-success/30 bg-success-soft text-success"
              : "border-ink-border bg-ink-border/30 text-ink-muted hover:border-ink-muted/40 hover:bg-ink-border/50 hover:text-ink-foreground",
          )}
        >
          {copied ? (
            <Check className="size-3" />
          ) : (
            <Copy className="size-3" />
          )}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>

      <div className="relative">
        <pre className="overflow-x-auto py-3 font-mono text-[12.5px] leading-[1.75] text-ink-foreground">
          {shown.map((l, idx) => (
            <div
              key={idx}
              className="group flex min-w-full hover:bg-white/[0.03]"
            >
              <span
                className="sticky left-0 shrink-0 select-none border-r border-ink-border/60 bg-ink py-0 pr-3 pl-4 text-right text-ink-muted/40 group-hover:text-ink-muted/70"
                style={{ minWidth: `${gutterWidth + 2.5}ch` }}
              >
                {idx + 1}
              </span>
              <code className="whitespace-pre px-4 py-0">
                {applyHighlight ? highlight(l) : l || " "}
              </code>
            </div>
          ))}
        </pre>
        {!open && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-linear-to-t from-ink via-ink/80 to-transparent" />
        )}
      </div>

      {lines.length > collapsedLines && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center justify-center gap-1.5 border-t border-ink-border bg-[oklch(0.12_0.004_80)] py-2.5 text-xs text-ink-muted transition-colors hover:bg-ink-border/25 hover:text-ink-foreground"
        >
          {open ? "Collapse" : `Show all ${lines.length} lines`}
          <ChevronDown
            className={cn(
              "size-3.5 transition-transform duration-200",
              open && "rotate-180",
            )}
          />
        </button>
      )}
    </div>
  );
}
