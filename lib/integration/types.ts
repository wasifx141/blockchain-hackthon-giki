/**
 * Integration pack artifacts generated after a verified deploy.
 */

import type { DeploymentRecord } from "@/lib/deployments/types";
import type { Abi } from "@/lib/pipeline/types";

export type DeploymentJson = {
  address: string;
  abi: Abi;
  chainId: number;
  txHash: string;
  contractName: string;
  deployedAt: string;
  explorerUrl: string;
  ownerAddress?: string;
  summary?: string;
};

export type IntegrationPackFile = {
  /** Path inside the zip / suggested download name. */
  filename: string;
  /** MIME-ish label for UI. */
  label: string;
  /** File contents (utf-8 text). */
  content: string;
  /** Short description under the copy button. */
  description: string;
};

export type IntegrationPack = {
  source: IntegrationPackSource;
  files: IntegrationPackFile[];
  zipBasename: string;
};

/** Minimal fields needed to build pack artifacts (API or legacy local rows). */
export type IntegrationPackSource = {
  address: string;
  txHash: string;
  chainId: number;
  contractName: string;
  abi: Abi;
  timestamp: number;
  summary?: string;
  ownerAddress?: string;
};

/** Full DB-backed record also satisfies IntegrationPackSource. */
export type { DeploymentRecord };
