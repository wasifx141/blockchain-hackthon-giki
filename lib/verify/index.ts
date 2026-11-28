/**
 * Explorer source verification (Snowtrace / Etherscan / Basescan).
 */

export {
  explorerAddressUrl,
  getExplorerApiConfig,
  missingApiKeyMessage,
  readExplorerApiKey,
} from "@/lib/verify/explorers";
export {
  buildStandardJsonInput,
  collectVerificationSources,
  USER_SOURCE_UNIT,
} from "@/lib/verify/build-standard-json";
export { toExplorerCompilerVersion } from "@/lib/verify/compiler-version";
export { encodeConstructorArguments } from "@/lib/verify/constructor-args";
export {
  checkVerificationStatus,
  fetchContractSourceStatus,
  pollVerificationStatus,
  submitSourceVerification,
} from "@/lib/verify/etherscan-api";
export { verifyContractOnExplorer } from "@/lib/verify/verify-contract";
export type {
  ExplorerApiConfig,
  VerifyContractFailure,
  VerifyContractInput,
  VerifyContractResult,
  VerifyContractSuccess,
  VerifyErrorCode,
} from "@/lib/verify/types";
