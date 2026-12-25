export const DEFAULT_SLAB_FALLBACK_INCREMENT = 100_000n; // ₹1 Lakh
export const DEFAULT_SLAB_MAX_BID_AMOUNT = 8_500_000n; // ₹85 Lakh

const SLAB_1_UPPER_EXCLUSIVE = 2_000_000n; // ₹20 Lakh
const SLAB_2_UPPER_INCLUSIVE = 5_000_000n; // ₹50 Lakh

const SLAB_1_INCREMENT = 100_000n; // ₹1 Lakh
const SLAB_2_INCREMENT = 200_000n; // ₹2 Lakh
const SLAB_3_INCREMENT = 500_000n; // ₹5 Lakh

export function computeSlabIncrement(bidAmount: bigint): bigint {
  if (bidAmount < SLAB_1_UPPER_EXCLUSIVE) {
    return SLAB_1_INCREMENT;
  }
  if (bidAmount <= SLAB_2_UPPER_INCLUSIVE) {
    return SLAB_2_INCREMENT;
  }
  return SLAB_3_INCREMENT;
}

export function resolveBidConstraints(params: {
  currentBid: bigint;
  basePrice: bigint;
  bidIncrement: bigint;
  useBidSlabs: boolean;
  maxBidAmount: bigint | null;
}): {
  minRequiredBid: bigint;
  activeIncrement: bigint;
  maxBidCap: bigint | null;
  isMaxReached: boolean;
} {
  const maxBidCap = params.useBidSlabs
    ? params.maxBidAmount ?? DEFAULT_SLAB_MAX_BID_AMOUNT
    : params.maxBidAmount;

  if (maxBidCap !== null && params.currentBid >= maxBidCap) {
    return {
      minRequiredBid: maxBidCap,
      activeIncrement: 0n,
      maxBidCap,
      isMaxReached: true,
    };
  }

  if (params.currentBid === 0n) {
    const activeIncrement = params.useBidSlabs
      ? computeSlabIncrement(params.basePrice)
      : params.bidIncrement;

    return {
      minRequiredBid: params.basePrice,
      activeIncrement,
      maxBidCap,
      isMaxReached: false,
    };
  }

  const activeIncrement = params.useBidSlabs
    ? computeSlabIncrement(params.currentBid)
    : params.bidIncrement;

  const rawNext = params.currentBid + activeIncrement;
  const minRequiredBid =
    maxBidCap !== null && rawNext > maxBidCap ? maxBidCap : rawNext;

  return {
    minRequiredBid,
    activeIncrement,
    maxBidCap,
    isMaxReached: false,
  };
}
