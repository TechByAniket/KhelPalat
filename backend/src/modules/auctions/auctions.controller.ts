import { NextFunction, Request, Response } from "express";
import { AuctionStatus } from "@prisma/client";
import {
  broadcastAuctionCompleted,
  broadcastAuctionPaused,
  broadcastAuctionResumed,
  broadcastAuctionStarted,
  broadcastAuctionStateSynced,
  broadcastBidPlaced,
  broadcastLotFinalized,
  broadcastNextLot,
} from "../../sockets/auctionEvents";
import { AppError } from "../../utils/errors";
import {
  activateNextLot,
  completeAuction,
  finalizeCurrentLot,
  getLiveAuctionState,
  listAuctionBids,
  overrideCurrentLotBid,
  pauseAuction,
  placeBid,
  reauctionUnsoldPlayers,
  resetAuction,
  resumeAuction,
  startAuction,
  undoLastBid,
} from "./auctionEngine.service";
import {
  addPlayersToAuction,
  createAuction,
  deleteAuction,
  generateRandomizedAuctionOrder,
  getAuctionById,
  listAuctionLots,
  listLeagueAuctions,
  removeAuctionLot,
  reorderAuctionLots,
  updateAuctionConfig,
} from "./auctions.service";
import {
  AddAuctionLotsInput,
  CreateAuctionInput,
  FinalizeLotInput,
  OverrideBidInput,
  PlaceBidInput,
  ReauctionInput,
  ReorderLotsInput,
  UndoBidInput,
  UpdateAuctionInput,
} from "./auctions.validation";

export async function createAuctionHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const auction = await createAuction(leagueId, req.body as CreateAuctionInput);
    res.status(201).json({
      success: true,
      data: { auction },
    });
  } catch (err) {
    next(err);
  }
}

export async function listLeagueAuctionsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const auctions = await listLeagueAuctions(leagueId);
    res.status(200).json({
      success: true,
      data: { auctions },
    });
  } catch (err) {
    next(err);
  }
}

export async function getAuctionByIdHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const auctionId = String(req.params.auctionId);
    const auction = await getAuctionById(leagueId, auctionId);
    res.status(200).json({
      success: true,
      data: { auction },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateAuctionConfigHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const auctionId = String(req.params.auctionId);
    const auction = await updateAuctionConfig(
      leagueId,
      auctionId,
      req.body as UpdateAuctionInput
    );
    if (
      auction.status === AuctionStatus.LIVE ||
      auction.status === AuctionStatus.PAUSED
    ) {
      const state = await getLiveAuctionState(leagueId, auctionId);
      broadcastAuctionStateSynced(auctionId, state);
    }
    res.status(200).json({
      success: true,
      data: { auction },
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteAuctionHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const auctionId = String(req.params.auctionId);
    await deleteAuction(leagueId, auctionId);
    res.status(200).json({
      success: true,
      message: "Auction deleted successfully",
    });
  } catch (err) {
    next(err);
  }
}

export async function listAuctionLotsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const auctionId = String(req.params.auctionId);
    const lots = await listAuctionLots(leagueId, auctionId);
    res.status(200).json({
      success: true,
      data: { lots },
    });
  } catch (err) {
    next(err);
  }
}

export async function addPlayersToAuctionHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const auctionId = String(req.params.auctionId);
    const lots = await addPlayersToAuction(
      leagueId,
      auctionId,
      req.body as AddAuctionLotsInput
    );
    res.status(201).json({
      success: true,
      data: { lots, count: lots.length },
    });
  } catch (err) {
    next(err);
  }
}

export async function reorderAuctionLotsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const auctionId = String(req.params.auctionId);
    const body = req.body as ReorderLotsInput;
    const lots = await reorderAuctionLots(leagueId, auctionId, body.lotIds);
    res.status(200).json({
      success: true,
      data: { lots },
    });
  } catch (err) {
    next(err);
  }
}

export async function removeAuctionLotHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const auctionId = String(req.params.auctionId);
    const lotId = String(req.params.lotId);
    await removeAuctionLot(leagueId, auctionId, lotId);
    res.status(200).json({
      success: true,
      message: "Auction lot removed from queue",
    });
  } catch (err) {
    next(err);
  }
}

export async function generateAuctionOrderHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const auctionId = String(req.params.auctionId);
    const result = await generateRandomizedAuctionOrder(leagueId, auctionId);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function getLiveAuctionStateHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const auctionId = String(req.params.auctionId);
    const state = await getLiveAuctionState(leagueId, auctionId);
    res.status(200).json({
      success: true,
      data: state,
    });
  } catch (err) {
    next(err);
  }
}

