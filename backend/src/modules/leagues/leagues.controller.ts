import { NextFunction, Request, Response } from 'express';
import * as leaguesService from './leagues.service';

export async function listMyLeagues(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await leaguesService.listUserLeagues(req.user!.id, req.user!.platformRole);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function createLeague(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await leaguesService.createLeague(req.user!.id, req.body);
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getLeague(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await leaguesService.getLeagueDetails(
      req.params.leagueId,
      req.leagueMember!.role,
      req.leagueMember!.teamId
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getPublicLeague(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await leaguesService.getPublicLeagueBySlug(req.params.slug);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateLeague(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await leaguesService.updateLeague(req.params.leagueId, req.body);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateLeagueStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await leaguesService.updateLeagueStatus(req.params.leagueId, req.body.status);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function addMember(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await leaguesService.addOrUpdateLeagueMember(req.params.leagueId, req.body);
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function removeMember(req: Request, res: Response, next: NextFunction) {
  try {
    await leaguesService.removeLeagueMember(req.params.leagueId, req.params.memberId);
    res.json({ success: true, message: 'Member removed' });
  } catch (err) {
    next(err);
  }
}
