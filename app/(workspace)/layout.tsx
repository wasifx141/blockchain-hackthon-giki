import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { WorkspaceShell } from "@/components/app/workspace-shell";
import { getSession } from "@/lib/auth/session";

/**
 * Workspace pages require a valid server session (defense in depth with proxy.ts).
 */
export default async function WorkspaceLayout({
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
