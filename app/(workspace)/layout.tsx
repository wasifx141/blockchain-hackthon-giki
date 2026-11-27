"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { AppSidebar } from "@/components/app/app-sidebar";
import { AppTopbar } from "@/components/app/app-topbar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";

/**
 * Shared workspace chrome (sidebar + topbar) for app pages.
 * Route group `(workspace)` does not change URLs.
 * Existing panels (chat/deploy/dashboard) are preserved; only chrome is new.
 */
export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  const path = usePathname();

  return (
    <SidebarProvider>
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
