/**
 * Client-safe activity feed types (no Prisma / server-only imports).
 */

export const ACTIVITY_EVENT_KINDS = [
  "deposit",
  "withdraw",
  "pause",
  "unpause",
  "ownership",
  "transfer",
  "other",
] as const;

export type ActivityEventKind = (typeof ACTIVITY_EVENT_KINDS)[number];

/** App-facing activity row returned by GET /api/activity. */
export type ActivityFeedItem = {
  id: string;
  deploymentId: string;
  contractName: string;
  chainId: number;
  eventName: string;
  kind: ActivityEventKind;
  title: string;
  detail: string;
  args: Record<string, unknown>;
  txHash: string;
  blockNumber: string;
  logIndex: number;
  timestamp: number;
  userAddress: string | null;
  explorerTxUrl: string | null;
};

export type IndexDeploymentResult = {
  deploymentId: string;
  indexed: number;
  fromBlock: string | null;
  toBlock: string | null;
  lastIndexedBlock: string | null;
  errors: string[];
};
