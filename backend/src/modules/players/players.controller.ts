import { NextFunction, Request, Response } from 'express';
import { PlayerAuctionStatus, PlayerRole } from '@prisma/client';
import { AppError } from '../../utils/errors';
import * as playersService from './players.service';

export async function listPlayers(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await playersService.listPlayers(req.params.leagueId, {
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      role: typeof req.query.role === 'string' ? (req.query.role as PlayerRole) : undefined,
      categoryId: typeof req.query.categoryId === 'string' ? req.query.categoryId : undefined,
      status:
        typeof req.query.status === 'string'
          ? (req.query.status as PlayerAuctionStatus)
          : undefined,
      teamId: typeof req.query.teamId === 'string' ? req.query.teamId : undefined,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getPlayer(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await playersService.getPlayerById(req.params.leagueId, req.params.playerId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function createPlayer(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await playersService.createPlayer(req.params.leagueId, req.body);
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updatePlayer(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await playersService.updatePlayer(
      req.params.leagueId,
      req.params.playerId,
      req.body
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function deletePlayer(req: Request, res: Response, next: NextFunction) {
  try {
    await playersService.deletePlayer(req.params.leagueId, req.params.playerId);
    res.json({ success: true, message: 'Player deleted' });
  } catch (err) {
    next(err);
  }
}

export async function importPlayers(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file) {
      throw new AppError('Please upload a CSV or Excel file', 400, 'FILE_REQUIRED');
    }
    const result = await playersService.bulkImportPlayers(req.params.leagueId, req.file.buffer);
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function exportPlayers(req: Request, res: Response, next: NextFunction) {
  try {
    const format = req.query.format === 'xlsx' ? 'xlsx' : 'csv';
    const file = await playersService.exportPlayersBuffer(req.params.leagueId, format);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.buffer);
  } catch (err) {
    next(err);
  }
}
