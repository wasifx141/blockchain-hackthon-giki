/**
 * Assemble the four integration-pack files + optional zip blob.
 */

import JSZip from "jszip";

import { formatDeploymentJson } from "@/lib/integration/build-deployment-json";
import { buildEnvPublicSnippet } from "@/lib/integration/build-env-public";
import { buildViemHelpersTs } from "@/lib/integration/build-viem-helpers";
import { buildWirePrompt } from "@/lib/integration/build-wire-prompt";
import type {
  IntegrationPack,
  IntegrationPackFile,
  IntegrationPackSource,
} from "@/lib/integration/types";

function safeBasename(contractName: string): string {
  const cleaned = contractName.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/-+/g, "-");
  return cleaned || "contract";
}

export function buildIntegrationPack(
  source: IntegrationPackSource,
): IntegrationPack {
  const base = safeBasename(source.contractName);
  const helpersName = `${base}Helpers.ts`;

  const files: IntegrationPackFile[] = [
    {
      filename: "deployment.json",
      label: "deployment.json",
      description: "Address, ABI, chainId, txHash, explorer URL",
      content: formatDeploymentJson(source),
    },
    {
      filename: helpersName,
      label: "viem helpers (.ts)",
      description: "Curated read/write helpers using publicClient + walletClient",
      content: buildViemHelpersTs(source),
    },
    {
      filename: ".env.public",
      label: ".env.public",
      description: "Safe NEXT_PUBLIC_* vars for your frontend",
      content: buildEnvPublicSnippet(source),
    },
    {
      filename: "WIRE_IT_PROMPT.md",
      label: "Wire-it prompt",
      description: "Paste into Cursor / Lovable / v0 to integrate the contract",
      content: buildWirePrompt(source),
    },
  ];

  return {
    source,
    files,
    zipBasename: `chainpilot-${base}-integration`,
  };
}

/**
 * Build a zip Blob containing all pack files (browser-friendly).
 */
export async function buildIntegrationZip(
  pack: IntegrationPack,
): Promise<Blob> {
  const zip = new JSZip();
  for (const file of pack.files) {
    zip.file(file.filename, file.content);
  }
  return zip.generateAsync({ type: "blob" });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
