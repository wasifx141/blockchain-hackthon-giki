/**
 * Shared types for the ChainPilot compile / deployment-prep pipeline.
 * Keep these stable — the AI layer and deploy UI will consume them.
 */

import type { SupportedChain } from "@/lib/chains";

/** JSON ABI item as returned by solc (kept loose but structured). */
export type AbiItem = Record<string, unknown>;

export type Abi = readonly AbiItem[];

export type CompilerSettings = {
  version: string;
  evmVersion: string;
  optimizer: {
    enabled: boolean;
    runs: number;
  };
};

export type ConstructorInput = {
  name: string;
  type: string;
};

/**
 * Hints for the future wallet deploy UI — surface failure modes early.
 */
export type DeployHints = {
  requiresConstructorArgs: boolean;
  constructorInputs: ConstructorInput[];
  isMainnet: boolean;
  mainnetWarning: string | null;
  estimatedBytecodeSize: number;
};

export type CompileRequest = {
  /** Full Solidity source (single user file; OZ via imports). */
  source: string;
  /** Exact contract name to extract from the compilation output. */
  contractName: string;
  /** Must be in lib/chains.ts supported registry. */
  chainId: number;
};

export type CompileSuccessResponse = {
  success: true;
  abi: Abi;
  /** Creation (init) bytecode, 0x-prefixed. */
  bytecode: string;
  /** Runtime bytecode when available, 0x-prefixed. */
  deployedBytecode?: string;
  contractName: string;
  chainId: number;
  compiler: CompilerSettings;
  warnings: string[];
  deployHints: DeployHints;
};

export type SupportedChainSummary = {
  id: number;
  name: string;
  isTestnet: boolean;
  warning: string | null;
};

export type PipelineErrorCode =
  | "INVALID_BODY"
  | "UNSUPPORTED_CHAIN"
  | "VALIDATION_FAILED"
  | "COMPILATION_FAILED"
  | "CONTRACT_NOT_FOUND"
  | "POST_CHECK_FAILED"
  | "INTERNAL_ERROR";

export type CompileErrorResponse = {
  success: false;
  code: PipelineErrorCode;
  message: string;
  details?: string[];
  supportedChains?: SupportedChainSummary[];
};

export type CompileResponse = CompileSuccessResponse | CompileErrorResponse;

export type ValidateChainResult = {
  supported: boolean;
  chain?: SupportedChain;
  message: string;
  warning: string | null;
};

export type ValidateSourceResult = {
  valid: boolean;
  /** Source after fence stripping / normalization (for compile). */
  normalizedSource: string;
  errors: string[];
  warnings: string[];
};

export type CompileContractResult = {
  abi: Abi;
  bytecode: string;
  deployedBytecode: string;
  warnings: string[];
};

/** Defaults aligned with foundry.toml for reproducible artifacts. */
export const PIPELINE_COMPILER_DEFAULTS: CompilerSettings = {
  version: "0.8.24",
  evmVersion: "cancun",
  optimizer: {
    enabled: true,
    runs: 200,
  },
};

export const REQUIRED_OZ_IMPORTS = [
  "@openzeppelin/contracts/access/Ownable.sol",
  "@openzeppelin/contracts/utils/Pausable.sol",
  "@openzeppelin/contracts/utils/ReentrancyGuard.sol",
] as const;
