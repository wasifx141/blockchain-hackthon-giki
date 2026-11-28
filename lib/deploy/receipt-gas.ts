/**
 * Extract deploy-receipt gas fields for persistence (decimal bigint strings).
 */

export type ReceiptGasFields = {
  gasUsed: string;
  effectiveGasPrice: string;
  feeWei: string;
};

type ReceiptGasSource = {
  gasUsed?: bigint | null;
  effectiveGasPrice?: bigint | null;
};

/**
 * Returns gasUsed / effectiveGasPrice / feeWei when both receipt values exist.
 * Omits fields entirely when incomplete so POST stays optional-safe.
 */
export function receiptGasFields(
  receipt: ReceiptGasSource | null | undefined,
): Partial<ReceiptGasFields> {
  if (!receipt) {
    return {};
  }
  const gasUsed = receipt.gasUsed;
  const effectiveGasPrice = receipt.effectiveGasPrice;
  if (
    typeof gasUsed !== "bigint" ||
    typeof effectiveGasPrice !== "bigint" ||
    gasUsed < BigInt(0) ||
    effectiveGasPrice < BigInt(0)
  ) {
    return {};
  }

  return {
    gasUsed: gasUsed.toString(10),
    effectiveGasPrice: effectiveGasPrice.toString(10),
    feeWei: (gasUsed * effectiveGasPrice).toString(10),
  };
}
