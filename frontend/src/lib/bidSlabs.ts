export const DEFAULT_SLAB_MAX_BID_AMOUNT = 8_500_000; // ₹85 Lakh

export const DEFAULT_BID_SLABS = [
  { range: "₹5 Lakh – below ₹20 Lakh", increment: "₹1 Lakh" },
  { range: "₹20 Lakh – below ₹50 Lakh", increment: "₹2 Lakh" },
  { range: "₹50 Lakh and above", increment: "₹5 Lakh" },
] as const;

export function getSlabIncrement(bidAmount: number): number {
  if (bidAmount < 2_000_000) {
    return 100_000;
  }
  if (bidAmount < 5_000_000) {
    return 200_000;
  }
  return 500_000;
}

export function getNextValidBidInfo(params: {
  currentBid: number;
  basePrice: number;
  bidIncrement: number;
  useBidSlabs?: boolean;
  maxBidAmount?: number | null;
}): {
  nextBid: number | null;
  activeIncrement: number;
  maxBidCap: number | null;
  isMaxReached: boolean;
} {
  const useSlabs = Boolean(params.useBidSlabs);
  const maxBidCap = useSlabs
    ? params.maxBidAmount ?? DEFAULT_SLAB_MAX_BID_AMOUNT
    : params.maxBidAmount ?? null;

  if (maxBidCap !== null && params.currentBid >= maxBidCap) {
    return {
      nextBid: null,
      activeIncrement: 0,
      maxBidCap,
      isMaxReached: true,
    };
  }

  if (params.currentBid === 0) {
    const activeIncrement = useSlabs
      ? getSlabIncrement(params.basePrice)
      : params.bidIncrement;
    return {
      nextBid: params.basePrice,
      activeIncrement,
      maxBidCap,
      isMaxReached: false,
    };
  }

  const activeIncrement = useSlabs
    ? getSlabIncrement(params.currentBid)
    : params.bidIncrement;
  const rawNext = params.currentBid + activeIncrement;
  const nextBid =
    maxBidCap !== null && rawNext > maxBidCap ? maxBidCap : rawNext;

  return {
    nextBid,
    activeIncrement,
    maxBidCap,
    isMaxReached: false,
  };
}
