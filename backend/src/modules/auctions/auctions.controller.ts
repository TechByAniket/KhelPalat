import { NextFunction, Request, Response } from "express";
import {
  createAuction,
  deleteAuction,
  getAuctionById,
  listLeagueAuctions,
  updateAuctionConfig,
} from "./auctions.service";
import { CreateAuctionInput, UpdateAuctionInput } from "./auctions.validation";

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
