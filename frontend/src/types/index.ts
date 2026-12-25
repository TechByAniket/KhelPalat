export type UserRole = "ADMIN" | "AUCTIONEER" | "TEAM_OWNER" | "VIEWER";
export type LeagueStatus = "DRAFT" | "ACTIVE" | "COMPLETED" | "ARCHIVED";
export type LeagueRole = "ADMIN" | "AUCTIONEER" | "TEAM_OWNER" | "VIEWER";
export type PlayerStatus = "AVAILABLE" | "IN_AUCTION" | "SOLD" | "UNSOLD";
export type BiddingMode = "TEAM_OWNER" | "AUCTIONEER";
export type AuctionStatus = "DRAFT" | "LIVE" | "PAUSED" | "COMPLETED";
export type LotStatus = "PENDING" | "ACTIVE" | "SOLD" | "UNSOLD" | "SKIPPED";
export type TransactionType = "INITIAL_PURSE" | "PLAYER_PURCHASE" | "REFUND" | "ADJUSTMENT";
export type ConnectionStatus = "LIVE" | "CONNECTING" | "RECONNECTING" | "OFFLINE";

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt?: string;
}

export interface League {
  id: string;
  name: string;
  season?: string | null;
  description?: string | null;
  logoUrl?: string | null;
  status: LeagueStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  creator?: Pick<User, "id" | "name" | "email">;
  members?: Array<{ role: LeagueRole }>;
  _count?: {
    members: number;
    teams: number;
    players: number;
    auctions: number;
  };
}

export interface LeagueMember {
  id: string;
  leagueId: string;
  userId: string;
  role: LeagueRole;
  createdAt: string;
  user: Pick<User, "id" | "name" | "email" | "role">;
}

export interface Team {
  id: string;
  leagueId: string;
  name: string;
  shortName?: string | null;
  logoUrl?: string | null;
  ownerId?: string | null;
  captainId?: string | null;
  initialPurse: number;
  remainingPurse: number;
  spentPurse?: number;
  squadSize?: number;
  owner?: Pick<User, "id" | "name" | "email"> | null;
  captain?: Pick<
    Player,
    "id" | "name" | "category" | "role" | "basePrice" | "imageUrl" | "statistics" | "status"
  > | null;
  members?: Array<{ userId: string }>;
  acquiredPlayers?: Player[];
  transactions?: TeamTransaction[];
  createdAt: string;
}

export interface Player {
  id: string;
  leagueId: string;
  name: string;
  category?: string | null;
  role: string;
  basePrice: number;
  soldPrice?: number | null;
  soldToTeamId?: string | null;
  soldToTeam?: Pick<Team, "id" | "name" | "shortName" | "logoUrl"> | null;
  captainOfTeam?: Pick<Team, "id" | "name" | "shortName" | "logoUrl"> | null;
  statistics?: Record<string, string | number | boolean | null> | null;
  imageUrl?: string | null;
  status: PlayerStatus;
  createdAt?: string;
}

export interface Bid {
  id: string;
  auctionLotId: string;
  teamId: string;
  amount: number;
  placedBy: string;
  createdAt: string;
  team?: Pick<Team, "id" | "name" | "shortName">;
  placedByUser?: Pick<User, "id" | "name" | "role">;
}

export interface AuctionLot {
  id: string;
  auctionId: string;
  playerId: string;
  lotNumber: number;
  status: LotStatus;
  basePrice: number;
  currentBid: number;
  highestBidTeamId?: string | null;
  winningTeamId?: string | null;
  finalPrice?: number | null;
  deadlineAt?: string | null;
  pausedRemainingMs?: number | null;
  player: Player;
  highestBidTeam?: Pick<Team, "id" | "name" | "shortName"> | null;
  winningTeam?: Pick<Team, "id" | "name" | "shortName"> | null;
  bids?: Bid[];
}

export interface Auction {
  id: string;
  leagueId: string;
  name: string;
  biddingMode: BiddingMode;
  status: AuctionStatus;
  currentLotId?: string | null;
  bidIncrement: number;
  useBidSlabs?: boolean;
  maxBidAmount?: number | null;
  timerSeconds: number;
  extensionSeconds: number;
  minSquadSize?: number | null;
  maxSquadSize?: number | null;
  startedAt?: string | null;
  endedAt?: string | null;
  createdAt: string;
  currentLot?: AuctionLot | null;
  lots?: AuctionLot[];
  _count?: { lots: number };
}

export interface TeamTransaction {
  id: string;
  teamId: string;
  auctionLotId?: string | null;
  amount: number;
  transactionType: TransactionType;
  description?: string | null;
  createdAt: string;
}

export interface LiveAuctionState {
  serverTime: string;
  auction: Auction;
  teams: Team[];
}

export interface BidPlacedResult {
  auctionId: string;
  lotId: string;
  currentBid: number;
  highestBidTeamId: string;
  highestBidTeam: { id: string; name: string; shortName: string | null };
  deadlineAt: string | null;
  timerExtended: boolean;
  serverTime: string;
  bid: {
    id: string;
    auctionLotId: string;
    teamId: string;
    amount: number;
    placedBy: string;
    createdAt: string;
    team: { id: string; name: string; shortName: string | null };
    placedByUser: { id: string; name: string; role: UserRole };
  };
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  message?: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, string[]>;
  };
}
