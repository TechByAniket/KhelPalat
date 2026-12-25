import { NextFunction, Request, Response } from "express";
import { AppError } from "../../utils/errors";
import {
  uploadImageToSupabase,
  type UploadImageInput,
} from "../../utils/supabaseStorage";
import {
  assignTeamCaptain,
  createTeam,
  deleteTeam,
  getMyTeams,
  getTeamDetails,
  listLeagueTeams,
  updateTeam,
} from "./teams.service";
import {
  AssignCaptainInput,
  CreateTeamInput,
  UpdateTeamInput,
} from "./teams.validation";

export async function uploadTeamLogoHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const body = req.body as UploadImageInput;
    const result = await uploadImageToSupabase({
      folderPath: `leagues/${leagueId}/teams`,
      fileName: body.fileName,
      contentType: body.contentType,
      dataUrl: body.dataUrl,
      fallbackBase: "team-logo",
    });
    res.status(201).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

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

export async function listLeagueTeamsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const teams = await listLeagueTeams(leagueId);
    res.status(200).json({
      success: true,
      data: { teams },
    });
  } catch (err) {
    next(err);
  }
}

export async function getTeamDetailsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const teamId = String(req.params.teamId);
    const team = await getTeamDetails(leagueId, teamId);
    res.status(200).json({
      success: true,
      data: { team },
    });
  } catch (err) {
    next(err);
  }
}

export async function assignTeamCaptainHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const teamId = String(req.params.teamId);
    const body = req.body as AssignCaptainInput;
    const team = await assignTeamCaptain(leagueId, teamId, body.playerId);
    res.status(200).json({
      success: true,
      data: { team },
    });
  } catch (err) {
    next(err);
  }
}

export async function getMyTeamsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }
    const teams = await getMyTeams(req.user.userId);
    res.status(200).json({
      success: true,
      data: { teams },
    });
  } catch (err) {
    next(err);
  }
}
