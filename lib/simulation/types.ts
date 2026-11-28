/**
 * AI-generated contract walkthrough model (animated /simulate UI).
 * Client-safe — no Prisma imports.
 */

export const SIMULATION_FLOWS = [
  "none",
  "deposit",
  "pause",
  "blocked",
  "withdraw",
] as const;

export type SimulationFlow = (typeof SIMULATION_FLOWS)[number];

export type SimulationActor = {
  label: string;
  /** Short address or role hint shown under the label. */
  sub?: string;
};

export type SimulationLayer = {
  /** Function / modifier shown in mono, e.g. deposit() or whenNotPaused. */
  fn: string;
  name: string;
  noteOpen: string;
  notePaused: string;
};

export type SimulationStep = {
  title: string;
  body: string;
  flow: SimulationFlow;
  paused: boolean;
  userBalance: number;
  contractBalance: number;
  /** Footer mono tx label, e.g. tip() · 1.00 AVAX */
  tx: string;
  /** Optional floating label on the stage, e.g. +1 AVAX */
  flowLabel?: string;
};

/**
 * Versioned simulation payload stored on drafts, chat lastContract, and deployments.
 */
export type SimulationModel = {
  version: 1;
  contractName: string;
  summary: string;
  networkName?: string;
  tokenSymbol: string;
  standard?: string;
  leftActor: SimulationActor;
  rightActor: SimulationActor;
  /** Exactly three logic layers (ingress / pause gate / egress). */
  layers: [SimulationLayer, SimulationLayer, SimulationLayer];
  initialBalances: {
    user: number;
    contract: number;
  };
  steps: SimulationStep[];
};

export function isSimulationFlow(value: unknown): value is SimulationFlow {
  return (
    typeof value === "string" &&
    (SIMULATION_FLOWS as readonly string[]).includes(value)
  );
}
