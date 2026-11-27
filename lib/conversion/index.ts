/**
 * Deterministic EVM-to-EVM conversion (no AI).
 *
 * Client-safe exports only. Server routes that compile for retarget must
 * import `@/lib/conversion/retarget` (or analyze) directly — never re-export
 * those from this barrel or solc lands in the browser bundle.
 */

export { startCrossChainDeploy } from "@/lib/conversion/start-cross-chain-deploy";
export type { StartCrossChainDeployResult } from "@/lib/conversion/start-cross-chain-deploy";
export type {
  ConversionError,
  ConversionErrorCode,
  StartCrossChainDeployInput,
} from "@/lib/conversion/types";
