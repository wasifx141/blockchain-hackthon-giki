import { Rocket, ShieldCheck, Pause, ArrowLeftRight, ArrowUpCircle, MessageSquareText, Archive, type LucideIcon } from "lucide-react";
import type { ActivityKind } from "@/lib/mock-data";

export const activityIcon: Record<ActivityKind, LucideIcon> = {
  deploy: Rocket, verify: ShieldCheck, pause: Pause, transfer: ArrowLeftRight, upgrade: ArrowUpCircle, chat: MessageSquareText, archive: Archive,
};
