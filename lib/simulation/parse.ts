/**
 * Soft-fail normalizer for AI / API / DB simulation JSON.
 * Invalid or incomplete payloads return null — never dummy data.
 */

import {
  isSimulationFlow,
  type SimulationActor,
  type SimulationLayer,
  type SimulationModel,
  type SimulationStep,
} from "@/lib/simulation/types";

const MAX_STEPS = 12;
const MAX_STRING = 800;

function asTrimmedString(value: unknown, max = MAX_STRING): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

function asFiniteNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function asNonNegNumber(value: unknown): number | undefined {
  const n = asFiniteNumber(value);
  if (n === undefined || n < 0) return undefined;
  return n;
}

function parseActor(value: unknown): SimulationActor | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const row = value as Record<string, unknown>;
  const label = asTrimmedString(row.label, 80);
  if (!label) return null;
  const actor: SimulationActor = { label };
  const sub = asTrimmedString(row.sub, 64);
  if (sub) actor.sub = sub;
  return actor;
}

function parseLayer(value: unknown): SimulationLayer | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const row = value as Record<string, unknown>;
  const fn = asTrimmedString(row.fn, 80);
  const name = asTrimmedString(row.name, 80);
  const noteOpen = asTrimmedString(row.noteOpen, 120);
  const notePaused = asTrimmedString(row.notePaused, 120);
  if (!fn || !name || !noteOpen || !notePaused) return null;
  return { fn, name, noteOpen, notePaused };
}

function parseStep(value: unknown): SimulationStep | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const row = value as Record<string, unknown>;
  const title = asTrimmedString(row.title, 120);
  const body = asTrimmedString(row.body, MAX_STRING);
  const tx = asTrimmedString(row.tx, 120);
  if (!title || !body || !tx) return null;
  if (!isSimulationFlow(row.flow)) return null;

  const userBalance = asNonNegNumber(row.userBalance);
  const contractBalance = asNonNegNumber(row.contractBalance);
  if (userBalance === undefined || contractBalance === undefined) {
    return null;
  }

  const step: SimulationStep = {
    title,
    body,
    flow: row.flow,
    paused: Boolean(row.paused),
    userBalance,
    contractBalance,
    tx,
  };
  const flowLabel = asTrimmedString(row.flowLabel, 80);
  if (flowLabel) step.flowLabel = flowLabel;
  return step;
}

/**
 * Normalize unknown JSON into SimulationModel.
 * Returns null when the payload is missing or invalid (soft-fail).
 */
export function normalizeSimulationModel(
  value: unknown,
): SimulationModel | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const row = value as Record<string, unknown>;

  const version = asFiniteNumber(row.version);
  if (version !== 1) return null;

  const contractName = asTrimmedString(row.contractName, 80);
  const summary = asTrimmedString(row.summary, MAX_STRING);
  const tokenSymbol = asTrimmedString(row.tokenSymbol, 16);
  if (!contractName || !summary || !tokenSymbol) return null;

  const leftActor = parseActor(row.leftActor);
  const rightActor = parseActor(row.rightActor);
  if (!leftActor || !rightActor) return null;

  if (!Array.isArray(row.layers) || row.layers.length !== 3) return null;
  const layer0 = parseLayer(row.layers[0]);
  const layer1 = parseLayer(row.layers[1]);
  const layer2 = parseLayer(row.layers[2]);
  if (!layer0 || !layer1 || !layer2) return null;

  if (!row.initialBalances || typeof row.initialBalances !== "object") {
    return null;
  }
  const bal = row.initialBalances as Record<string, unknown>;
  const initialUser = asNonNegNumber(bal.user);
  const initialContract = asNonNegNumber(bal.contract);
  if (initialUser === undefined || initialContract === undefined) {
    return null;
  }

  if (!Array.isArray(row.steps) || row.steps.length === 0) return null;
  if (row.steps.length > MAX_STEPS) return null;

  const steps: SimulationStep[] = [];
  for (const raw of row.steps) {
    const step = parseStep(raw);
    if (!step) return null;
    steps.push(step);
  }

  const model: SimulationModel = {
    version: 1,
    contractName,
    summary,
    tokenSymbol,
    leftActor,
    rightActor,
    layers: [layer0, layer1, layer2],
    initialBalances: { user: initialUser, contract: initialContract },
    steps,
  };

  const networkName = asTrimmedString(row.networkName, 80);
  if (networkName) model.networkName = networkName;
  const standard = asTrimmedString(row.standard, 80);
  if (standard) model.standard = standard;

  return model;
}
