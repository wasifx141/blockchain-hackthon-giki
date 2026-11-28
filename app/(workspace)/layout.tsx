import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import { WorkspaceShell } from "@/components/app/workspace-shell";
import { getSession } from "@/lib/auth/session";

/**
 * Workspace pages require a valid server session (defense in depth with proxy.ts).
 * Session reads cookies(), so auth runs inside Suspense for Cache Components.
 */
export default function WorkspaceLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="bg-aura flex min-h-screen w-full bg-background" />
      }
    >
      <AuthenticatedWorkspace>{children}</AuthenticatedWorkspace>
    </Suspense>
  );
}

async function AuthenticatedWorkspace({
  children,
}: {
  children: ReactNode;
}) {
  const session = await getSession();
  if (!session) {
    redirect("/sign-in");
  }

  return <WorkspaceShell>{children}</WorkspaceShell>;
}
