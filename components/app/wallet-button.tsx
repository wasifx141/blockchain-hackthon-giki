"use client";

import { useState } from "react";
import { Wallet, Loader2, Copy, LogOut, ExternalLink, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type State = "disconnected" | "connecting" | "connected";
const ADDRESS = "0x7aF3c9E21d4B8a6F0e5C2b9D41e8A7c319bE";

export function WalletButton() {
  const [state, setState] = useState<State>("connected");

  if (state !== "connected") {
    return (
      <Button
        size="sm"
        className="h-7 rounded-full px-4 text-xs bg-gradient-primary shadow-button active:scale-[0.98]"
        disabled={state === "connecting"}
        onClick={() => {
          setState("connecting");
          setTimeout(() => { setState("connected"); toast.success("Wallet connected", { description: "MetaMask · Base" }); }, 1200);
        }}
      >
        {state === "connecting" ? <Loader2 className="animate-spin" /> : <Wallet />}
        {state === "connecting" ? "Connecting…" : "Connect wallet"}
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="inline-flex h-7 items-center gap-2 rounded-full pl-1.5 pr-3 text-xs transition-colors hover:bg-accent">
          <span className="relative size-5 rounded-full bg-gradient-primary"><span className="absolute -bottom-px -right-px size-2 rounded-full bg-success ring-2 ring-card" /></span>
          <span className="hidden font-mono text-xs text-foreground sm:inline">0x7aF3…19bE</span>
          <span className="hidden text-muted-foreground md:inline">1.284 ETH</span>
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="font-normal">
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="size-1.5 rounded-full bg-success" /> Connected · MetaMask
          </div>
          <div className="mt-1 font-mono text-sm text-foreground">0x7aF3…19bE</div>
          <div className="mt-0.5 text-xs text-muted-foreground">1.284 ETH on Base</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => { void navigator.clipboard?.writeText(ADDRESS); toast("Address copied"); }}>
          <Copy /> Copy address
        </DropdownMenuItem>
        <DropdownMenuItem><ExternalLink /> View on explorer</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setState("disconnected")}>
          <LogOut /> Disconnect
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
