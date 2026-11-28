import { notFound } from "next/navigation";
import { DocsProse } from "@/components/docs/docs-prose";
import { docs } from "@/lib/docs-content";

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
  return <DocsProse page={page} />;
}
