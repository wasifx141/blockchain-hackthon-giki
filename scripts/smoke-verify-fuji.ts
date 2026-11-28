/**
 * Deploy a fresh SimpleVault on Fuji and verify source via lib/verify.
 *
 * Usage: npx tsx scripts/smoke-verify-fuji.ts
 */

import { readFileSync } from "node:fs";
import path from "node:path";

import { config as loadEnv } from "dotenv";
import type { Hex } from "viem";

loadEnv({ path: path.join(process.cwd(), ".env.local") });
loadEnv({ path: path.join(process.cwd(), ".env") });

async function main() {
  const { compileContract } = await import("@/lib/pipeline/compile-contract");
  const { PIPELINE_COMPILER_DEFAULTS } = await import("@/lib/pipeline/types");
  const { deployWithServerKey } = await import("@/lib/mcp/server-deploy");
  const { verifyContractOnExplorer } = await import(
    "@/lib/verify/verify-contract"
  );
  const { fetchContractSourceStatus } = await import(
    "@/lib/verify/etherscan-api"
  );
  const { getExplorerApiConfig, readExplorerApiKey } = await import(
    "@/lib/verify/explorers"
  );

  const FUJI = 43_113;
  const api = getExplorerApiConfig(FUJI);
  if (!api) {
    throw new Error("Fuji explorer config missing");
  }
  const apiKey = readExplorerApiKey(api);
  if (!apiKey) {
    throw new Error(
      "SNOWTRACE_API_KEY is empty. Set it in .env.local before running this smoke test.",
    );
  }
  {
    const raw = process.env.PRIVATE_KEY?.trim() ?? "";
    const hexLen = raw.replace(/^0x/i, "").length;
    if (!raw) {
      throw new Error("PRIVATE_KEY is empty in .env.local");
    }
    if (hexLen !== 64) {
      throw new Error(
        `PRIVATE_KEY must be 64 hex chars (got ${hexLen}). Your .env.local currently looks like a wallet address, not a private key. Put the real 0x… private key there, fund Fuji AVAX, re-run: npx tsx scripts/smoke-verify-fuji.ts`,
      );
    }
  }

  const sourcePath = path.join(process.cwd(), "contracts", "SimpleVault.sol");
  const source = readFileSync(sourcePath, "utf8");
  console.log("[smoke] Compiling SimpleVault…");
  const compiled = compileContract(source, "SimpleVault");

  console.log("[smoke] Deploying to Fuji with server PRIVATE_KEY…");
  const deployed = await deployWithServerKey({
    chainId: FUJI,
    abi: compiled.abi as never,
    bytecode: compiled.bytecode as Hex,
  });
  if (!deployed.ok) {
    throw new Error(`Deploy failed: ${deployed.code} — ${deployed.message}`);
  }
  console.log("[smoke] Deployed at", deployed.contractAddress);
  console.log("[smoke] Tx", deployed.txHash);

  console.log("[smoke] Waiting 12s for explorer indexer…");
  await new Promise((r) => setTimeout(r, 12_000));

  console.log("[smoke] Submitting verification…");
  const result = await verifyContractOnExplorer({
    chainId: FUJI,
    address: deployed.contractAddress,
    contractName: "SimpleVault",
    source,
    abi: compiled.abi,
    compiler: PIPELINE_COMPILER_DEFAULTS,
    constructorArgs: [],
  });

  if (!result.ok) {
    console.error("[smoke] VERIFY FAILED", result.code, result.message);
    process.exitCode = 1;
    return;
  }

  console.log("[smoke] VERIFY OK:", result.message);
  console.log("[smoke] Explorer:", result.explorerUrl);

  const status = await fetchContractSourceStatus({
    config: api,
    apiKey,
    address: deployed.contractAddress,
  });
  console.log(
    "[smoke] getsourcecode verified=",
    status.verified,
    status.verified ? "✓ source visible on explorer" : "⚠ not yet indexed",
  );
}

main().catch((error) => {
  console.error("[smoke] fatal", error);
  process.exitCode = 1;
});
