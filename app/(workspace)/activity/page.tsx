import type { Metadata } from "next";

import { ActivityFeed } from "@/components/activity-feed";

export const metadata: Metadata = {
  title: "Activity — AvaCore",
  description: "On-chain events from your deployed contracts.",
};

/**
 * Activity — chronological feed of indexed contract events.
 */
export default function ActivityPage() {
  return <ActivityFeed />;
}
