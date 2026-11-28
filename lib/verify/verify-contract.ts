/**
 * One-click explorer source verification orchestrator.
 */

import {
  PIPELINE_COMPILER_DEFAULTS,
  type CompilerSettings,
} from "@/lib/pipeline/types";
import { buildStandardJsonInput } from "@/lib/verify/build-standard-json";
import { toExplorerCompilerVersion } from "@/lib/verify/compiler-version";
import { encodeConstructorArguments } from "@/lib/verify/constructor-args";
import {
  explorerAddressUrl,
  getExplorerApiConfig,
  missingApiKeyMessage,
  readExplorerApiKey,
} from "@/lib/verify/explorers";
import {
  fetchContractSourceStatus,
  pollVerificationStatus,
  submitSourceVerification,
} from "@/lib/verify/etherscan-api";
import type {
  VerifyContractInput,
  VerifyContractResult,
} from "@/lib/verify/types";

const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;

function resolveCompiler(
  compiler: CompilerSettings | undefined,
): CompilerSettings {
  return compiler ?? PIPELINE_COMPILER_DEFAULTS;
}

/**
 * Submit contract source to the chain’s explorer and wait for a result.
 * Idempotent: already-verified contracts return success without resubmitting.
 */
export async function verifyContractOnExplorer(
  input: VerifyContractInput,
): Promise<VerifyContractResult> {
  const address = input.address.trim();
  if (!ADDRESS_RE.test(address)) {
    return {
      ok: false,
      code: "INTERNAL_ERROR",
      message: "Invalid contract address for verification.",
    };
  }

  const config = getExplorerApiConfig(input.chainId);
  if (!config) {
    return {
      ok: false,
      code: "UNSUPPORTED_CHAIN",
      message: `Chain ${input.chainId} does not have a configured explorer verification API.`,
    };
  }

  const apiKey = readExplorerApiKey(config);
  if (!apiKey) {
    return {
      ok: false,
      code: "MISSING_API_KEY",
      message: missingApiKeyMessage(config),
    };
  }

  const source = input.source?.trim() ?? "";
  if (!source) {
    return {
      ok: false,
      code: "MISSING_SOURCE",
      message:
        "This deployment has no stored source code. Redeploy with AvaCore to enable one-click verify.",
    };
  }

  const explorerUrl =
    explorerAddressUrl(input.chainId, address) ??
    `${config.browserUrl}/address/${address}`;

  // Idempotent short-circuit when explorer already shows verified source.
  try {
    const existing = await fetchContractSourceStatus({
      config,
      apiKey,
      address,
    });
    if (existing.verified) {
      return {
        ok: true,
        verified: true,
        alreadyVerified: true,
        explorerUrl,
        message: `Already verified on ${config.explorerName}.`,
      };
    }
  } catch {
    // Soft-fail: continue to submit; explorer may still accept verification.
  }

  const compiler = resolveCompiler(input.compiler);
  const standard = buildStandardJsonInput({
    source,
    contractName: input.contractName,
    compiler,
  });
  if (!standard.ok) {
    return {
      ok: false,
      code: "MISSING_SOURCE",
      message: standard.message,
    };
  }

  const encoded = encodeConstructorArguments({
    abi: input.abi,
    constructorArgs: input.constructorArgs,
  });
  if (!encoded.ok) {
    return {
      ok: false,
      code: "INVALID_CONSTRUCTOR_ARGS",
      message: encoded.message,
    };
  }

  const compilerVersion = toExplorerCompilerVersion(compiler.version);

  let submit: Awaited<ReturnType<typeof submitSourceVerification>>;
  try {
    submit = await submitSourceVerification({
      config,
      apiKey,
      address,
      contractNamePath: standard.contractNamePath,
      compilerVersion,
      standardJson: standard.input,
      ...(encoded.hexWithout0x
        ? { constructorArgumentsHex: encoded.hexWithout0x }
        : {}),
    });
  } catch (error) {
    return {
      ok: false,
      code: "SUBMIT_FAILED",
      message:
        error instanceof Error
          ? error.message
          : "Failed to reach the explorer verification API.",
    };
  }

  if (!submit.ok) {
    if (submit.alreadyVerified) {
      return {
        ok: true,
        verified: true,
        alreadyVerified: true,
        explorerUrl,
        message: `Already verified on ${config.explorerName}.`,
      };
    }
    return {
      ok: false,
      code: "SUBMIT_FAILED",
      message: plainExplorerError(submit.message),
    };
  }

  let poll: Awaited<ReturnType<typeof pollVerificationStatus>>;
  try {
    poll = await pollVerificationStatus({
      config,
      apiKey,
      guid: submit.guid,
    });
  } catch (error) {
    return {
      ok: false,
      code: "POLL_FAILED",
      message:
        error instanceof Error
          ? error.message
          : "Could not check verification status on the explorer.",
      guid: submit.guid,
    };
  }

  if (poll.state === "success") {
    return {
      ok: true,
      verified: true,
      alreadyVerified: false,
      guid: submit.guid,
      explorerUrl,
      message: `Verified on ${config.explorerName}.`,
    };
  }

  return {
    ok: false,
    code: "VERIFICATION_FAILED",
    message: plainExplorerError(poll.message),
    guid: submit.guid,
  };
}

/** Strip noisy explorer prefixes for UI copy. */
function plainExplorerError(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "Verification failed on the explorer.";
  return trimmed
    .replace(/^Fail\s*-\s*/i, "")
    .replace(/^Error!\s*/i, "")
    .trim();
}
