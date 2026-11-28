/**
 * Parse model output into ModelChatJson.
 * Tolerates markdown-wrapped JSON once (common with small models).
 * Simulation is soft-fail: invalid/missing payloads are omitted.
 */

import type { ModelChatJson } from "@/lib/ai/types";
import { normalizeSimulationModel } from "@/lib/simulation/parse";

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i.exec(trimmed);
  if (fenced) {
    return fenced[1].trim();
  }
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*\n?/i, "")
      .replace(/\n?```$/i, "")
      .trim();
  }
  return trimmed;
}

function extractFirstJsonObject(raw: string): string | null {
  const start = raw.indexOf("{");
  if (start < 0) {
    return null;
  }
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < raw.length; i += 1) {
    const ch = raw[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === "\\") {
        escape = true;
      } else if (ch === "\"") {
        inString = false;
      }
      continue;
    }
    if (ch === "\"") {
      inString = true;
      continue;
    }
    if (ch === "{") depth += 1;
    if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        return raw.slice(start, i + 1);
      }
    }
  }
  return null;
}

function asOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function asOptionalNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.trunc(value);
  }
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (Number.isFinite(n)) {
      return Math.trunc(n);
    }
  }
  return undefined;
}

/**
 * Normalize a loosely-typed object into ModelChatJson.
 */
export function normalizeModelChatJson(value: unknown): ModelChatJson {
  if (!value || typeof value !== "object") {
    throw new Error("Model output is not a JSON object.");
  }
  const row = value as Record<string, unknown>;
  const message = asOptionalString(row.message);
  if (!message) {
    throw new Error('Model JSON missing required string field "message".');
  }

  const readyToCompile = Boolean(row.readyToCompile);
  const result: ModelChatJson = {
    message,
    readyToCompile,
  };

  const contractSource = asOptionalString(row.contractSource);
  const contractName = asOptionalString(row.contractName);
  const chainId = asOptionalNumber(row.chainId);
  const summary = asOptionalString(row.summary);
  const simulation = normalizeSimulationModel(row.simulation);

  if (contractSource) result.contractSource = contractSource;
  if (contractName) result.contractName = contractName;
  if (chainId !== undefined) result.chainId = chainId;
  if (summary) result.summary = summary;
  if (simulation) result.simulation = simulation;

  return result;
}

/**
 * Parse raw model text into ModelChatJson.
 */
export function parseModelChatJson(raw: string): ModelChatJson {
  const cleaned = stripJsonFences(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const extracted = extractFirstJsonObject(cleaned);
    if (!extracted) {
      throw new Error("Could not parse model output as JSON.");
    }
    parsed = JSON.parse(extracted);
  }
  return normalizeModelChatJson(parsed);
}
