import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { CodeBlock } from "@/components/app/code-block";
import { DocsBreadcrumb } from "@/components/docs/docs-breadcrumb";
import { DocsCallout } from "@/components/docs/docs-callout";
import { RichText } from "@/components/docs/rich-text";
import { DocsToc } from "@/components/docs/docs-toc";
import { docs, type DocBlock, type DocPage } from "@/lib/docs-content";
import { cn } from "@/lib/utils";

function DocBlockView({ b }: { b: DocBlock }) {
  switch (b.t) {
    case "p":
      return (
        <p className="text-[15px] leading-7 text-muted-foreground">
          <RichText text={b.text} />
        </p>
      );
    case "h2":
      return (
        <h2
          id={b.id}
          className="scroll-mt-28 pt-2 font-display text-[1.35rem] font-medium tracking-tight text-foreground sm:text-[1.5rem]"
        >
          {b.text}
        </h2>
      );
    case "list":
      return (
        <ul className="space-y-2.5 pl-0.5">
          {b.items.map((item) => (
            <li
              key={item}
              className="flex gap-3 text-[15px] leading-7 text-muted-foreground"
            >
              <span
                className="mt-[0.7rem] size-1.5 shrink-0 rounded-full bg-primary/55"
                aria-hidden
              />
              <span>
                <RichText text={item} />
              </span>
            </li>
          ))}
        </ul>
      );
    case "steps":
      return (
        <ol className="space-y-3">
          {b.items.map((item, index) => (
            <li
              key={item}
              className="flex gap-3.5 text-[15px] leading-7 text-muted-foreground"
            >
              <span
                className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-primary-soft font-mono text-[11px] font-medium text-primary"
                aria-hidden
              >
                {index + 1}
              </span>
              <span className="min-w-0 pt-0.5">
                <RichText text={item} />
              </span>
            </li>
          ))}
        </ol>
      );
    case "code":
      return (
        <CodeBlock
          code={b.code}
          lang={b.lang}
          filename={b.file ?? b.lang}
        />
      );
    case "note":
      return <DocsCallout tone={b.tone} text={b.text} />;
    case "table":
      return (
        <div className="glass overflow-x-auto rounded-2xl border border-border/80">
          <table className="w-full min-w-[28rem] text-left text-sm">
            <thead>
              <tr className="bg-accent/40">
                {b.head.map((h) => (
                  <th
                    key={h}
                    className="border-b border-border/70 px-5 py-3 text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((row) => (
                <tr
                  key={row.join("|")}
                  className="border-b border-border/50 last:border-0"
                >
                  {row.map((cell, i) => (
                    <td
                      key={i}
                      className={cn(
                        "px-5 py-3.5 align-top leading-relaxed",
                        i === 0
                          ? "font-medium text-foreground"
                          : "text-muted-foreground",
                      )}
                    >
                      <RichText text={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

export function DocsProse({ page }: { page: DocPage }) {
  const idx = docs.findIndex((d) => d.slug === page.slug);
  const prev = docs[idx - 1];
  const next = docs[idx + 1];
  const toc = page.blocks.filter(
    (b): b is Extract<DocBlock, { t: "h2" }> => b.t === "h2",
  );

  return (
    <div className="grid gap-12 xl:grid-cols-[minmax(0,1fr)_11.5rem]">
      <article
        key={page.slug}
        className="animate-fade-up mx-auto w-full max-w-[42rem] xl:mx-0"
      >
        <DocsBreadcrumb section={page.section} title={page.title} />
        <h1 className="mt-5 font-display text-[2.15rem] leading-[1.15] tracking-tight text-foreground sm:text-[2.75rem]">
          {page.title}
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
          {page.lead}
        </p>

        <div className="mt-12 space-y-7">
          {page.blocks.map((b, i) => (
            <DocBlockView key={i} b={b} />
          ))}
        </div>

        <div className="mt-16 grid gap-3 border-t border-border/70 pt-8 sm:grid-cols-2">
          {prev ? (
            <Link
              href={`/docs/${prev.slug}`}
              className="glass group flex min-h-[4.75rem] flex-col justify-center rounded-2xl border border-border/80 p-5 transition-colors hover:border-primary/40"
            >
              <span className="flex items-center gap-2 text-[11px] tracking-wide text-muted-foreground uppercase">
                <ArrowLeft className="size-3 transition-transform group-hover:-translate-x-0.5" />
                Previous
              </span>
              <span className="mt-1.5 text-sm font-medium text-foreground">
                {prev.title}
              </span>
            </Link>
          ) : (
            <span className="hidden sm:block" />
          )}
          {next && (
            <Link
              href={`/docs/${next.slug}`}
              className="glass group flex min-h-[4.75rem] flex-col justify-center rounded-2xl border border-border/80 p-5 text-right transition-colors hover:border-primary/40 sm:items-end"
            >
              <span className="flex items-center justify-end gap-2 text-[11px] tracking-wide text-muted-foreground uppercase">
                Next
                <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
              </span>
              <span className="mt-1.5 text-sm font-medium text-foreground">
                {next.title}
              </span>
            </Link>
          )}
        </div>

        <p className="mt-8 text-xs text-muted-foreground/80">
          Last updated {page.updated}
        </p>
      </article>

      <DocsToc items={toc} />
    </div>
  );
}
