/**
 * Build deployment.json for the integration pack.
 */

import { getSupportedChain } from "@/lib/chains";
import type {
  DeploymentJson,
  IntegrationPackSource,
} from "@/lib/integration/types";

export function buildDeploymentJson(
  source: IntegrationPackSource,
): DeploymentJson {
  const chain = getSupportedChain(source.chainId);
  const explorerUrl = chain
    ? `${chain.explorer.url}/address/${source.address}`
    : `chain-${source.chainId}/${source.address}`;

  const json: DeploymentJson = {
    address: source.address,
    abi: source.abi,
    chainId: source.chainId,
    txHash: source.txHash,
    contractName: source.contractName,
    deployedAt: new Date(source.timestamp).toISOString(),
    explorerUrl,
  };

  if (source.ownerAddress) {
    json.ownerAddress = source.ownerAddress;
  }
  if (source.summary?.trim()) {
    json.summary = source.summary.trim();
  }

  return json;
}

export function formatDeploymentJson(source: IntegrationPackSource): string {
  return `${JSON.stringify(buildDeploymentJson(source), null, 2)}\n`;
}
