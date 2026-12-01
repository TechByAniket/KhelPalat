export interface BidIncrementTier {
  upToAmount: number | null;
  increment: number;
}

export const DEFAULT_BID_INCREMENTS: BidIncrementTier[] = [
  { upToAmount: 1000, increment: 100 },
  { upToAmount: 2000, increment: 200 },
  { upToAmount: 5000, increment: 500 },
  { upToAmount: null, increment: 500 },
];

export function parseIncrementTiers(raw: unknown): BidIncrementTier[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_BID_INCREMENTS;
  }
  return raw
    .filter(
      (item): item is BidIncrementTier =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as BidIncrementTier).increment === 'number' &&
        (item as BidIncrementTier).increment > 0
    )
    .sort((a, b) => {
      if (a.upToAmount === null) return 1;
      if (b.upToAmount === null) return -1;
      return a.upToAmount - b.upToAmount;
    });
}

export function getIncrementForAmount(currentBid: number, tiers: BidIncrementTier[]): number {
  for (const tier of tiers) {
    if (tier.upToAmount === null || currentBid < tier.upToAmount) {
      return tier.increment;
    }
  }
  return tiers[tiers.length - 1]?.increment ?? 100;
}

export function getNextMinimumBid(
  currentBid: number | null | undefined,
  basePrice: number,
  tiers: BidIncrementTier[]
): number {
  if (currentBid === null || currentBid === undefined) {
    return basePrice;
  }
  return currentBid + getIncrementForAmount(currentBid, tiers);
}

export function getBidSuggestions(
  currentBid: number | null | undefined,
  basePrice: number,
  tiers: BidIncrementTier[],
  count = 3
): number[] {
  const first = getNextMinimumBid(currentBid, basePrice, tiers);
  const suggestions = [first];
  let cursor = first;
  for (let i = 1; i < count; i++) {
    cursor = cursor + getIncrementForAmount(cursor, tiers);
    suggestions.push(cursor);
  }
  return suggestions;
}

export function calculateMaxAffordableBid(params: {
  remainingPurse: number;
  acquiredCount: number;
  minSquadSize: number;
  reservePerSlot: number;
}): number {
  const remainingNeededAfterThis = Math.max(0, params.minSquadSize - (params.acquiredCount + 1));
  const reservedFunds = remainingNeededAfterThis * Math.max(0, params.reservePerSlot);
  return Math.max(0, params.remainingPurse - reservedFunds);
}
