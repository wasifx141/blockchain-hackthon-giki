/**
 * Generate a ready-to-paste TypeScript viem helper module for a deployment.
 */

import { getSupportedChain } from "@/lib/chains";
import {
  isReadFunction,
  isWriteFunction,
  selectAbiFunctions,
  type AbiFunctionItem,
} from "@/lib/integration/select-abi-functions";
import type { IntegrationPackSource } from "@/lib/integration/types";

function toSafeIdent(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9_]/g, "_");
  if (/^[0-9]/.test(cleaned)) {
    return `fn_${cleaned}`;
  }
  return cleaned || "fn";
}

function inputParams(fn: AbiFunctionItem): string {
  const inputs = fn.inputs ?? [];
  if (inputs.length === 0) {
    return "";
  }
  return inputs
    .map((input, index) => {
      const rawName = input.name && input.name.length > 0 ? input.name : `arg${index}`;
      const ident = toSafeIdent(rawName);
      // Keep types loose so the snippet stays copy-paste friendly without full abitype codegen.
      return `${ident}: ${tsTypeForSolidity(input.type)}`;
    })
    .join(", ");
}

function inputArgs(fn: AbiFunctionItem): string {
  const inputs = fn.inputs ?? [];
  if (inputs.length === 0) {
    return "";
  }
  return inputs
    .map((input, index) => {
      const rawName = input.name && input.name.length > 0 ? input.name : `arg${index}`;
      return toSafeIdent(rawName);
    })
    .join(", ");
}

function tsTypeForSolidity(solType: string): string {
  if (solType === "address") return "`0x${string}`";
  if (solType === "bool") return "boolean";
  if (solType === "string") return "string";
  if (solType.startsWith("bytes")) return "`0x${string}`";
  if (solType.startsWith("uint") || solType.startsWith("int")) return "bigint";
  if (solType.endsWith("[]")) {
    return `readonly ${tsTypeForSolidity(solType.slice(0, -2))}[]`;
  }
  return "unknown";
}

function functionComment(fn: AbiFunctionItem): string {
  const mut = fn.stateMutability ?? "nonpayable";
  const inputs = (fn.inputs ?? [])
    .map((i) => `${i.name || "_"}:${i.type}`)
    .join(", ");
  return `/** ${fn.name}(${inputs}) — ${mut} */`;
}

export function buildViemHelpersTs(source: IntegrationPackSource): string {
  const chain = getSupportedChain(source.chainId);
  const selected = selectAbiFunctions(source.abi);
  const reads = selected.filter(isReadFunction);
  const writes = selected.filter(isWriteFunction);

  const abiLiteral = JSON.stringify(source.abi, null, 2);
  const rpcUrl = chain?.rpcUrl ?? "https://api.avax-test.network/ext/bc/C/rpc";
  const chainName = chain?.name ?? `chain ${source.chainId}`;

  const readFns = reads
    .map((fn) => {
      const params = inputParams(fn);
      const args = inputArgs(fn);
      const argsLine =
        (fn.inputs?.length ?? 0) > 0
          ? `\n    args: [${args}] as const,`
          : "";
      return `
${functionComment(fn)}
export async function read_${toSafeIdent(fn.name)}(${params}) {
  return publicClient.readContract({
    address: CONTRACT_ADDRESS,
    abi: contractAbi,
    functionName: "${fn.name}",${argsLine}
  });
}`.trim();
    })
    .join("\n\n");

  const writeFns = writes
    .map((fn) => {
      const params = inputParams(fn);
      const args = inputArgs(fn);
      const valueParam =
        fn.stateMutability === "payable"
          ? `${params ? ", " : ""}value?: bigint`
          : "";
      const allParams = `${params}${valueParam}`;
      const argsBlock =
        (fn.inputs?.length ?? 0) > 0
          ? `\n      args: [${args}] as const,`
          : "";
      const valueBlock =
        fn.stateMutability === "payable"
          ? `\n      ...(value !== undefined ? { value } : {}),`
          : "";

      return `
${functionComment(fn)}
export async function write_${toSafeIdent(fn.name)}(walletClient: WalletClient, ${allParams || "_?: never"}) {
  if (!walletClient.account) {
    throw new Error("walletClient.account is required");
  }
  const hash = await walletClient.writeContract({
    chain: walletClient.chain,
    account: walletClient.account,
    address: CONTRACT_ADDRESS,
    abi: contractAbi,
    functionName: "${fn.name}",${argsBlock}${valueBlock}
  });
  return publicClient.waitForTransactionReceipt({ hash });
}`.trim();
    })
    .join("\n\n");

  return `/**
 * ChainPilot viem helpers for ${source.contractName}
 *
 * Network: ${chainName} (chain ID ${source.chainId})
 * Address: ${source.address}
 *
 * Usage:
 *   import { publicClient, read_owner, write_pause } from "./${source.contractName}Helpers";
 *   const owner = await read_owner();
 *   // writes need a walletClient from the user's browser wallet (wagmi / viem)
 *
 * Safety:
 *   - Never put a private key in this file.
 *   - pause() should only block new deposits; exits stay available.
 *   - Confirm wallet chainId === ${source.chainId} before writing.
 */

import {
  createPublicClient,
  getContract,
  http,
  type Abi,
  type WalletClient,
} from "viem";

export const CONTRACT_ADDRESS = "${source.address}" as const;
export const CONTRACT_CHAIN_ID = ${source.chainId} as const;
export const CONTRACT_NAME = "${source.contractName}" as const;

/** Full ABI from ChainPilot compile/deploy. */
export const contractAbi = ${abiLiteral} as const satisfies Abi;

/**
 * Read-only client. Override the RPC URL in production if you use a private endpoint.
 */
export const publicClient = createPublicClient({
  chain: {
    id: CONTRACT_CHAIN_ID,
    name: "${chainName}",
    nativeCurrency: {
      name: "${chain?.nativeCurrency.name ?? "Avalanche"}",
      symbol: "${chain?.nativeCurrency.symbol ?? "AVAX"}",
      decimals: ${chain?.nativeCurrency.decimals ?? 18},
    },
    rpcUrls: {
      default: { http: ["${rpcUrl}"] },
    },
  },
  transport: http("${rpcUrl}"),
});

export function getContract() {
  return getContract({
    address: CONTRACT_ADDRESS,
    abi: contractAbi,
    client: publicClient,
  });
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

${readFns || "// No curated read functions found on this ABI."}

// ---------------------------------------------------------------------------
// Writes (user wallet must sign)
// ---------------------------------------------------------------------------

${writeFns || "// No curated write functions found on this ABI."}
`;
}
