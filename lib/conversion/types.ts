/**
 * Deterministic cross-chain conversion (no AI).
 */

import type { SimulationModel } from "@/lib/simulation/types";

export type ConversionErrorCode =
  | "MISSING_SOURCE"
  | "UNSUPPORTED_SOURCE_CHAIN"
  | "UNSUPPORTED_TARGET_CHAIN"
  | "SAME_CHAIN"
  | "INVALID_RECORD";

export type ConversionError = {
  code: ConversionErrorCode;
  message: string;
};

export type StartCrossChainDeployInput = {
  /** Source deployment (must include Solidity `source`). */
  record: {
    id: string;
    address: string;
    chainId: number;
    contractName: string;
    source?: string;
    summary?: string;
    simulation?: SimulationModel;
  };
  targetChainId: number;
};
