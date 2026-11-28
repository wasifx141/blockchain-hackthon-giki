"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { AppSidebar } from "@/components/app/app-sidebar";
import { AppTopbar } from "@/components/app/app-topbar";
import { LinkedWalletSync } from "@/components/app/linked-wallet-sync";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";

/**
 * Shared workspace chrome (sidebar + topbar).
 * Auth is enforced by proxy.ts + the server layout that wraps this shell.
 */
export function WorkspaceShell({ children }: { children: ReactNode }) {
  const path = usePathname();

  return (
    <SidebarProvider>
      <LinkedWalletSync />
      <div className="bg-aura flex min-h-screen w-full bg-background">
        <AppSidebar />
        <SidebarInset className="min-w-0 bg-transparent">
          <AppTopbar />
          <div key={path} className="animate-fade-up flex-1">
            {children}
          </div>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}
