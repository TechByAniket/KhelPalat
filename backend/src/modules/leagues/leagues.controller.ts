import { NextFunction, Request, Response } from "express";
import { AppError } from "../../utils/errors";
import {
  uploadImageToSupabase,
  type UploadImageInput,
} from "../../utils/supabaseStorage";
import {
  addLeagueMember,
  createLeague,
  deleteLeague,
  getLeagueById,
  listLeagueMembers,
  listLeagues,
  removeLeagueMember,
  updateLeague,
  updateLeagueMemberRole,
} from "./leagues.service";
import {
  AddLeagueMemberInput,
  CreateLeagueInput,
  ListLeagueMembersQuery,
  ListLeaguesQuery,
  UpdateLeagueInput,
  UpdateLeagueMemberInput,
} from "./leagues.validation";

export async function uploadLeagueLogoHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as UploadImageInput;
    const result = await uploadImageToSupabase({
      folderPath: "leagues/logos",
      fileName: body.fileName,
      contentType: body.contentType,
      dataUrl: body.dataUrl,
      fallbackBase: "league-logo",
    });
    res.status(201).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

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

export async function listLeagueMembersHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const members = await listLeagueMembers(
      leagueId,
      req.query as ListLeagueMembersQuery
    );
    res.status(200).json({
      success: true,
      data: { members },
    });
  } catch (err) {
    next(err);
  }
}

export async function addLeagueMemberHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const member = await addLeagueMember(
      leagueId,
      req.body as AddLeagueMemberInput
    );
    res.status(201).json({
      success: true,
      data: { member },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateLeagueMemberHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const memberId = String(req.params.memberId);
    const member = await updateLeagueMemberRole(
      leagueId,
      memberId,
      req.body as UpdateLeagueMemberInput
    );
    res.status(200).json({
      success: true,
      data: { member },
    });
  } catch (err) {
    next(err);
  }
}

export async function removeLeagueMemberHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leagueId = String(req.params.leagueId);
    const memberId = String(req.params.memberId);
    await removeLeagueMember(leagueId, memberId);
    res.status(200).json({
      success: true,
      message: "League member removed successfully",
    });
  } catch (err) {
    next(err);
  }
}
