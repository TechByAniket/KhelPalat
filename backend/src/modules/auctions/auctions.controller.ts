import { NextFunction, Request, Response } from 'express';
import * as auctionsService from './auctions.service';

export async function getPrimaryAuction(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await auctionsService.getPrimaryAuction(req.params.leagueId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateSettings(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await auctionsService.updateAuctionSettings(
      req.params.leagueId,
      req.params.auctionId,
      req.body
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function generateLots(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await auctionsService.generateAuctionLots(
      req.params.leagueId,
      req.params.auctionId,
      req.body.strategy
    );
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function reorderLots(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await auctionsService.reorderPendingLots(
      req.params.leagueId,
      req.params.auctionId,
      req.body.orderedLotIds
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function reopenUnsold(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await auctionsService.reopenUnsoldPlayers(
      req.params.leagueId,
      req.params.auctionId,
      req.body.playerIds
    );
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}
