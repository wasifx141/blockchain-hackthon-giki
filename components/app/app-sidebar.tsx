"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  MessageSquareText,
  Rocket,
  History,
  Settings,
  Plus,
  Sparkles,
  Workflow,
  BookOpen,
  ArrowLeftRight,
  ShieldCheck,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { Logo } from "./logo";

const items = [
  { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
  { title: "Chat", url: "/chat", icon: MessageSquareText },
  { title: "Simulation", url: "/simulate", icon: Workflow },
  { title: "Deployments", url: "/deployments", icon: Rocket },
  { title: "Convert", url: "/convert", icon: ArrowLeftRight },
  { title: "History", url: "/history", icon: History },
  { title: "Verify", url: "/verify", icon: ShieldCheck },
  { title: "Docs", url: "/docs", icon: BookOpen },
  { title: "Settings", url: "/settings", icon: Settings },
] as const;

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const path = usePathname();
  const isActive = (url: string) =>
    url === "/deployments" ? path === url : path.startsWith(url);

  return (
    <Sidebar collapsible="icon" variant="floating">
      <SidebarHeader className="h-14 justify-center border-b border-sidebar-border px-4">
        <Link href="/dashboard" aria-label="ChainPilot home">
          <Logo hideText={collapsed} />
        </Link>
      </SidebarHeader>
      <SidebarContent className="px-1.5 pt-4">
        <SidebarGroup>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                tooltip="New deployment"
                className="bg-primary text-primary-foreground shadow-button hover:bg-primary/90 hover:text-primary-foreground active:bg-primary/90 active:text-primary-foreground"
              >
                {/* Real deploy flow lives at /deploy (not Lovable fake /deployments/new) */}
                <Link href="/deploy">
                  <Plus /> <span>New deployment</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel className="text-xs">Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {items.map((item) => (
                <SidebarMenuItem key={item.url}>
                  <SidebarMenuButton
                    asChild
                    isActive={isActive(item.url)}
                    tooltip={item.title}
                    className="h-9 text-sidebar-foreground data-[active=true]:bg-sidebar-accent data-[active=true]:font-medium data-[active=true]:text-sidebar-accent-foreground [&[data-active=true]>svg]:text-primary"
                  >
                    <Link href={item.url}>
                      <item.icon /> <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="p-4">
        {!collapsed && (
          <div className="rounded-2xl border glass p-6 shadow-soft">
            <div className="flex items-center gap-3 text-sm font-medium text-foreground">
              <Sparkles className="size-4 text-primary" /> Pro trial
            </div>
            {/* TODO: Connect to real billing / usage API */}
            <p className="mt-1 text-xs text-muted-foreground">
              11 of 14 days left. 18 of 25 mainnet deploys used.
            </p>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full w-[72%] rounded-full bg-gradient-primary" />
            </div>
          </div>
        )}
      </SidebarFooter>
    </Sidebar>
  );
}
