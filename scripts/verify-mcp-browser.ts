/**
 * Phase 5 browser checks: Settings copy-once + /deploy?prep= handoff.
 * Requires `npm run dev` on localhost:3000 and Google Chrome.
 *
 * Usage: npx tsx scripts/verify-mcp-browser.ts
 */

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { config as loadEnv } from "dotenv";

loadEnv({ path: ".env.local" });
loadEnv({ path: ".env" });

import { getDb } from "@/lib/db";
import { generateApiKey, generateApprovalToken } from "@/lib/mcp/crypto";
import { expiredLink } from "@/lib/mcp/messages";

const require = createRequire("/tmp/puppeteer-check/package.json");
const puppeteer = require("puppeteer-core") as typeof import("puppeteer-core");

const source = readFileSync("fixtures/compile/SimpleVault.sol", "utf8");
const simulation = {
  version: 1,
  contractName: "SimpleVault",
  summary: "PREP_WALKTHROUGH_MARKER",
  networkName: "Avalanche Fuji Testnet",
  tokenSymbol: "AVAX",
  standard: "Vault",
  leftActor: { label: "Depositor", sub: "deposits" },
  rightActor: { label: "Vault", sub: "holds AVAX" },
  layers: [
    { fn: "deposit()", name: "Deposit", noteOpen: "open", notePaused: "gated" },
    { fn: "whenNotPaused", name: "Pause", noteOpen: "open", notePaused: "closed" },
    { fn: "withdraw()", name: "Withdraw", noteOpen: "open", notePaused: "open" },
  ],
  initialBalances: { user: 10, contract: 0 },
  steps: [
    {
      title: "PREP_STEP_DEPOSIT",
      body: "The depositor sends AVAX into the vault.",
      flow: "deposit",
      paused: false,
      userBalance: 9,
      contractBalance: 1,
      tx: "deposit() · 1.00 AVAX",
    },
  ],
};

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function pass(label: string): void {
  console.log(`PASS  ${label}`);
}

