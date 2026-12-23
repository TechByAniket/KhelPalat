import { NextFunction, Request, Response } from "express";
import { uploadPlayerPhotoToSupabase } from "../../utils/supabaseStorage";
import {
  bulkCreatePlayers,
  createPlayer,
  deletePlayer,
  getPlayerById,
  listPlayers,
  updatePlayer,
} from "./players.service";
import {
  BulkCreatePlayersInput,
  CreatePlayerInput,
  ListPlayersQuery,
  UpdatePlayerInput,
  UploadPlayerPhotoInput,
} from "./players.validation";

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

export async function listPlayersHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const result = await listPlayers(leagueId, req.query as ListPlayersQuery);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function getPlayerByIdHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const playerId = String(req.params.playerId);
    const player = await getPlayerById(leagueId, playerId);
    res.status(200).json({
      success: true,
      data: { player },
    });
  } catch (err) {
    next(err);
  }
}

export async function updatePlayerHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const playerId = String(req.params.playerId);
    const player = await updatePlayer(
      leagueId,
      playerId,
      req.body as UpdatePlayerInput
    );
    res.status(200).json({
      success: true,
      data: { player },
    });
  } catch (err) {
    next(err);
  }
}

export async function deletePlayerHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const playerId = String(req.params.playerId);
    await deletePlayer(leagueId, playerId);
    res.status(200).json({
      success: true,
      message: "Player deleted successfully",
    });
  } catch (err) {
    next(err);
  }
}

export async function uploadPlayerPhotoHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const body = req.body as UploadPlayerPhotoInput;
    const result = await uploadPlayerPhotoToSupabase({
      leagueId,
      fileName: body.fileName,
      contentType: body.contentType,
      dataUrl: body.dataUrl,
    });
    res.status(201).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}
