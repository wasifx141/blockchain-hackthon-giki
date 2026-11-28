import { Suspense } from "react";
import Link from "next/link";
import { MessageSquareText } from "lucide-react";

import { PageHeader } from "@/components/app/page-header";
import { DeployPanel } from "@/components/deploy-panel";
import { Button } from "@/components/ui/button";

/**
 * Gated compile + wallet deploy. Wide chrome so the 9-step pipeline fits
 * and the stage carousel fills the viewport without scroll-chasing.
 */
export default function DeployPage() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-5 md:gap-6 md:p-8 lg:p-10">
      <PageHeader
        eyebrow="ChainPilot · Deploy"
        title="Compile and deploy"
        description="One clear step at a time — when something is required, we highlight exactly what to do."
        actions={
          <Button variant="outline" asChild>
            <Link href="/chat">
              <MessageSquareText /> Back to chat
            </Link>
          </Button>
        }
      />
      <Suspense
        fallback={
          <p className="text-sm text-muted-foreground">Loading draft…</p>
        }
      >
        <DeployPanel />
      </Suspense>
    </div>
  );
}
