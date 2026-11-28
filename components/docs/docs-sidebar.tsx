"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search } from "lucide-react";
import {
  docs,
  docSections,
  flattenDocText,
  type DocPage,
} from "@/lib/docs-content";
import { cn } from "@/lib/utils";

export function filterDocs(query: string): DocPage[] {
  const q = query.trim().toLowerCase();
  if (!q) return docs;
  return docs.filter((d) => flattenDocText(d).includes(q));
}

export function DocsSearchInput({
  value,
  onChange,
  id = "docs-search",
}: {
  value: string;
  onChange: (value: string) => void;
  id?: string;
}) {
  return (
    <label
      htmlFor={id}
      className="glass group flex h-10 items-center gap-3 rounded-xl border px-3.5 transition-colors focus-within:border-primary/40"
    >
      <Search className="size-3.5 shrink-0 text-muted-foreground transition-colors group-focus-within:text-foreground" />
      <input
        id={id}
        aria-label="Search docs"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search docs"
        className="w-full bg-transparent text-sm outline-hidden placeholder:text-muted-foreground/70"
      />
    </label>
  );
}

export function DocsNav({
  pages,
  query,
  onNavigate,
}: {
  pages: DocPage[];
  query: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <nav aria-label="Documentation" className="space-y-7">
      {docSections.map((section) => {
        const sectionPages = pages.filter((d) => d.section === section);
        if (!sectionPages.length) return null;
        return (
          <div key={section}>
            <p className="eyebrow px-3">{section}</p>
            <ul className="mt-2.5 space-y-0.5">
              {sectionPages.map((d) => {
                const href = `/docs/${d.slug}`;
                const active = pathname === href;
                return (
                  <li key={d.slug}>
                    <Link
                      href={href}
                      onClick={onNavigate}
                      className={cn(
                        "block rounded-lg border-l-2 px-3 py-2 text-[13.5px] leading-snug transition-colors",
                        active
                          ? "border-primary bg-primary-soft font-medium text-foreground"
                          : "border-transparent text-muted-foreground hover:bg-accent/60 hover:text-foreground",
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
      {!pages.length && (
        <p className="px-3 text-sm leading-relaxed text-muted-foreground">
          No pages match “{query}”.
        </p>
      )}
    </nav>
  );
}

export function DocsSidebar({
  query,
  onQueryChange,
}: {
  query: string;
  onQueryChange: (value: string) => void;
}) {
  const filtered = filterDocs(query);

  return (
    <aside className="hidden lg:sticky lg:top-16 lg:block lg:h-[calc(100svh-4rem)] lg:overflow-y-auto lg:py-10 lg:pr-2">
      <DocsSearchInput value={query} onChange={onQueryChange} />
      <div className="mt-8">
        <DocsNav pages={filtered} query={query} />
      </div>
    </aside>
  );
}