export async function startAuctionHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const auctionId = String(req.params.auctionId);
    const state = await startAuction(leagueId, auctionId);
    broadcastAuctionStarted(auctionId, state);
    res.status(200).json({
      success: true,
      data: state,
    });
  } catch (err) {
    next(err);
  }
}

export async function pauseAuctionHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const auctionId = String(req.params.auctionId);
    const state = await pauseAuction(leagueId, auctionId);
    broadcastAuctionPaused(auctionId, state);
    res.status(200).json({
      success: true,
      data: state,
    });
  } catch (err) {
    next(err);
  }
}

export async function resumeAuctionHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const auctionId = String(req.params.auctionId);
    const state = await resumeAuction(leagueId, auctionId);
    broadcastAuctionResumed(auctionId, state);
    res.status(200).json({
      success: true,
      data: state,
    });
  } catch (err) {
    next(err);
  }
}

export async function activateNextLotHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const auctionId = String(req.params.auctionId);
    const state = await activateNextLot(leagueId, auctionId);
    broadcastNextLot(auctionId, state);
    res.status(200).json({
      success: true,
      data: state,
    });
  } catch (err) {
    next(err);
  }
}

export async function placeBidHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }
    const leagueId = String(req.params.leagueId);
    const auctionId = String(req.params.auctionId);
    const result = await placeBid({
      leagueId,
      auctionId,
      user: req.user,
      leagueRole: req.leagueRole,
      input: req.body as PlaceBidInput,
    });
    broadcastBidPlaced(auctionId, result);
    res.status(201).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function listAuctionBidsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const auctionId = String(req.params.auctionId);
    const bids = await listAuctionBids(leagueId, auctionId);
    res.status(200).json({
      success: true,
      data: { bids },
    });
  } catch (err) {
    next(err);
  }
}

export async function finalizeLotHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const auctionId = String(req.params.auctionId);
    const body = req.body as FinalizeLotInput;
    const result = await finalizeCurrentLot(leagueId, auctionId, {
      expectedLotId: body.lotId,
      autoAdvance: body.autoAdvance,
    });
    if (result) {
      broadcastLotFinalized(auctionId, result);
    }
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function markLotSoldHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const auctionId = String(req.params.auctionId);
    const body = req.body as FinalizeLotInput;
    const result = await finalizeCurrentLot(leagueId, auctionId, {
      expectedLotId: body.lotId,
      forceOutcome: "SOLD",
      autoAdvance: body.autoAdvance,
    });
    if (result) {
      broadcastLotFinalized(auctionId, result);
    }
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function markLotUnsoldHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const auctionId = String(req.params.auctionId);
    const body = req.body as FinalizeLotInput;
    const result = await finalizeCurrentLot(leagueId, auctionId, {
      expectedLotId: body.lotId,
      forceOutcome: "UNSOLD",
      autoAdvance: body.autoAdvance,
    });
    if (result) {
      broadcastLotFinalized(auctionId, result);
    }
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function reauctionUnsoldHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const auctionId = String(req.params.auctionId);
    const body = req.body as ReauctionInput;
    const result = await reauctionUnsoldPlayers(leagueId, auctionId, body.playerIds);
    res.status(201).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function completeAuctionHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const auctionId = String(req.params.auctionId);
    const state = await completeAuction(leagueId, auctionId);
    broadcastAuctionCompleted(auctionId, state);
    res.status(200).json({
      success: true,
      data: state,
    });
  } catch (err) {
    next(err);
  }
}

export async function overrideBidHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }
    const leagueId = String(req.params.leagueId);
    const auctionId = String(req.params.auctionId);
    const state = await overrideCurrentLotBid({
      leagueId,
      auctionId,
      userId: req.user.userId,
      input: req.body as OverrideBidInput,
    });
    broadcastAuctionStateSynced(auctionId, state);
    res.status(200).json({
      success: true,
      data: state,
    });
  } catch (err) {
    next(err);
  }
}

export async function undoBidHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const auctionId = String(req.params.auctionId);
    const body = (req.body ?? {}) as UndoBidInput;
    const state = await undoLastBid({
      leagueId,
      auctionId,
      lotId: body.lotId,
    });
    broadcastAuctionStateSynced(auctionId, state);
    res.status(200).json({
      success: true,
      data: state,
    });
  } catch (err) {
    next(err);
  }
}

export async function resetAuctionHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const auctionId = String(req.params.auctionId);
    const state = await resetAuction(leagueId, auctionId);
    broadcastAuctionStateSynced(auctionId, state);
    res.status(200).json({
      success: true,
      data: state,
    });
  } catch (err) {
    next(err);
  }
}
