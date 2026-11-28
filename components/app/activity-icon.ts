import {
  Rocket,
  ShieldCheck,
  Pause,
  Play,
  ArrowLeftRight,
  ArrowUpCircle,
  ArrowDownToLine,
  ArrowUpFromLine,
  MessageSquareText,
  Archive,
  KeyRound,
  CircleDot,
  type LucideIcon,
} from "lucide-react";

import type { ActivityEventKind } from "@/lib/activity/types";
import type { DashboardActivityKind } from "@/lib/client/dashboard-metrics";

/** On-chain feed kinds + dashboard-derived + legacy mock kinds. */
export type ActivityKind =
  | ActivityEventKind
  | DashboardActivityKind
  | "verify"
  | "upgrade"
  | "chat";

export const activityIcon: Record<ActivityKind, LucideIcon> = {
  deploy: Rocket,
  convert: ArrowLeftRight,
  verify: ShieldCheck,
  pause: Pause,
  unpause: Play,
  deposit: ArrowDownToLine,
  withdraw: ArrowUpFromLine,
  ownership: KeyRound,
  transfer: ArrowLeftRight,
  other: CircleDot,
  upgrade: ArrowUpCircle,
  chat: MessageSquareText,
  archive: Archive,
};
