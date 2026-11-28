import {
  Rocket,
  ShieldCheck,
  Pause,
  ArrowLeftRight,
  ArrowUpCircle,
  MessageSquareText,
  Archive,
  type LucideIcon,
} from "lucide-react";

import type { DashboardActivityKind } from "@/lib/client/dashboard-metrics";

/** Includes legacy mock kinds plus dashboard-derived kinds. */
export type ActivityKind =
  | DashboardActivityKind
  | "verify"
  | "transfer"
  | "upgrade"
  | "chat";

export const activityIcon: Record<ActivityKind, LucideIcon> = {
  deploy: Rocket,
  convert: ArrowLeftRight,
  verify: ShieldCheck,
  pause: Pause,
  transfer: ArrowLeftRight,
  upgrade: ArrowUpCircle,
  chat: MessageSquareText,
  archive: Archive,
};
