import Link from "next/link";
import { MessageSquareText } from "lucide-react";

import { PageHeader } from "@/components/app/page-header";
import { DeployPanel } from "@/components/deploy-panel";
import { Button } from "@/components/ui/button";

/**
 * Gated compile + wallet deploy. DeployPanel logic unchanged; chrome restyled.
 */
export default function DeployPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-8 p-6 md:p-11">
      <PageHeader
        eyebrow="ChainPilot · Deploy"
        title="Compile and deploy"
        description="Compile through POST /api/compile, pass every safety gate, then deploy from your wallet. Success only after receipt, getCode, and owner() checks."
        actions={
          <Button variant="outline" asChild>
            <Link href="/chat">
              <MessageSquareText /> Back to chat
            </Link>
          </Button>
        }
      />
      <div className="rounded-2xl border glass p-6 shadow-soft md:p-8">
        <DeployPanel />
      </div>
    </div>
  );
}
