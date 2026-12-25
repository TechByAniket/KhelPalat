import {
  AuctionStatus,
  BiddingMode,
  LeagueRole,
  LotStatus,
  PlayerStatus,
  Prisma,
  TransactionType,
  UserRole,
} from "@prisma/client";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";
import { serializeJson } from "../../utils/serialize";
import { OverrideBidInput, PlaceBidInput } from "./auctions.validation";
import { shufflePlayersCrypto } from "./auctions.service";
import { DEFAULT_SLAB_MAX_BID_AMOUNT, resolveBidConstraints } from "./bidSlabs";
import {
  clearAuctionTimer,
  registerTimerExpirationHandler,
  scheduleLotTimer,
} from "./timerManager";

export const liveLotInclude = {
  player: {
    select: {
      id: true,
      name: true,
      category: true,
      role: true,
      basePrice: true,
      statistics: true,
      imageUrl: true,
      status: true,
    },
  },
  highestBidTeam: {
    select: {
      id: true,
      name: true,
      shortName: true,
    },
  },
  winningTeam: {
    select: {
      id: true,
      name: true,
      shortName: true,
    },
  },
  bids: {
    take: 15,
    orderBy: { createdAt: "desc" },
    include: {
      team: {
        select: { id: true, name: true, shortName: true },
      },
      placedByUser: {
        select: { id: true, name: true, role: true },
      },
    },
  },
} satisfies Prisma.AuctionLotInclude;

export async function getLiveAuctionState(leagueId: string, auctionId: string) {
  const [auction, teams] = await Promise.all([
    prisma.auction.findFirst({
      where: { id: auctionId, leagueId },
      include: {
        currentLot: {
          include: liveLotInclude,
        },
        lots: {
          include: {
            player: {
              select: {
                id: true,
                name: true,
                category: true,
                role: true,
                basePrice: true,
                status: true,
              },
            },
            highestBidTeam: {
              select: { id: true, name: true, shortName: true },
            },
            winningTeam: {
              select: { id: true, name: true, shortName: true },
            },
          },
          orderBy: { lotNumber: "asc" },
        },
      },
    }),
    prisma.team.findMany({
      where: { leagueId },
      include: {
        owner: {
          select: { id: true, name: true, email: true },
        },
        captain: {
          select: { id: true, name: true, role: true, imageUrl: true },
        },
        members: {
          select: { userId: true },
        },
        _count: {
          select: { acquiredPlayers: true },
        },
      },
      orderBy: { name: "asc" },
    }),
  ]);

  if (!auction) {
    throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
  }

  return serializeJson({
    serverTime: new Date().toISOString(),
    auction,
    teams: teams.map((t) => ({
      ...t,
      squadSize: t._count.acquiredPlayers + (t.captainId ? 1 : 0),
      spentPurse: t.initialPurse - t.remainingPurse,
    })),
  });
}

interface LockedPendingLotRow {
  id: string;
  playerId: string;
  lotNumber: number;
  playerStatus: PlayerStatus;
  isCaptain: boolean;
  alreadyAuctionedInAuction: boolean;
}

async function pickNextEligiblePendingLot(
  tx: Prisma.TransactionClient,
  auctionId: string
): Promise<{ id: string; playerId: string } | null> {
  const pendingRows = await tx.$queryRaw<LockedPendingLotRow[]>`
    SELECT
      al.id,
      al.player_id AS "playerId",
      al.lot_number AS "lotNumber",
      p.status AS "playerStatus",
      (t_cap.id IS NOT NULL) AS "isCaptain",
      EXISTS (
        SELECT 1 FROM auction_lots other
        WHERE other.auction_id = al.auction_id
          AND other.player_id = al.player_id
          AND other.id <> al.id
          AND other.status IN ('ACTIVE', 'SOLD')
      ) AS "alreadyAuctionedInAuction"
    FROM auction_lots al
    INNER JOIN players p ON p.id = al.player_id
    LEFT JOIN teams t_cap ON t_cap.captain_id = p.id
    WHERE al.auction_id = ${auctionId}::uuid
      AND al.status = 'PENDING'
    ORDER BY al.lot_number ASC
    FOR UPDATE OF al
  `;

  const staleIds: string[] = [];
  let chosen: { id: string; playerId: string } | null = null;

  for (const row of pendingRows) {
    const ineligible =
      row.isCaptain ||
      row.playerStatus === PlayerStatus.SOLD ||
      row.playerStatus === PlayerStatus.IN_AUCTION ||
      row.alreadyAuctionedInAuction;

    if (ineligible) {
      staleIds.push(row.id);
      continue;
    }

    chosen = { id: row.id, playerId: row.playerId };
    break;
  }

  if (staleIds.length > 0) {
    await tx.auctionLot.updateMany({
      where: { id: { in: staleIds } },
      data: { status: LotStatus.SKIPPED },
    });
  }

  return chosen;
}

