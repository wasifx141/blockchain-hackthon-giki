/**
 * Parser for /deploy?prep= payloads. No database and no browser.
 */
import {
  PREP_STATUS_NOTE,
  prepDraftFromPayload,
} from "@/lib/client/prep-api";
import { expiredLink } from "@/lib/mcp/messages";

const tipJarSim = {
  version: 1,
  contractName: "TipJar",
  summary: "Native AVAX tip jar with pausable deposits and owner withdraw.",
  networkName: "Avalanche Fuji",
  tokenSymbol: "AVAX",
  standard: "Tip jar",
  leftActor: { label: "Contributor", sub: "tips AVAX" },
  rightActor: { label: "Owner", sub: "withdraws" },
  layers: [
    { fn: "tip()", name: "Tip ingress", noteOpen: "open", notePaused: "gated" },
    {
      fn: "whenNotPaused",
      name: "Pause gate",
      noteOpen: "open",
      notePaused: "closed by owner",
    },
    {
      fn: "withdraw()",
      name: "Owner withdraw",
      noteOpen: "onlyOwner",
      notePaused: "still callable",
    },
  ],
  initialBalances: { user: 12, contract: 0 },
  steps: [
    {
      title: "Contributor tips 2 AVAX",
      body: "tip() moves 2 AVAX from the contributor into the jar.",
      flow: "deposit",
      paused: false,
      userBalance: 10,
      contractBalance: 2,
      tx: "tip() · 2.00 AVAX",
    },
  ],
};

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    console.error("FAIL", message);
    process.exit(1);
  }
}

const ready = prepDraftFromPayload({
  ok: true,
  status: "ok",
  sessionId: "11111111-1111-4111-8111-111111111111",
  userMessage: "This approval link is ready.",
  nextStep: "The user signs in the browser.",
  data: {
    sessionId: "11111111-1111-4111-8111-111111111111",
    contractSource: "contract TipJar {}",
    contractName: "TipJar",
    chainId: 43113,
    summary: "A tip jar",
    simulation: tipJarSim,
    sessionStatus: "opened",
  },
});
assert(ready.ok, "ready payload");
if (ready.ok) {
  assert(ready.draft.contractName === "TipJar", "name");
  assert(ready.draft.chainId === 43113, "chain");
  assert(ready.draft.simulation?.steps[0]?.title === "Contributor tips 2 AVAX", "walkthrough");
  assert(ready.banner === undefined, "opened link has no already-deployed banner");
}

const brokenSim = prepDraftFromPayload({
  ok: true,
  status: "ok",
  userMessage: "Ready",
  nextStep: "Sign",
  data: {
    contractSource: "contract TipJar {}",
    contractName: "TipJar",
    chainId: 43113,
    simulation: { version: 1, broken: true },
  },
});
assert(brokenSim.ok && brokenSim.draft.simulation === undefined, "invalid walkthrough is dropped");

const expired = prepDraftFromPayload({
  ok: false,
  status: "expired",
  userMessage: expiredLink().userMessage,
  nextStep: "Wait",
});
assert(!expired.ok && expired.message === expiredLink().userMessage, "expired copy");

const unknown = prepDraftFromPayload(null);
assert(!unknown.ok && unknown.message === expiredLink().userMessage, "missing body");

assert(
  PREP_STATUS_NOTE === "Deployment saved. Status in Cursor may take a refresh.",
  "status note",
);

console.log("PASS prep draft parser");
