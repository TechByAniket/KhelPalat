import { NextFunction, Request, Response } from 'express';
import * as teamsService from './teams.service';

export async function listTeams(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await teamsService.listTeams(req.params.leagueId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function createTeam(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await teamsService.createTeam(req.params.leagueId, req.body);
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getTeamDashboard(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await teamsService.getTeamDashboard(
      req.params.leagueId,
      req.params.teamId,
      req.leagueMember!.role,
      req.leagueMember!.teamId
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateTeam(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await teamsService.updateTeam(req.params.leagueId, req.params.teamId, req.body);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function deleteTeam(req: Request, res: Response, next: NextFunction) {
  try {
    await teamsService.deleteTeam(req.params.leagueId, req.params.teamId);
    res.json({ success: true, message: 'Team deleted' });
  } catch (err) {
    next(err);
  }
}
