/**
 * Integration pack artifacts generated after a verified deploy.
 */

import type { DeploymentRecord } from "@/lib/client/deployment-history";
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

export type IntegrationPackSource = Pick<
  DeploymentRecord,
  | "address"
  | "txHash"
  | "chainId"
  | "contractName"
  | "abi"
  | "summary"
  | "timestamp"
  | "ownerAddress"
>;
