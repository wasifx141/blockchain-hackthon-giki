import Link from "next/link";
import { ChevronRight } from "lucide-react";

export function DocsBreadcrumb({
  section,
  title,
}: {
  section: string;
  title: string;
}) {
  return (
    <nav
      aria-label="Breadcrumb"
      className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted-foreground"
    >
      <Link
        href="/docs"
        className="transition-colors hover:text-foreground"
      >
        Docs
      </Link>
      <ChevronRight className="size-3.5 opacity-50" aria-hidden />
      <span className="text-muted-foreground/80">{section}</span>
      <ChevronRight className="size-3.5 opacity-50" aria-hidden />
      <span className="font-medium text-foreground">{title}</span>
    </nav>
  );
}