export async function startAuction(leagueId: string, auctionId: string) {
  const scheduled = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM auctions WHERE id = ${auctionId}::uuid AND league_id = ${leagueId}::uuid FOR UPDATE
    `;

    const auction = await tx.auction.findFirst({
      where: { id: auctionId, leagueId },
    });

    if (!auction) {
      throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
    }

    if (auction.status === AuctionStatus.LIVE) {
      throw new AppError("Auction is already live", 400, "AUCTION_ALREADY_LIVE");
    }

    if (auction.status === AuctionStatus.COMPLETED) {
      throw new AppError("Auction is already completed", 400, "AUCTION_COMPLETED");
    }

    if (auction.status === AuctionStatus.PAUSED) {
      throw new AppError(
        "Auction is paused; use resume instead",
        400,
        "AUCTION_PAUSED"
      );
    }

    let firstLot = await pickNextEligiblePendingLot(tx, auctionId);

    if (!firstLot) {
      const existingLotCount = await tx.auctionLot.count({
        where: { auctionId },
      });

      if (existingLotCount === 0) {
        const eligiblePlayers = await tx.player.findMany({
          where: {
            leagueId,
            status: PlayerStatus.AVAILABLE,
            captainOfTeam: { is: null },
          },
        });

        if (eligiblePlayers.length > 0) {
          const shuffled = shufflePlayersCrypto(eligiblePlayers);
          await tx.auctionLot.createMany({
            data: shuffled.map((player, index) => ({
              auctionId,
              playerId: player.id,
              lotNumber: index + 1,
              status: LotStatus.PENDING,
              basePrice: player.basePrice,
              currentBid: 0n,
            })),
          });
          firstLot = await pickNextEligiblePendingLot(tx, auctionId);
        }
      }
    }

    if (!firstLot) {
      throw new AppError(
        "Cannot start auction without at least one pending eligible player lot",
        400,
        "NO_PENDING_LOTS"
      );
    }

    const deadlineAt =
      auction.timerSeconds > 0
        ? new Date(Date.now() + auction.timerSeconds * 1000)
        : null;

    await tx.auctionLot.update({
      where: { id: firstLot.id },
      data: {
        status: LotStatus.ACTIVE,
        currentBid: 0n,
        highestBidTeamId: null,
        deadlineAt,
        pausedRemainingMs: null,
      },
    });

    await tx.player.update({
      where: { id: firstLot.playerId },
      data: { status: PlayerStatus.IN_AUCTION },
    });

    await tx.auction.update({
      where: { id: auction.id },
      data: {
        status: AuctionStatus.LIVE,
        currentLotId: firstLot.id,
        startedAt: auction.startedAt ?? new Date(),
      },
    });

    return { lotId: firstLot.id, deadlineAt };
  });

  if (scheduled.deadlineAt) {
    scheduleLotTimer(auctionId, scheduled.lotId, scheduled.deadlineAt);
  } else {
    clearAuctionTimer(auctionId);
  }

  return getLiveAuctionState(leagueId, auctionId);
}

export async function pauseAuction(leagueId: string, auctionId: string) {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM auctions WHERE id = ${auctionId}::uuid AND league_id = ${leagueId}::uuid FOR UPDATE
    `;

    const auction = await tx.auction.findFirst({
      where: { id: auctionId, leagueId },
    });

    if (!auction) {
      throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
    }

    if (auction.status !== AuctionStatus.LIVE) {
      throw new AppError("Only live auctions can be paused", 400, "AUCTION_NOT_LIVE");
    }

    if (auction.currentLotId) {
      const activeLot = await tx.auctionLot.findUnique({
        where: { id: auction.currentLotId },
      });

      if (activeLot && activeLot.status === LotStatus.ACTIVE) {
        const remainingMs = activeLot.deadlineAt
          ? Math.max(0, activeLot.deadlineAt.getTime() - Date.now())
          : auction.timerSeconds > 0
          ? auction.timerSeconds * 1000
          : null;

        await tx.auctionLot.update({
          where: { id: activeLot.id },
          data: {
            pausedRemainingMs: remainingMs,
            deadlineAt: null,
          },
        });
      }
    }

    await tx.auction.update({
      where: { id: auction.id },
      data: { status: AuctionStatus.PAUSED },
    });
  });

  clearAuctionTimer(auctionId);

  return getLiveAuctionState(leagueId, auctionId);
}

export async function resumeAuction(leagueId: string, auctionId: string) {
  const scheduled = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM auctions WHERE id = ${auctionId}::uuid AND league_id = ${leagueId}::uuid FOR UPDATE
    `;

    const auction = await tx.auction.findFirst({
      where: { id: auctionId, leagueId },
    });

    if (!auction) {
      throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
    }

    if (auction.status !== AuctionStatus.PAUSED) {
      throw new AppError("Only paused auctions can be resumed", 400, "AUCTION_NOT_PAUSED");
    }

    let resumedTimer: { lotId: string; deadlineAt: Date } | null = null;

    if (auction.currentLotId) {
      const activeLot = await tx.auctionLot.findUnique({
        where: { id: auction.currentLotId },
      });

      if (activeLot && activeLot.status === LotStatus.ACTIVE) {
        if (auction.timerSeconds > 0) {
          const remainingMs =
            activeLot.pausedRemainingMs && activeLot.pausedRemainingMs > 0
              ? activeLot.pausedRemainingMs
              : auction.timerSeconds * 1000;

          const deadlineAt = new Date(Date.now() + remainingMs);

          await tx.auctionLot.update({
            where: { id: activeLot.id },
            data: {
              deadlineAt,
              pausedRemainingMs: null,
            },
          });

          resumedTimer = { lotId: activeLot.id, deadlineAt };
        } else {
          await tx.auctionLot.update({
            where: { id: activeLot.id },
            data: {
              deadlineAt: null,
              pausedRemainingMs: null,
            },
          });
        }
      }
    }

    await tx.auction.update({
      where: { id: auction.id },
      data: { status: AuctionStatus.LIVE },
    });

    return resumedTimer;
  });

  if (scheduled) {
    scheduleLotTimer(auctionId, scheduled.lotId, scheduled.deadlineAt);
  }

  return getLiveAuctionState(leagueId, auctionId);
}

export async function activateNextLot(leagueId: string, auctionId: string) {
  const scheduled = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM auctions WHERE id = ${auctionId}::uuid AND league_id = ${leagueId}::uuid FOR UPDATE
    `;

    const auction = await tx.auction.findFirst({
      where: { id: auctionId, leagueId },
    });

    if (!auction) {
      throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
    }

    if (auction.status !== AuctionStatus.LIVE) {
      throw new AppError(
        "Auction must be live to activate the next lot",
        400,
        "AUCTION_NOT_LIVE"
      );
    }

    const existingActiveLot = await tx.auctionLot.findFirst({
      where: { auctionId, status: LotStatus.ACTIVE },
      select: { id: true },
    });

    if (existingActiveLot) {
      throw new AppError(
        "Current lot is still active; finalize it before advancing",
        400,
        "ACTIVE_LOT_EXISTS"
      );
    }

    const nextLot = await pickNextEligiblePendingLot(tx, auctionId);

    if (!nextLot) {
      await tx.auction.update({
        where: { id: auction.id },
        data: {
          status: AuctionStatus.COMPLETED,
          currentLotId: null,
          endedAt: new Date(),
        },
      });
      return null;
    }

    const deadlineAt =
      auction.timerSeconds > 0
        ? new Date(Date.now() + auction.timerSeconds * 1000)
        : null;

    await tx.auctionLot.update({
      where: { id: nextLot.id },
      data: {
        status: LotStatus.ACTIVE,
        currentBid: 0n,
        highestBidTeamId: null,
        deadlineAt,
        pausedRemainingMs: null,
      },
    });

    await tx.player.update({
      where: { id: nextLot.playerId },
      data: { status: PlayerStatus.IN_AUCTION },
    });

    await tx.auction.update({
      where: { id: auction.id },
      data: { currentLotId: nextLot.id },
    });

    return { lotId: nextLot.id, deadlineAt };
  });

  if (scheduled?.deadlineAt) {
    scheduleLotTimer(auctionId, scheduled.lotId, scheduled.deadlineAt);
  } else {
    clearAuctionTimer(auctionId);
  }

  return getLiveAuctionState(leagueId, auctionId);
}