async function verifySettings(
  page: import("puppeteer-core").Page,
  createdIds: string[],
): Promise<void> {
  await page.goto("http://localhost:3000/settings?tab=mcp", {
    waitUntil: "domcontentloaded",
  });
  await page.waitForFunction(() =>
    document.body.innerText.includes("Connect Cursor with MCP"),
  );
  await page.waitForFunction(
    () =>
      document.body.innerText.includes("Generate API key") &&
      !document.body.innerText.includes("Loading keys…"),
  );

  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll("button"));
    const generate = buttons.find((b) =>
      (b.textContent || "").includes("Generate API key"),
    );
    if (!generate) throw new Error("Generate button missing");
    generate.click();
  });

  await page.waitForFunction(() =>
    document.body.innerText.includes("Copy this key now"),
  );
  await page.waitForFunction(() =>
    /ac_[A-Za-z0-9_-]{20,}/.test(document.body.innerText),
  );

  const withKey = await page.evaluate(() => document.body.innerText);
  const match = withKey.match(/ac_[A-Za-z0-9_-]{20,}/);
  assert(match, "full key not shown once");
  const fullKey = match[0]!;
  const prefix = fullKey.slice(0, 9);
  pass("Settings one-time panel shows full key");

  const listed = (await (
    await fetch("http://localhost:3000/api/mcp/keys")
  ).json()) as {
    data?: { keys?: Array<{ id: string; keyPrefix: string }> };
  };
  const row = listed.data?.keys?.find((k) => k.keyPrefix === prefix);
  assert(row, "minted key missing from list API");
  createdIds.push(row.id);

  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll("button"));
    const dismiss = buttons.find((b) =>
      (b.textContent || "").includes("I have copied it"),
    );
    if (!dismiss) throw new Error("dismiss missing");
    dismiss.click();
  });
  await page.waitForFunction(
    (key: string) => !document.body.innerText.includes(key),
    {},
    fullKey,
  );
  const afterDismiss = await page.evaluate(() => document.body.innerText);
  assert(afterDismiss.includes(`${prefix}…`), "prefix missing after dismiss");
  assert(!afterDismiss.includes(fullKey), "full key still visible after dismiss");
  pass("Settings dismiss leaves prefix only");

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() =>
    document.body.innerText.includes("Generate API key"),
  );
  await page.waitForFunction(
    (p: string) => document.body.innerText.includes(`${p}…`),
    {},
    prefix,
  );
  const afterRefresh = await page.evaluate(() => document.body.innerText);
  assert(!afterRefresh.includes(fullKey), "refresh revealed full key");
  pass("Settings refresh shows prefix only");

  await page.evaluate((p: string) => {
    const items = Array.from(document.querySelectorAll("li"));
    const rowEl = items.find((li) => (li.textContent || "").includes(`${p}…`));
    const revoke = rowEl
      ? Array.from(rowEl.querySelectorAll("button")).find((b) =>
          (b.textContent || "").includes("Revoke"),
        )
      : null;
    if (!revoke) throw new Error("revoke missing");
    revoke.click();
  }, prefix);
  await page.waitForFunction(
    (p: string) => !document.body.innerText.includes(`${p}…`),
    {},
    prefix,
  );
  pass("Settings revoke removes the prefix row");

  await page.goto("http://localhost:3000/docs/connect-mcp", {
    waitUntil: "domcontentloaded",
  });
  await page.waitForFunction(() =>
    document.body.innerText.includes("Connect MCP"),
  );
  const docs = await page.evaluate(() => document.body.innerText);
  assert(docs.includes("Streamable HTTP"), "docs missing Streamable HTTP");
  assert(docs.includes("/mcp"), "docs missing remote /mcp endpoint");
  assert(
    docs.includes("This approval link is no longer valid"),
    "docs missing expired sentence",
  );
  pass("docs/connect-mcp");
}

