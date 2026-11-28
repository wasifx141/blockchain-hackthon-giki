"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import {
  DocsNav,
  DocsSearchInput,
  filterDocs,
} from "@/components/docs/docs-sidebar";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

export function DocsMobileNav({
  query,
  onQueryChange,
}: {
  query: string;
  onQueryChange: (value: string) => void;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const filtered = filterDocs(query);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          className="inline-flex size-9 items-center justify-center rounded-lg border border-border/80 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground lg:hidden"
          aria-label="Open documentation menu"
        >
          <Menu className="size-4" />
        </button>
      </SheetTrigger>
      <SheetContent
        side="left"
        className="flex w-[min(100%,20rem)] flex-col gap-0 border-border/80 bg-background p-0"
      >
        <SheetHeader className="border-b border-border/70 px-5 py-4 text-left">
          <SheetTitle className="text-sm font-medium">Documentation</SheetTitle>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto px-5 py-5">
          <DocsSearchInput
            id="docs-search-mobile"
            value={query}
            onChange={onQueryChange}
          />
          <div className="mt-7">
            <DocsNav
              pages={filtered}
              query={query}
              onNavigate={() => setOpen(false)}
            />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
