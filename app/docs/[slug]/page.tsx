import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, ArrowRight, Info } from "lucide-react";
import { CodeBlock } from "@/components/app/code-block";
import { docs, type DocBlock, type DocPage } from "@/lib/docs-content";
import { cn } from "@/lib/utils";

function Block({ b }: { b: DocBlock }) {
  switch (b.t) {
    case "p":
      return (
        <p className="text-[15px] leading-7 text-muted-foreground">{b.text}</p>
      );
    case "h2":
      return (
        <h2
          id={b.id}
          className="scroll-mt-24 pt-6 text-xl font-semibold text-foreground"
        >
          {b.text}
        </h2>
      );
    case "list":
      return (
        <ul className="space-y-3">
          {b.items.map((i) => (
            <li
              key={i}
              className="flex gap-3 text-[15px] leading-7 text-muted-foreground"
            >
              <span className="mt-3 size-1 shrink-0 rounded-full bg-foreground/40" />
              {i}
            </li>
          ))}
        </ul>
      );
    case "code":
      return <CodeBlock code={b.code} filename={b.file ?? b.lang} />;
    case "note": {
      const Icon = b.tone === "warn" ? AlertTriangle : Info;
      return (
        <div
          className={cn(
            "glass flex gap-4 rounded-2xl border p-5 text-sm leading-6",
            b.tone === "warn" ? "text-foreground" : "text-muted-foreground",
          )}
        >
          <Icon
            className={cn(
              "mt-0.5 size-4 shrink-0",
              b.tone === "warn" ? "text-warning" : "text-foreground",
            )}
          />
          {b.text}
        </div>
      );
    }
    case "table":
      return (
        <div className="glass overflow-x-auto rounded-2xl border">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                {b.head.map((h) => (
                  <th
                    key={h}
                    className="border-b px-5 py-3.5 text-xs font-medium text-muted-foreground"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((r) => (
                <tr key={r.join()} className="border-b last:border-0">
                  {r.map((c, i) => (
                    <td
                      key={i}
                      className={cn(
                        "px-5 py-3.5",
                        i === 0
                          ? "font-medium text-foreground"
                          : "text-muted-foreground",
                      )}
                    >
                      {c}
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

function DocPageView({ page }: { page: DocPage }) {
  const idx = docs.findIndex((d) => d.slug === page.slug);
  const prev = docs[idx - 1];
  const next = docs[idx + 1];
  const toc = page.blocks.filter(
    (b): b is Extract<DocBlock, { t: "h2" }> => b.t === "h2",
  );

  return (
    <div className="grid gap-12 xl:grid-cols-[minmax(0,1fr)_200px]">
      <article key={page.slug} className="animate-fade-up max-w-3xl">
        <p className="eyebrow">{page.section}</p>
        <h1 className="mt-4 font-display text-4xl leading-tight text-foreground sm:text-5xl">
          {page.title}
        </h1>
        <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
          {page.lead}
        </p>
        <div className="mt-11 space-y-6">
          {page.blocks.map((b, i) => (
            <Block key={i} b={b} />
          ))}
        </div>

        <div className="mt-16 grid gap-4 border-t pt-8 sm:grid-cols-2">
          {prev ? (
            <Link
              href={`/docs/${prev.slug}`}
              className="glass group rounded-2xl border p-5 transition-colors hover:border-primary/30"
            >
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                <ArrowLeft className="size-3" /> Previous
              </span>
              <span className="mt-1 block text-sm font-medium text-foreground">
                {prev.title}
              </span>
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link
              href={`/docs/${next.slug}`}
              className="glass group rounded-2xl border p-5 text-right transition-colors hover:border-primary/30"
            >
              <span className="flex items-center justify-end gap-2 text-xs text-muted-foreground">
                Next <ArrowRight className="size-3" />
              </span>
              <span className="mt-1 block text-sm font-medium text-foreground">
                {next.title}
              </span>
            </Link>
          )}
        </div>
        <p className="mt-8 text-xs text-muted-foreground">
          Last updated {page.updated}
        </p>
      </article>

      {toc.length > 0 && (
        <nav aria-label="On this page" className="hidden xl:block">
          <div className="sticky top-28">
            <p className="eyebrow">On this page</p>
            <ul className="mt-4 space-y-3 border-l">
              {toc.map((h) => (
                <li key={h.id}>
                  <a
                    href={`#${h.id}`}
                    className="-ml-px block border-l border-transparent pl-4 text-sm text-muted-foreground hover:border-foreground hover:text-foreground"
                  >
                    {h.text}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      )}
    </div>
  );
}

export function generateStaticParams() {
  return docs.map((d) => ({ slug: d.slug }));
}

export default async function DocSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = docs.find((d) => d.slug === slug);
  if (!page) notFound();
  return <DocPageView page={page} />;
}