async function verifyDeploy(
  page: import("puppeteer-core").Page,
  apiKeyId: string,
): Promise<void> {
  const db = getDb();
  const fresh = generateApprovalToken();
  const expired = generateApprovalToken();
  await db.mcpPrepSession.create({
    data: {
      apiKeyId,
      status: "awaiting_approval",
      source,
      contractName: "SimpleVault",
      chainId: 43113,
      summary: "Prepared vault for the approval link",
      simulation,
      approvalToken: fresh.token,
      approvalTokenHash: fresh.hash,
      approvalExpiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
    },
  });
  await db.mcpPrepSession.create({
    data: {
      apiKeyId,
      status: "awaiting_approval",
      source: "contract ExpiredContractMarker {}",
      contractName: "ExpiredContractMarker",
      chainId: 43113,
      approvalToken: expired.token,
      approvalTokenHash: expired.hash,
      approvalExpiresAt: new Date(Date.now() - 60_000),
    },
  });

  const oldDraft = {
    contractSource: "contract OldDraftMarker {}",
    contractName: "OldDraftMarker",
    chainId: 43113,
    summary: "OLD_DRAFT_SUMMARY",
    updatedAt: Date.now(),
  };

  await page.goto("http://localhost:3000/deploy", {
    waitUntil: "domcontentloaded",
  });
  await page.evaluate((draft) => {
    sessionStorage.setItem(
      "avacore.deployDraft.v1",
      JSON.stringify(draft),
    );
  }, oldDraft);
  await page.goto("http://localhost:3000/deploy", {
    waitUntil: "domcontentloaded",
  });
  await page.waitForFunction(
    () =>
      document.body.innerText.includes("Compile & deploy") &&
      document.body.innerText.includes("OldDraftMarker"),
  );
  await new Promise((resolve) => setTimeout(resolve, 1800));
  const plain = await page.evaluate(() => document.body.innerText);
  assert(!plain.includes("validate → solc"), "plain /deploy auto-compiled");
  pass("plain /deploy keeps the saved draft and does not compile");

  await page.goto(
    `http://localhost:3000/deploy?prep=${encodeURIComponent(fresh.token)}`,
    { waitUntil: "domcontentloaded" },
  );
  await page.waitForFunction(
    () =>
      document.body.innerText.includes("SimpleVault") &&
      document.body.innerText.includes("Avalanche Fuji Testnet") &&
      document.body.innerText.includes("PREP_STEP_DEPOSIT") &&
      document.body.innerText.includes("Compiling"),
    { timeout: 25_000 },
  );
  const prepared = await page.evaluate(() => document.body.innerText);
  assert(
    prepared.includes("contract SimpleVault"),
    "prepared source is not on the page",
  );
  assert(
    !prepared.includes("OldDraftMarker"),
    "prepared page showed the old session draft",
  );
  pass("valid prep shows the contract and starts compile");

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () =>
      document.body.innerText.includes("SimpleVault") &&
      document.body.innerText.includes("Compiling") &&
      !document.body.innerText.includes("no longer valid") &&
      !document.body.innerText.includes("Verified deployment"),
    { timeout: 25_000 },
  );
  pass("refresh compiles again and does not deploy");

  await page.evaluate((draft) => {
    sessionStorage.setItem(
      "avacore.deployDraft.v1",
      JSON.stringify(draft),
    );
  }, oldDraft);
  await page.goto(
    `http://localhost:3000/deploy?prep=${encodeURIComponent(expired.token)}`,
    { waitUntil: "domcontentloaded" },
  );
  await page.waitForFunction(
    (message: string) => document.body.innerText.includes(message),
    { timeout: 20_000 },
    expiredLink().userMessage,
  );
  const expiredText = await page.evaluate(() => document.body.innerText);
  assert(
    !expiredText.includes("OldDraftMarker"),
    "expired link fell back to the saved draft",
  );
  pass("expired prep shows the calm message only");

  await page.goto(
    "http://localhost:3000/deploy?prep=not-a-real-approval-token",
    { waitUntil: "domcontentloaded" },
  );
  await page.waitForFunction(
    (message: string) => document.body.innerText.includes(message),
    { timeout: 20_000 },
    expiredLink().userMessage,
  );
  const unknownText = await page.evaluate(() => document.body.innerText);
  assert(
    !unknownText.includes("OldDraftMarker"),
    "unknown link fell back to the saved draft",
  );
  pass("unknown prep shows the calm message only");
}

async function main(): Promise<void> {
  const health = await fetch("http://localhost:3000/").catch(() => null);
  if (!health?.ok && health?.status !== 200 && health?.status !== 307 && health?.status !== 308) {
    // Next may redirect; any response means the server is up.
    const probe = await fetch("http://localhost:3000/settings?tab=mcp").catch(
      () => null,
    );
    if (!probe) {
      throw new Error("AvaCore is not reachable at http://localhost:3000. Start it with npm run dev.");
    }
  }

  const db = getDb();
  const key = generateApiKey();
  const user = await db.user.create({
    data: {
      email: `mcp-browser-${Date.now()}@test.local`,
      emailVerifiedAt: new Date(),
    },
  });
  const apiKey = await db.mcpApiKey.create({
    data: {
      userId: user.id,
      label: "phase5-browser-check",
      keyPrefix: key.prefix,
      keyHash: key.hash,
    },
  });
  const createdIds: string[] = [apiKey.id];

  const browser = await puppeteer.launch({
    executablePath: "/usr/bin/google-chrome",
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });

  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(25_000);
    await verifySettings(page, createdIds);
    await verifyDeploy(page, apiKey.id);
    console.log("\nAll MCP browser checks passed.");
  } finally {
    await browser.close();
    for (const id of createdIds) {
      await db.mcpApiKey.deleteMany({ where: { id } });
    }
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