export interface BidPlacedResult {
  auctionId: string;
  lotId: string;
  currentBid: number;
  highestBidTeamId: string;
  highestBidTeam: {
    id: string;
    name: string;
    shortName: string | null;
  };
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
    team: {
      id: string;
      name: string;
      shortName: string | null;
    };
    placedByUser: {
      id: string;
      name: string;
      role: UserRole;
    };
  };
}

interface LockedAuctionRow {
  auctionId: string;
  biddingMode: BiddingMode;
  auctionStatus: AuctionStatus;
  currentLotId: string | null;
  bidIncrement: bigint;
  useBidSlabs: boolean;
  maxBidAmount: bigint | null;
  extensionSeconds: number;
  maxSquadSize: number | null;
}

interface LockedLotRow {
  lotId: string;
  lotStatus: LotStatus;
  basePrice: bigint;
  currentBid: bigint;
  highestBidTeamId: string | null;
  deadlineAt: Date | null;
}

interface LockedTeamRow {
  id: string;
  name: string;
  shortName: string | null;
  remainingPurse: bigint;
  squadSize: number;
}

interface InsertedBidRow {
  id: string;
  auctionLotId: string;
  teamId: string;
  amount: bigint;
  placedBy: string;
  createdAt: Date;
  placedByName: string;
  placedByRole: UserRole;
}

async function resolveAndLockBiddingTeam(
  tx: Prisma.TransactionClient,
  params: {
    leagueId: string;
    biddingMode: BiddingMode;
    user: { userId: string; role: UserRole };
    leagueRole?: LeagueRole;
    requestedTeamId?: string;
  }
): Promise<LockedTeamRow> {
  const { leagueId, biddingMode, user, leagueRole, requestedTeamId } = params;

  if (biddingMode === BiddingMode.AUCTIONEER) {
    const canActAsAuctioneer =
      user.role === UserRole.ADMIN ||
      leagueRole === LeagueRole.ADMIN ||
      leagueRole === LeagueRole.AUCTIONEER;

    if (!canActAsAuctioneer) {
      throw new AppError(
        "Only an auctioneer or league admin can submit bids in AUCTIONEER mode",
        403,
        "AUCTIONEER_ONLY"
      );
    }

    if (!requestedTeamId) {
      throw new AppError(
        "teamId is required in AUCTIONEER bidding mode",
        400,
        "TEAM_ID_REQUIRED"
      );
    }

    const teams = await tx.$queryRaw<LockedTeamRow[]>`
      SELECT
        t.id,
        t.name,
        t.short_name AS "shortName",
        t.remaining_purse AS "remainingPurse",
        ((SELECT COUNT(*)::int FROM players p WHERE p.sold_to_team_id = t.id) + CASE WHEN t.captain_id IS NOT NULL THEN 1 ELSE 0 END) AS "squadSize"
      FROM teams t
      WHERE t.id = ${requestedTeamId}::uuid AND t.league_id = ${leagueId}::uuid
      FOR UPDATE OF t
    `;

    if (teams.length === 0) {
      throw new AppError("Team not found in this league", 404, "TEAM_NOT_FOUND");
    }

    return teams[0];
  }

  const ownedTeams = await tx.$queryRaw<LockedTeamRow[]>`
    SELECT
      t.id,
      t.name,
      t.short_name AS "shortName",
      t.remaining_purse AS "remainingPurse",
      ((SELECT COUNT(*)::int FROM players p WHERE p.sold_to_team_id = t.id) + CASE WHEN t.captain_id IS NOT NULL THEN 1 ELSE 0 END) AS "squadSize"
    FROM teams t
    WHERE t.league_id = ${leagueId}::uuid
      AND (
        t.owner_id = ${user.userId}::uuid
        OR EXISTS (
          SELECT 1 FROM team_members tm
          WHERE tm.team_id = t.id AND tm.user_id = ${user.userId}::uuid
        )
      )
    FOR UPDATE OF t
  `;

  if (ownedTeams.length === 0) {
    throw new AppError(
      "Only assigned team owners can place bids in TEAM_OWNER mode",
      403,
      "TEAM_OWNER_REQUIRED"
    );
  }

  if (requestedTeamId) {
    const matched = ownedTeams.find((t) => t.id === requestedTeamId);
    if (!matched) {
      throw new AppError(
        "You can only place bids for your own team",
        403,
        "FORBIDDEN_TEAM"
      );
    }
    return matched;
  }

  if (ownedTeams.length > 1) {
    throw new AppError(
      "Specify teamId because you belong to multiple teams in this league",
      400,
      "TEAM_ID_REQUIRED"
    );
  }

  return ownedTeams[0];
}

