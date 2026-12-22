import { NextFunction, Request, Response } from "express";
import { AppError } from "../../utils/errors";
import {
  createLeague,
  deleteLeague,
  getLeagueById,
  listLeagues,
  updateLeague,
} from "./leagues.service";
import {
  CreateLeagueInput,
  ListLeaguesQuery,
  UpdateLeagueInput,
} from "./leagues.validation";

export async function createLeagueHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const league = await createLeague(req.user.userId, req.body as CreateLeagueInput);
    res.status(201).json({
      success: true,
      data: { league },
    });
  } catch (err) {
    next(err);
  }
}

export async function listLeaguesHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const leagues = await listLeagues(req.user, req.query as ListLeaguesQuery);
    res.status(200).json({
      success: true,
      data: { leagues },
    });
  } catch (err) {
    next(err);
  }
}

export async function getLeagueByIdHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const league = await getLeagueById(leagueId);
    res.status(200).json({
      success: true,
      data: { league },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateLeagueHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const league = await updateLeague(leagueId, req.body as UpdateLeagueInput);
    res.status(200).json({
      success: true,
      data: { league },
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteLeagueHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    await deleteLeague(leagueId);
    res.status(200).json({
      success: true,
      message: "League deleted successfully",
    });
  } catch (err) {
    next(err);
  }
}
