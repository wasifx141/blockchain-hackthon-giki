/**
 * Activity feed smoke checks — formatters, auth path guards, multi-chain RPC,
 * and ownership scoping for indexed events.
 *
 * Usage:
 *   npx --yes tsx scripts/test-activity.ts
 */

import { config as loadEnv } from "dotenv";
import { parseEther, type Abi } from "viem";

import {
  extractAbiEvents,
  indexOwnedDeploymentEvents,
} from "../lib/activity/index-events";
import {
  eventNameToKind,
  explorerTxUrl,
  formatContractEvent,
} from "../lib/activity/format-event";
import { createActivityPublicClient } from "../lib/activity/public-client";
import {
  isProtectedApiPath,
  isProtectedPagePath,
} from "../lib/auth/protected-paths";
import { getSupportedChain, getSupportedChains } from "../lib/chains";
import { listContractEventsForUser } from "../lib/db/contract-events";
import { DeploymentsApiError } from "../lib/db/errors";

loadEnv({ path: ".env.local" });
loadEnv({ path: ".env" });

let failed = 0;

function ok(label: string, extra = "") {
  console.log(`PASS  ${label}${extra ? ` — ${extra}` : ""}`);
}

function fail(label: string, detail?: unknown) {
  failed += 1;
  console.error(`FAIL  ${label}`);
  if (detail !== undefined) {
    console.error(detail);
  }
}

function assert(condition: boolean, label: string, detail?: unknown) {
  if (condition) ok(label);
  else fail(label, detail);
}

const SAMPLE_ABI = [
  {
    type: "event",
    name: "Deposited",
    inputs: [
      { name: "account", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
    ],
  },
  {
    type: "event",
    name: "Paused",
    inputs: [{ name: "account", type: "address", indexed: false }],
  },
  {
    type: "function",
    name: "deposit",
    inputs: [],
    outputs: [],
    stateMutability: "payable",
  },
  { type: "event" }, // malformed — must be skipped
] as const;

async function main() {
  console.log("Activity feed smoke checks\n");

  // --- Protected paths ---
  assert(isProtectedPagePath("/activity"), "page /activity is protected");
  assert(
    isProtectedApiPath("/api/activity"),
    "api /api/activity is protected",
  );
  assert(
    isProtectedApiPath("/api/activity/sync"),
    "api /api/activity/sync is protected",
  );

  // --- Formatters ---
  const deposit = formatContractEvent({
    eventName: "Deposited",
    args: {
      account: "0x1234567890123456789012345678901234567890",
      amount: parseEther("2.5").toString(),
    },
    chainId: 43_113,
    contractName: "SimpleVault",
  });
  assert(
    deposit.kind === "deposit" &&
      deposit.title.includes("deposited") &&
      deposit.title.includes("AVAX") &&
      deposit.detail === "SimpleVault",
    "Deposited formats as human-readable AVAX line",
    deposit,
  );

  assert(eventNameToKind("Paused") === "pause", "Paused → pause kind");
  assert(
    eventNameToKind("OwnershipTransferred") === "ownership",
    "OwnershipTransferred → ownership kind",
  );

  const pause = formatContractEvent({
    eventName: "Paused",
    args: { account: "0x1234567890123456789012345678901234567890" },
    chainId: 11_155_111,
    contractName: "Vault",
  });
  assert(
    pause.title === "Owner paused the contract",
    "Paused uses owner-facing title",
    pause,
  );

  const fujiTx = explorerTxUrl(
    43_113,
    "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  );
  assert(
    typeof fujiTx === "string" && fujiTx.includes("snowtrace"),
    "Fuji explorer tx URL",
    fujiTx,
  );

  const events = extractAbiEvents(SAMPLE_ABI as unknown as Abi);
  assert(
    events.length === 2 &&
      events.every((e) => typeof e.name === "string"),
    "extractAbiEvents keeps only well-formed events",
    events.map((e) => e.name),
  );

  // --- Multi-chain public clients ---
  const testnets = getSupportedChains().filter((c) => c.isTestnet);
  for (const chain of testnets) {
    const client = createActivityPublicClient(chain.id);
    if (!client) {
      fail(`public client for ${chain.name}`, "returned null");
      continue;
    }
    try {
      const block = await client.getBlockNumber();
      ok(
        `RPC getBlockNumber on ${chain.name}`,
        `block ${block.toString()} via ${getSupportedChain(chain.id)?.rpcUrl}`,
      );
    } catch (error) {
      fail(
        `RPC getBlockNumber on ${chain.name}`,
        error instanceof Error ? error.message : error,
      );
    }
  }

  assert(
    createActivityPublicClient(999_999) === null,
    "unsupported chain returns null client",
  );

  // --- Ownership scoping (DB) ---
  const fakeUserId = "00000000-0000-4000-8000-000000000001";
  try {
    const rows = await listContractEventsForUser({
      userId: fakeUserId,
      limit: 5,
    });
    assert(
      Array.isArray(rows) && rows.length === 0,
      "listContractEventsForUser returns only that user's rows (empty for unknown user)",
    );
  } catch (error) {
    fail(
      "listContractEventsForUser ownership query",
      error instanceof Error ? error.message : error,
    );
  }

  const foreignDeploymentId = "00000000-0000-4000-8000-000000000099";
  try {
    await indexOwnedDeploymentEvents(foreignDeploymentId, fakeUserId);
    fail(
      "indexOwnedDeploymentEvents rejects foreign / missing deployment",
      "expected NOT_FOUND",
    );
  } catch (error) {
    assert(
      error instanceof DeploymentsApiError &&
        error.code === "NOT_FOUND" &&
        error.status === 404,
      "indexOwnedDeploymentEvents returns NOT_FOUND for non-owned deployment",
      error instanceof Error ? error.message : error,
    );
  }

  if (failed > 0) {
    console.error(`\n${failed} check(s) failed`);
    process.exit(1);
  }
  console.log("\nAll activity smoke checks passed.");
}

void main().catch((error) => {
  console.error(error);
  process.exit(1);
});
