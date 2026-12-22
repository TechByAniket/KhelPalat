import { NextFunction, Request, Response } from "express";
import { bulkCreatePlayers, createPlayer } from "./players.service";
import { BulkCreatePlayersInput, CreatePlayerInput } from "./players.validation";

export async function createPlayerHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const player = await createPlayer(leagueId, req.body as CreatePlayerInput);
    res.status(201).json({
      success: true,
      data: { player },
    });
  } catch (err) {
    next(err);
  }
}

export async function bulkCreatePlayersHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const body = req.body as BulkCreatePlayersInput;
    const result = await bulkCreatePlayers(leagueId, body.players);
    res.status(201).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}