export async function placeBid(params: {
  leagueId: string;
  auctionId: string;
  user: { userId: string; role: UserRole };
  leagueRole?: LeagueRole;
  input: PlaceBidInput;
}): Promise<BidPlacedResult> {
  const { leagueId, auctionId, user, leagueRole, input } = params;

  const bidResult = await prisma.$transaction(
    async (tx) => {
      // Round-trip 1a: Lock auction row FOR UPDATE
      const auctionRows = await tx.$queryRaw<LockedAuctionRow[]>`
        SELECT
          a.id AS "auctionId",
          a.bidding_mode AS "biddingMode",
          a.status AS "auctionStatus",
          a.current_lot_id AS "currentLotId",
          a.bid_increment AS "bidIncrement",
          a.use_bid_slabs AS "useBidSlabs",
          a.max_bid_amount AS "maxBidAmount",
          a.extension_seconds AS "extensionSeconds",
          a.max_squad_size AS "maxSquadSize"
        FROM auctions a
        WHERE a.id = ${auctionId}::uuid AND a.league_id = ${leagueId}::uuid
        FOR UPDATE
      `;

      if (auctionRows.length === 0) {
        throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
      }

      const auctionRow = auctionRows[0];

      if (auctionRow.auctionStatus !== AuctionStatus.LIVE) {
        throw new AppError(
          "Bids can only be placed while the auction is live",
          400,
          "AUCTION_NOT_LIVE"
        );
      }

      if (!auctionRow.currentLotId) {
        throw new AppError("No active player lot to bid on", 400, "NO_ACTIVE_LOT");
      }

      if (input.lotId && input.lotId !== auctionRow.currentLotId) {
        throw new AppError("Active player lot has changed", 409, "STALE_LOT");
      }

      // Round-trip 1b: Lock active lot row FOR UPDATE to read latest committed bid under concurrent bids
      const lotRows = await tx.$queryRaw<LockedLotRow[]>`
        SELECT
          al.id AS "lotId",
          al.status AS "lotStatus",
          al.base_price AS "basePrice",
          al.current_bid AS "currentBid",
          al.highest_bid_team_id AS "highestBidTeamId",
          (al.deadline_at AT TIME ZONE 'UTC') AS "deadlineAt"
        FROM auction_lots al
        WHERE al.id = ${auctionRow.currentLotId}::uuid
        FOR UPDATE
      `;

      if (lotRows.length === 0) {
        throw new AppError("No active player lot to bid on", 400, "NO_ACTIVE_LOT");
      }

      const lotRow = lotRows[0];

      if (lotRow.lotStatus !== LotStatus.ACTIVE) {
        throw new AppError("Active lot is not open for bidding", 400, "LOT_NOT_ACTIVE");
      }

      const currentBid = lotRow.currentBid ?? 0n;
      const basePrice = lotRow.basePrice ?? 0n;

      if (
        input.expectedCurrentBid !== undefined &&
        currentBid !== BigInt(input.expectedCurrentBid)
      ) {
        throw new AppError(
          "Current bid changed before your request arrived",
          409,
          "BID_CONFLICT"
        );
      }

      if (lotRow.deadlineAt && lotRow.deadlineAt.getTime() <= Date.now()) {
        throw new AppError(
          "Bidding timer has expired for the current lot",
          400,
          "BID_DEADLINE_EXPIRED"
        );
      }

      // Round-trip 2: Resolve + lock team row FOR UPDATE with squad count
      const team = await resolveAndLockBiddingTeam(tx, {
        leagueId,
        biddingMode: auctionRow.biddingMode,
        user,
        leagueRole,
        requestedTeamId: input.teamId,
      });

      if (lotRow.highestBidTeamId === team.id) {
        throw new AppError(
          "This team already holds the highest bid",
          400,
          "ALREADY_HIGHEST_BIDDER"
        );
      }

      const { minRequiredBid, maxBidCap, isMaxReached } = resolveBidConstraints({
        currentBid,
        basePrice,
        bidIncrement: auctionRow.bidIncrement,
        useBidSlabs: auctionRow.useBidSlabs,
        maxBidAmount: auctionRow.maxBidAmount,
      });

      if (isMaxReached && maxBidCap !== null) {
        throw new AppError(
          `Maximum bid limit of ${maxBidCap.toString()} has been reached`,
          400,
          "MAX_BID_REACHED"
        );
      }

      const bidAmount =
        input.amount !== undefined ? BigInt(input.amount) : minRequiredBid;

      if (maxBidCap !== null && bidAmount > maxBidCap) {
        throw new AppError(
          `Bid cannot exceed maximum bid limit of ${maxBidCap.toString()}`,
          400,
          "MAX_BID_EXCEEDED"
        );
      }

      if (bidAmount < minRequiredBid) {
        throw new AppError(
          `Bid must be at least ${minRequiredBid.toString()}`,
          400,
          "BID_TOO_LOW"
        );
      }

      if (bidAmount > team.remainingPurse) {
        throw new AppError(
          "Bid exceeds team's remaining purse",
          400,
          "INSUFFICIENT_PURSE"
        );
      }

      if (auctionRow.maxSquadSize !== null && team.squadSize >= auctionRow.maxSquadSize) {
        throw new AppError(
          "Team has reached the maximum squad size",
          400,
          "MAX_SQUAD_SIZE_REACHED"
        );
      }

      let nextDeadlineAt = lotRow.deadlineAt;
      let timerExtended = false;

      if (auctionRow.extensionSeconds > 0 && lotRow.deadlineAt) {
        const remainingMs = lotRow.deadlineAt.getTime() - Date.now();
        const extensionMs = auctionRow.extensionSeconds * 1000;
        if (remainingMs < extensionMs) {
          nextDeadlineAt = new Date(Date.now() + extensionMs);
          timerExtended = true;
        }
      }

      // Round-trip 3: Single CTE inserts bid + updates lot atomically
      const nextDeadlineIso = nextDeadlineAt ? nextDeadlineAt.toISOString() : null;
      const inserted = await tx.$queryRaw<InsertedBidRow[]>`
        WITH inserted_bid AS (
          INSERT INTO bids (id, auction_lot_id, team_id, amount, placed_by, created_at)
          VALUES (
            gen_random_uuid(),
            ${lotRow.lotId}::uuid,
            ${team.id}::uuid,
            ${bidAmount}::bigint,
            ${user.userId}::uuid,
            (NOW() AT TIME ZONE 'UTC')
          )
          RETURNING
            id,
            auction_lot_id AS "auctionLotId",
            team_id AS "teamId",
            amount,
            placed_by AS "placedBy",
            (created_at AT TIME ZONE 'UTC') AS "createdAt"
        ),
        updated_lot AS (
          UPDATE auction_lots
          SET current_bid = ${bidAmount}::bigint,
              highest_bid_team_id = ${team.id}::uuid,
              deadline_at = ${nextDeadlineIso}::timestamp,
              updated_at = (NOW() AT TIME ZONE 'UTC')
          WHERE id = ${lotRow.lotId}::uuid
        )
        SELECT
          ib.id,
          ib."auctionLotId",
          ib."teamId",
          ib.amount,
          ib."placedBy",
          ib."createdAt",
          u.name AS "placedByName",
          u.role AS "placedByRole"
        FROM inserted_bid ib
        JOIN users u ON u.id = ib."placedBy"
      `;

      const bidRow = inserted[0];

      return {
        bidRow,
        team,
        lotId: lotRow.lotId,
        bidAmount,
        deadlineAt: nextDeadlineAt,
        timerExtended,
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
      timeout: 15000,
    }
  );

  if (bidResult.timerExtended && bidResult.deadlineAt) {
    scheduleLotTimer(auctionId, bidResult.lotId, bidResult.deadlineAt);
  }

  const teamSummary = {
    id: bidResult.team.id,
    name: bidResult.team.name,
    shortName: bidResult.team.shortName,
  };

  return serializeJson({
    auctionId,
    lotId: bidResult.lotId,
    currentBid: Number(bidResult.bidAmount),
    highestBidTeamId: bidResult.team.id,
    highestBidTeam: teamSummary,
    deadlineAt: bidResult.deadlineAt ? bidResult.deadlineAt.toISOString() : null,
    timerExtended: bidResult.timerExtended,
    serverTime: new Date().toISOString(),
    bid: {
      id: bidResult.bidRow.id,
      auctionLotId: bidResult.bidRow.auctionLotId,
      teamId: bidResult.bidRow.teamId,
      amount: Number(bidResult.bidRow.amount),
      placedBy: bidResult.bidRow.placedBy,
      createdAt: bidResult.bidRow.createdAt.toISOString(),
      team: teamSummary,
      placedByUser: {
        id: bidResult.bidRow.placedBy,
        name: bidResult.bidRow.placedByName,
        role: bidResult.bidRow.placedByRole,
      },
    },
  });
}

export async function listAuctionBids(leagueId: string, auctionId: string) {
  const auction = await prisma.auction.findFirst({
    where: { id: auctionId, leagueId },
    select: { id: true },
  });

  if (!auction) {
    throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
  }

  const bids = await prisma.bid.findMany({
    where: {
      auctionLot: { auctionId },
    },
    include: {
      team: { select: { id: true, name: true, shortName: true } },
      placedByUser: { select: { id: true, name: true, role: true } },
      auctionLot: {
        select: {
          id: true,
          lotNumber: true,
          player: { select: { id: true, name: true, role: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return serializeJson(bids);
}

export interface FinalizeLotResult {
  outcome: "SOLD" | "UNSOLD";
  lotId: string;
  playerId: string;
  winningTeamId: string | null;
  finalPrice: number | null;
  nextLotId: string | null;
  auctionCompleted: boolean;
  state: Awaited<ReturnType<typeof getLiveAuctionState>>;
}

interface LockedFinalizeAuctionRow {
  auctionId: string;
  auctionStatus: AuctionStatus;
  currentLotId: string | null;
  timerSeconds: number;
  maxSquadSize: number | null;
}

interface LockedFinalizeLotRow {
  lotId: string;
  playerId: string;
  lotStatus: LotStatus;
  currentBid: bigint;
  highestBidTeamId: string | null;
  deadlineAt: Date | null;
  playerName: string;
}

interface LockedFinalizeTeamRow {
  id: string;
  remainingPurse: bigint;
  squadSize: number;
}

export async function finalizeCurrentLot(
  leagueId: string,
  auctionId: string,
  options: {
    expectedLotId?: string;
    forceOutcome?: "SOLD" | "UNSOLD";
    autoAdvance?: boolean;
    fromTimer?: boolean;
  } = {}
): Promise<FinalizeLotResult | null> {
  const {
    expectedLotId,
    forceOutcome,
    autoAdvance = true,
    fromTimer = false,
  } = options;

  const txResult = await prisma.$transaction(
    async (tx) => {
      // Round-trip 1: Lock auction row FOR UPDATE so we read the latest committed current_lot_id cleanly
      const auctionRows = await tx.$queryRaw<LockedFinalizeAuctionRow[]>`
        SELECT
          a.id AS "auctionId",
          a.status AS "auctionStatus",
          a.current_lot_id AS "currentLotId",
          a.timer_seconds AS "timerSeconds",
          a.max_squad_size AS "maxSquadSize"
        FROM auctions a
        WHERE a.id = ${auctionId}::uuid AND a.league_id = ${leagueId}::uuid
        FOR UPDATE
      `;

      if (auctionRows.length === 0) {
        if (fromTimer) return null;
        throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
      }

      const auction = auctionRows[0];

      if (auction.auctionStatus !== AuctionStatus.LIVE) {
        if (fromTimer) return null;
        throw new AppError("Auction is not live", 400, "AUCTION_NOT_LIVE");
      }

      if (!auction.currentLotId) {
        if (fromTimer) return null;
        throw new AppError("No active player lot to finalize", 400, "NO_ACTIVE_LOT");
      }

      if (expectedLotId && auction.currentLotId !== expectedLotId) {
        if (fromTimer) return null;
        throw new AppError("Active player lot has changed", 409, "STALE_LOT");
      }

      // Round-trip 2: Lock active lot row + read player name using a fresh snapshot after acquiring auction lock
      const lotRows = await tx.$queryRaw<LockedFinalizeLotRow[]>`
        SELECT
          al.id AS "lotId",
          al.player_id AS "playerId",
          al.status AS "lotStatus",
          al.current_bid AS "currentBid",
          al.highest_bid_team_id AS "highestBidTeamId",
          (al.deadline_at AT TIME ZONE 'UTC') AS "deadlineAt",
          p.name AS "playerName"
        FROM auction_lots al
        INNER JOIN players p ON p.id = al.player_id
        WHERE al.id = ${auction.currentLotId}::uuid
        FOR UPDATE OF al
      `;

      if (lotRows.length === 0) {
        if (fromTimer) return null;
        throw new AppError("Active lot is already finalized", 400, "LOT_NOT_ACTIVE");
      }

      const row = {
        ...auction,
        ...lotRows[0],
      };

      if (row.lotStatus !== LotStatus.ACTIVE) {
        if (fromTimer) return null;
        throw new AppError("Active lot is already finalized", 400, "LOT_NOT_ACTIVE");
      }

      if (fromTimer && (!row.deadlineAt || row.timerSeconds <= 0)) {
        return null;
      }

      if (fromTimer && row.deadlineAt && row.deadlineAt.getTime() > Date.now()) {
        return {
          rescheduleOnly: true as const,
          lotId: row.lotId,
          deadlineAt: row.deadlineAt,
        };
      }

      const currentBid = row.currentBid ?? 0n;
      const hasWinningBid = Boolean(row.highestBidTeamId && currentBid > 0n);

      if (forceOutcome === "SOLD" && !hasWinningBid) {
        throw new AppError(
          "Cannot mark player as SOLD without any valid bid",
          400,
          "NO_BIDS_TO_SELL"
        );
      }

      const outcome: "SOLD" | "UNSOLD" =
        forceOutcome === "UNSOLD"
          ? "UNSOLD"
          : hasWinningBid
          ? "SOLD"
          : "UNSOLD";

      let winningTeamId: string | null = null;
      let finalPrice: bigint | null = null;

      if (outcome === "SOLD" && row.highestBidTeamId) {
        // Round-trip 2: Lock team row + compute squadSize in 1 query
        const teamRows = await tx.$queryRaw<LockedFinalizeTeamRow[]>`
          SELECT
            t.id,
            t.remaining_purse AS "remainingPurse",
            ((SELECT COUNT(*)::int FROM players p WHERE p.sold_to_team_id = t.id) + CASE WHEN t.captain_id IS NOT NULL THEN 1 ELSE 0 END) AS "squadSize"
          FROM teams t
          WHERE t.id = ${row.highestBidTeamId}::uuid
          FOR UPDATE OF t
        `;

        if (teamRows.length === 0) {
          throw new AppError("Winning team not found", 404, "TEAM_NOT_FOUND");
        }

        const team = teamRows[0];

        if (team.remainingPurse < currentBid) {
          throw new AppError(
            "Winning team no longer has sufficient purse",
            400,
            "INSUFFICIENT_PURSE"
          );
        }

        if (row.maxSquadSize !== null && team.squadSize >= row.maxSquadSize) {
          throw new AppError(
            "Winning team has reached maximum squad size",
            400,
            "MAX_SQUAD_SIZE_REACHED"
          );
        }

        const txDescription = `Acquired ${row.playerName ?? "Player"}`;

        // Round-trip 3 (SOLD): Single atomic CTE updates team purse, logs transaction, marks lot SOLD & player SOLD
        await tx.$executeRaw`
          WITH
            debited_team AS (
              UPDATE teams
              SET remaining_purse = remaining_purse - ${currentBid}::bigint,
                  updated_at = (NOW() AT TIME ZONE 'UTC')
              WHERE id = ${team.id}::uuid
            ),
            logged_tx AS (
              INSERT INTO team_transactions (id, team_id, auction_lot_id, amount, transaction_type, description, created_at)
              VALUES (
                gen_random_uuid(),
                ${team.id}::uuid,
                ${row.lotId}::uuid,
                ${currentBid}::bigint,
                'PLAYER_PURCHASE'::"TransactionType",
                ${txDescription},
                (NOW() AT TIME ZONE 'UTC')
              )
            ),
            finalized_lot AS (
              UPDATE auction_lots
              SET status = 'SOLD'::"LotStatus",
                  winning_team_id = ${team.id}::uuid,
                  final_price = ${currentBid}::bigint,
                  deadline_at = NULL,
                  paused_remaining_ms = NULL,
                  updated_at = (NOW() AT TIME ZONE 'UTC')
              WHERE id = ${row.lotId}::uuid
            )
          UPDATE players
          SET status = 'SOLD'::"PlayerStatus",
              sold_price = ${currentBid}::bigint,
              sold_to_team_id = ${team.id}::uuid,
              updated_at = (NOW() AT TIME ZONE 'UTC')
          WHERE id = ${row.playerId}::uuid
        `;

        winningTeamId = team.id;
        finalPrice = currentBid;
      } else {
        // Round-trip 3 (UNSOLD): Single atomic CTE marks lot UNSOLD & player UNSOLD
        await tx.$executeRaw`
          WITH finalized_lot AS (
            UPDATE auction_lots
            SET status = 'UNSOLD'::"LotStatus",
                winning_team_id = NULL,
                final_price = NULL,
                deadline_at = NULL,
                paused_remaining_ms = NULL,
                updated_at = (NOW() AT TIME ZONE 'UTC')
            WHERE id = ${row.lotId}::uuid
          )
          UPDATE players
          SET status = 'UNSOLD'::"PlayerStatus",
              sold_price = NULL,
              sold_to_team_id = NULL,
              updated_at = (NOW() AT TIME ZONE 'UTC')
          WHERE id = ${row.playerId}::uuid
        `;
      }

      let nextLotId: string | null = null;
      let nextDeadlineAt: Date | null = null;
      let auctionCompleted = false;

      if (autoAdvance) {
        const nextLot = await pickNextEligiblePendingLot(tx, auctionId);

        if (nextLot) {
          nextLotId = nextLot.id;
          nextDeadlineAt =
            row.timerSeconds > 0
              ? new Date(Date.now() + row.timerSeconds * 1000)
              : null;
          const nextDeadlineIso = nextDeadlineAt ? nextDeadlineAt.toISOString() : null;

          // Single atomic CTE activates next lot, sets player IN_AUCTION, and updates auction.current_lot_id
          await tx.$executeRaw`
            WITH
              activated_lot AS (
                UPDATE auction_lots
                SET status = 'ACTIVE'::"LotStatus",
                    current_bid = 0,
                    highest_bid_team_id = NULL,
                    deadline_at = ${nextDeadlineIso}::timestamp,
                    paused_remaining_ms = NULL,
                    updated_at = (NOW() AT TIME ZONE 'UTC')
                WHERE id = ${nextLot.id}::uuid
              ),
              activated_player AS (
                UPDATE players
                SET status = 'IN_AUCTION'::"PlayerStatus",
                    updated_at = (NOW() AT TIME ZONE 'UTC')
                WHERE id = ${nextLot.playerId}::uuid
              )
            UPDATE auctions
            SET current_lot_id = ${nextLot.id}::uuid,
                updated_at = (NOW() AT TIME ZONE 'UTC')
            WHERE id = ${row.auctionId}::uuid
          `;
        } else {
          auctionCompleted = true;
          await tx.auction.update({
            where: { id: row.auctionId },
            data: {
              status: AuctionStatus.COMPLETED,
              currentLotId: null,
              endedAt: new Date(),
            },
          });
        }
      } else {
        await tx.auction.update({
          where: { id: row.auctionId },
          data: { currentLotId: null },
        });
      }

      return {
        rescheduleOnly: false as const,
        outcome,
        lotId: row.lotId,
        playerId: row.playerId,
        winningTeamId,
        finalPrice: finalPrice !== null ? Number(finalPrice) : null,
        nextLotId,
        nextDeadlineAt,
        auctionCompleted,
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
      timeout: 15000,
    }
  );

  if (!txResult) {
    return null;
  }

  if (txResult.rescheduleOnly) {
    scheduleLotTimer(auctionId, txResult.lotId, txResult.deadlineAt);
    return null;
  }

  if (txResult.nextLotId && txResult.nextDeadlineAt) {
    scheduleLotTimer(auctionId, txResult.nextLotId, txResult.nextDeadlineAt);
  } else {
    clearAuctionTimer(auctionId);
  }

  const state = await getLiveAuctionState(leagueId, auctionId);

  return {
    outcome: txResult.outcome,
    lotId: txResult.lotId,
    playerId: txResult.playerId,
    winningTeamId: txResult.winningTeamId,
    finalPrice: txResult.finalPrice,
    nextLotId: txResult.nextLotId,
    auctionCompleted: txResult.auctionCompleted,
    state,
  };
}

export async function reauctionUnsoldPlayers(
  leagueId: string,
  auctionId: string,
  playerIds?: string[]
) {
  const createdLots = await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM auctions WHERE id = ${auctionId}::uuid AND league_id = ${leagueId}::uuid FOR UPDATE
      `;

      const auction = await tx.auction.findFirst({
        where: { id: auctionId, leagueId },
      });

      if (!auction) {
        throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
      }

      const activeOrPending = await tx.auctionLot.findMany({
        where: {
          auctionId,
          status: { in: [LotStatus.PENDING, LotStatus.ACTIVE] },
        },
        select: { playerId: true },
      });
      const busyPlayerIds = new Set(activeOrPending.map((l) => l.playerId));

      const foundUnsold = await tx.player.findMany({
        where: {
          leagueId,
          status: PlayerStatus.UNSOLD,
          captainOfTeam: { is: null },
          ...(playerIds ? { id: { in: playerIds } } : {}),
          id: { notIn: Array.from(busyPlayerIds) },
        },
      });
      const unsoldPlayers = shufflePlayersCrypto(foundUnsold);

      if (unsoldPlayers.length === 0) {
        throw new AppError(
          "No eligible unsold players found to re-auction",
          400,
          "NO_UNSOLD_PLAYERS"
        );
      }

      const maxAgg = await tx.auctionLot.aggregate({
        where: { auctionId },
        _max: { lotNumber: true },
      });
      let nextLotNumber = (maxAgg._max.lotNumber ?? 0) + 1;
      const lotNumbers = unsoldPlayers.map(() => nextLotNumber++);

      await tx.player.updateMany({
        where: { id: { in: unsoldPlayers.map((p) => p.id) } },
        data: { status: PlayerStatus.AVAILABLE },
      });

      await tx.auctionLot.createMany({
        data: unsoldPlayers.map((player, index) => ({
          auctionId,
          playerId: player.id,
          lotNumber: lotNumbers[index],
          status: LotStatus.PENDING,
          basePrice: player.basePrice,
          currentBid: 0n,
        })),
      });

      if (auction.status === AuctionStatus.COMPLETED) {
        await tx.auction.update({
          where: { id: auction.id },
          data: {
            status: AuctionStatus.PAUSED,
            endedAt: null,
          },
        });
      }

      return tx.auctionLot.findMany({
        where: {
          auctionId,
          lotNumber: { in: lotNumbers },
        },
        include: liveLotInclude,
        orderBy: { lotNumber: "asc" },
      });
    },
    { timeout: 15000 }
  );

  const state = await getLiveAuctionState(leagueId, auctionId);

  return serializeJson({
    requeuedCount: createdLots.length,
    lots: createdLots,
    ...state,
  });
}

export async function overrideCurrentLotBid(params: {
  leagueId: string;
  auctionId: string;
  userId: string;
  input: OverrideBidInput;
}) {
  const { leagueId, auctionId, userId, input } = params;

  const overrideResult = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM auctions WHERE id = ${auctionId}::uuid AND league_id = ${leagueId}::uuid FOR UPDATE
    `;

    const auction = await tx.auction.findFirst({
      where: { id: auctionId, leagueId },
    });

    if (!auction) {
      throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
    }

    if (
      auction.status !== AuctionStatus.LIVE &&
      auction.status !== AuctionStatus.PAUSED
    ) {
      throw new AppError(
        "Current lot bids can only be adjusted while the auction is LIVE or PAUSED",
        400,
        "AUCTION_NOT_ACTIVE"
      );
    }

    if (!auction.currentLotId) {
      throw new AppError("No active player lot to adjust", 400, "NO_ACTIVE_LOT");
    }

    if (input.lotId && input.lotId !== auction.currentLotId) {
      throw new AppError("Active player lot has changed", 409, "STALE_LOT");
    }

    await tx.$queryRaw`
      SELECT id FROM auction_lots WHERE id = ${auction.currentLotId}::uuid FOR UPDATE
    `;

    const lot = await tx.auctionLot.findUnique({
      where: { id: auction.currentLotId },
    });

    if (!lot || lot.status !== LotStatus.ACTIVE) {
      throw new AppError("Active lot is not open for bidding", 400, "LOT_NOT_ACTIVE");
    }

    let nextDeadlineAt = lot.deadlineAt;
    if (
      auction.status === AuctionStatus.LIVE &&
      auction.extensionSeconds > 0 &&
      lot.deadlineAt
    ) {
      const remainingMs = lot.deadlineAt.getTime() - Date.now();
      const extensionMs = auction.extensionSeconds * 1000;
      if (remainingMs < extensionMs) {
        nextDeadlineAt = new Date(Date.now() + extensionMs);
      }
    }

    if (input.teamId === null) {
      await tx.bid.deleteMany({
        where: { auctionLotId: lot.id },
      });

      await tx.auctionLot.update({
        where: { id: lot.id },
        data: {
          currentBid: 0n,
          highestBidTeamId: null,
          deadlineAt: nextDeadlineAt,
        },
      });
    } else {
      await tx.$queryRaw`
        SELECT id FROM teams WHERE id = ${input.teamId}::uuid AND league_id = ${leagueId}::uuid FOR UPDATE
      `;

      const team = await tx.team.findFirst({
        where: { id: input.teamId, leagueId },
      });

      if (!team) {
        throw new AppError("Team not found in this league", 404, "TEAM_NOT_FOUND");
      }

      const overrideAmount = BigInt(input.amount);
      const effectiveMaxCap = auction.useBidSlabs
        ? auction.maxBidAmount ?? DEFAULT_SLAB_MAX_BID_AMOUNT
        : auction.maxBidAmount;
      if (effectiveMaxCap !== null && overrideAmount > effectiveMaxCap) {
        throw new AppError(
          `Manual bid cannot exceed maximum bid limit of ${effectiveMaxCap.toString()}`,
          400,
          "MAX_BID_EXCEEDED"
        );
      }

      if (overrideAmount > team.remainingPurse) {
        throw new AppError(
          "Manual bid exceeds the selected team's remaining purse",
          400,
          "INSUFFICIENT_PURSE"
        );
      }

      if (auction.maxSquadSize !== null) {
        const currentSquadSize =
          (await tx.player.count({
            where: { soldToTeamId: team.id },
          })) + (team.captainId ? 1 : 0);
        if (currentSquadSize >= auction.maxSquadSize) {
          throw new AppError(
            "Selected team has reached the maximum squad size",
            400,
            "MAX_SQUAD_SIZE_REACHED"
          );
        }
      }

      await tx.bid.create({
        data: {
          auctionLotId: lot.id,
          teamId: team.id,
          amount: overrideAmount,
          placedBy: userId,
        },
      });

      await tx.auctionLot.update({
        where: { id: lot.id },
        data: {
          currentBid: overrideAmount,
          highestBidTeamId: team.id,
          deadlineAt: nextDeadlineAt,
        },
      });
    }

    return {
      lotId: lot.id,
      deadlineAt: nextDeadlineAt,
      isLive: auction.status === AuctionStatus.LIVE,
    };
  });

  if (overrideResult.isLive && overrideResult.deadlineAt) {
    scheduleLotTimer(auctionId, overrideResult.lotId, overrideResult.deadlineAt);
  }

  return getLiveAuctionState(leagueId, auctionId);
}

export async function undoLastBid(params: {
  leagueId: string;
  auctionId: string;
  lotId?: string;
}) {
  const { leagueId, auctionId, lotId } = params;

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM auctions WHERE id = ${auctionId}::uuid AND league_id = ${leagueId}::uuid FOR UPDATE
    `;

    const auction = await tx.auction.findFirst({
      where: { id: auctionId, leagueId },
    });

    if (!auction) {
      throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
    }

    if (
      auction.status !== AuctionStatus.LIVE &&
      auction.status !== AuctionStatus.PAUSED
    ) {
      throw new AppError(
        "Bids can only be undone while the auction is LIVE or PAUSED",
        400,
        "AUCTION_NOT_ACTIVE"
      );
    }

    if (!auction.currentLotId) {
      throw new AppError("No active player lot", 400, "NO_ACTIVE_LOT");
    }

    if (lotId && lotId !== auction.currentLotId) {
      throw new AppError("Active player lot has changed", 409, "STALE_LOT");
    }

    await tx.$queryRaw`
      SELECT id FROM auction_lots WHERE id = ${auction.currentLotId}::uuid FOR UPDATE
    `;

    const lot = await tx.auctionLot.findUnique({
      where: { id: auction.currentLotId },
    });

    if (!lot || lot.status !== LotStatus.ACTIVE) {
      throw new AppError("Active lot is not open for bidding", 400, "LOT_NOT_ACTIVE");
    }

    const latestBid = await tx.bid.findFirst({
      where: { auctionLotId: lot.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    if (!latestBid && lot.currentBid === 0n && !lot.highestBidTeamId) {
      throw new AppError(
        "No bids to undo on the current lot",
        400,
        "NO_BIDS_TO_UNDO"
      );
    }

    if (latestBid) {
      await tx.bid.delete({
        where: { id: latestBid.id },
      });
    }

    const previousBid = await tx.bid.findFirst({
      where: { auctionLotId: lot.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    await tx.auctionLot.update({
      where: { id: lot.id },
      data: {
        currentBid: previousBid?.amount ?? 0n,
        highestBidTeamId: previousBid?.teamId ?? null,
      },
    });
  });

  return getLiveAuctionState(leagueId, auctionId);
}

export async function resetAuction(leagueId: string, auctionId: string) {
  clearAuctionTimer(auctionId);

  await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM auctions WHERE id = ${auctionId}::uuid AND league_id = ${leagueId}::uuid FOR UPDATE
      `;

      const auction = await tx.auction.findFirst({
        where: { id: auctionId, leagueId },
      });

      if (!auction) {
        throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
      }

      await tx.$queryRaw`
        SELECT id FROM teams WHERE league_id = ${leagueId}::uuid FOR UPDATE
      `;

      const lots = await tx.auctionLot.findMany({
        where: { auctionId },
        select: { id: true, playerId: true },
      });

      const lotIds = lots.map((l) => l.id);
      const playerIds = lots.map((l) => l.playerId);

      if (lotIds.length > 0) {
        await tx.bid.deleteMany({
          where: { auctionLotId: { in: lotIds } },
        });

        await tx.teamTransaction.deleteMany({
          where: { auctionLotId: { in: lotIds } },
        });

        await tx.auctionLot.updateMany({
          where: { auctionId },
          data: {
            status: LotStatus.PENDING,
            currentBid: 0n,
            highestBidTeamId: null,
            winningTeamId: null,
            finalPrice: null,
            deadlineAt: null,
            pausedRemainingMs: null,
          },
        });
      }

      if (playerIds.length > 0) {
        await tx.player.updateMany({
          where: { id: { in: playerIds } },
          data: {
            status: PlayerStatus.AVAILABLE,
            soldPrice: null,
            soldToTeamId: null,
          },
        });
      }

      await tx.auction.update({
        where: { id: auction.id },
        data: {
          status: AuctionStatus.DRAFT,
          currentLotId: null,
          startedAt: null,
          endedAt: null,
        },
      });

      // Reset team purses accurately (initialPurse minus any remaining purchases outside this auction)
      await tx.$executeRaw`
        UPDATE teams t
        SET remaining_purse = GREATEST(
          0,
          t.initial_purse - COALESCE((
            SELECT SUM(tt.amount)
            FROM team_transactions tt
            WHERE tt.team_id = t.id
              AND tt.transaction_type = 'PLAYER_PURCHASE'
          ), 0)
        ),
        updated_at = (NOW() AT TIME ZONE 'UTC')
        WHERE t.league_id = ${leagueId}::uuid
      `;
    },
    { timeout: 15000 }
  );

  clearAuctionTimer(auctionId);
  return getLiveAuctionState(leagueId, auctionId);
}

export async function completeAuction(leagueId: string, auctionId: string) {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM auctions WHERE id = ${auctionId}::uuid AND league_id = ${leagueId}::uuid FOR UPDATE
    `;

    const auction = await tx.auction.findFirst({
      where: { id: auctionId, leagueId },
    });

    if (!auction) {
      throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
    }

    if (auction.currentLotId) {
      await tx.$queryRaw`
        SELECT id FROM auction_lots WHERE id = ${auction.currentLotId}::uuid FOR UPDATE
      `;

      const current = await tx.auctionLot.findUnique({
        where: { id: auction.currentLotId },
        select: {
          id: true,
          playerId: true,
          status: true,
          currentBid: true,
          highestBidTeamId: true,
        },
      });

      if (current?.status === LotStatus.ACTIVE) {
        if (current.highestBidTeamId && current.currentBid > 0n) {
          throw new AppError(
            "Current player lot has an active bid; confirm SOLD or mark UNSOLD before ending the auction",
            400,
            "ACTIVE_LOT_EXISTS"
          );
        }

        // Return unbid active lot back to PENDING/AVAILABLE when ending early
        await tx.auctionLot.update({
          where: { id: current.id },
          data: {
            status: LotStatus.PENDING,
            deadlineAt: null,
            pausedRemainingMs: null,
          },
        });

        await tx.player.update({
          where: { id: current.playerId },
          data: { status: PlayerStatus.AVAILABLE },
        });
      }
    }

    await tx.auction.update({
      where: { id: auction.id },
      data: {
        status: AuctionStatus.COMPLETED,
        currentLotId: null,
        endedAt: auction.endedAt ?? new Date(),
      },
    });
  });

  clearAuctionTimer(auctionId);

  return getLiveAuctionState(leagueId, auctionId);
}

let onTimerFinalizedCallback:
  | ((leagueId: string, auctionId: string, result: FinalizeLotResult) => void)
  | null = null;

export function registerTimerFinalizedListener(
  listener: (leagueId: string, auctionId: string, result: FinalizeLotResult) => void
): void {
  onTimerFinalizedCallback = listener;
}

registerTimerExpirationHandler(async (auctionId, lotId) => {
  const auction = await prisma.auction.findUnique({
    where: { id: auctionId },
    select: { leagueId: true },
  });

  if (!auction) return;

  const result = await finalizeCurrentLot(auction.leagueId, auctionId, {
    expectedLotId: lotId,
    fromTimer: true,
    autoAdvance: true,
  });

  if (result && onTimerFinalizedCallback) {
    onTimerFinalizedCallback(auction.leagueId, auctionId, result);
  }
});
