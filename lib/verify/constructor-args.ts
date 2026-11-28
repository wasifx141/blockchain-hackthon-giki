/**
 * ABI-encode constructor arguments for explorer verification.
 * Explorers expect hex without a 0x prefix.
 */

import { encodeAbiParameters, type AbiParameter } from "viem";

import { parseConstructorArgs } from "@/lib/deploy/preflight";
import type { Abi, ConstructorInput } from "@/lib/pipeline/types";

export type EncodeConstructorArgsResult =
  | { ok: true; hexWithout0x: string }
  | { ok: false; message: string };

type LooseCtor = {
  type?: unknown;
  inputs?: readonly { name?: string; type?: string }[];
};

function constructorInputsFromAbi(abi: Abi): ConstructorInput[] {
  const ctor = (abi as readonly LooseCtor[]).find(
    (item) => item.type === "constructor",
  );
  if (!ctor?.inputs?.length) {
    return [];
  }
  return ctor.inputs.map((input, index) => ({
    name: input.name?.trim() || `arg${index}`,
    type: typeof input.type === "string" ? input.type : "string",
  }));
}

/**
 * Encode deploy-time constructor arg strings to explorer format.
 * Returns empty string when the contract has no constructor args.
 */
export function encodeConstructorArguments(input: {
  abi: Abi;
  constructorArgs?: string[];
}): EncodeConstructorArgsResult {
  const inputs = constructorInputsFromAbi(input.abi);
  if (inputs.length === 0) {
    return { ok: true, hexWithout0x: "" };
  }

  const raw = input.constructorArgs ?? [];
  const parsed = parseConstructorArgs(inputs, raw);
  if (!parsed.ok) {
    return { ok: false, message: parsed.message };
  }

  try {
    const abiParams: AbiParameter[] = inputs.map((item) => ({
      type: item.type,
      name: item.name,
    }));
    const encoded = encodeAbiParameters(abiParams, parsed.args);
    return { ok: true, hexWithout0x: encoded.replace(/^0x/i, "") };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? `Could not ABI-encode constructor arguments: ${error.message}`
          : "Could not ABI-encode constructor arguments.",
    };
  }
}
