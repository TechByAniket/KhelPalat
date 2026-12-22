import { NextFunction, Request, Response } from "express";
import { createTeam, deleteTeam, updateTeam } from "./teams.service";
import { CreateTeamInput, UpdateTeamInput } from "./teams.validation";

export async function createTeamHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const team = await createTeam(leagueId, req.body as CreateTeamInput);
    res.status(201).json({
      success: true,
      data: { team },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateTeamHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const teamId = String(req.params.teamId);
    const team = await updateTeam(leagueId, teamId, req.body as UpdateTeamInput);
    res.status(200).json({
      success: true,
      data: { team },
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteTeamHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const teamId = String(req.params.teamId);
    await deleteTeam(leagueId, teamId);
    res.status(200).json({
      success: true,
      message: "Team deleted successfully",
    });
  } catch (err) {
    next(err);
  }
}
