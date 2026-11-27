/**
 * Minimal ABI for Phase 1 owner verification.
 * Keep this hand-maintained and small — do not dump the full Foundry artifact here.
 */
export const simpleVaultAbi = [
  {
    type: "function",
    name: "owner",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
  },
] as const;
