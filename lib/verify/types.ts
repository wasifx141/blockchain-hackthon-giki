/**
 * Explorer source-verification types (server-safe).
 */

import type { Abi, CompilerSettings } from "@/lib/pipeline/types";

export type VerifyErrorCode =
  | "MISSING_API_KEY"
  | "UNSUPPORTED_CHAIN"
  | "MISSING_SOURCE"
  | "MISSING_COMPILER"
  | "INVALID_CONSTRUCTOR_ARGS"
  | "ALREADY_VERIFIED"
  | "SUBMIT_FAILED"
  | "POLL_FAILED"
  | "VERIFICATION_FAILED"
  | "INTERNAL_ERROR";

export type VerifyContractInput = {
  chainId: number;
  address: string;
  contractName: string;
  source: string;
  abi: Abi;
  compiler?: CompilerSettings;
  /** Raw constructor arg strings from deploy UI (same as stored on Deployment). */
  constructorArgs?: string[];
};

export type VerifyContractSuccess = {
  ok: true;
  verified: true;
  /** True when the explorer already had the source (idempotent). */
  alreadyVerified: boolean;
  guid?: string;
  explorerUrl: string;
  message: string;
};

export type VerifyContractFailure = {
  ok: false;
  code: VerifyErrorCode;
  message: string;
  guid?: string;
};

export type VerifyContractResult =
  | VerifyContractSuccess
  | VerifyContractFailure;

export type ExplorerApiConfig = {
  chainId: number;
  /** Human explorer name (SnowTrace Fuji, …). */
  explorerName: string;
  /** Browser base URL (no trailing slash). */
  browserUrl: string;
  /** Etherscan-compatible API endpoint (…/api). */
  apiUrl: string;
  /** Env var holding the API key. */
  apiKeyEnv: "SNOWTRACE_API_KEY" | "ETHERSCAN_API_KEY" | "BASESCAN_API_KEY";
};
