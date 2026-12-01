import { NextFunction, Request, Response } from 'express';
import { LeagueRole, PlatformRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import { ForbiddenError, NotFoundError, UnauthorizedError } from '../utils/errors';

export function requireSuperAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new UnauthorizedError());
    return;
  }
  if (req.user.platformRole !== PlatformRole.SUPER_ADMIN) {
    next(new ForbiddenError('Super Admin access required'));
    return;
  }
  next();
}

export function requireLeagueRole(allowedRoles?: LeagueRole[]) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }

      const leagueId = req.params.leagueId || req.body?.leagueId;
      if (!leagueId) {
        throw new ForbiddenError('League context is required');
      }

      const league = await prisma.league.findUnique({
        where: { id: leagueId },
        select: { id: true, isActive: true },
      });

      if (!league) {
        throw new NotFoundError('League not found');
      }

      const member = await prisma.leagueMember.findUnique({
        where: {
          leagueId_userId: {
            leagueId,
            userId: req.user.id,
          },
        },
        select: {
          id: true,
          leagueId: true,
          userId: true,
          role: true,
          teamId: true,
          status: true,
        },
      });

      // Super Admin has full oversight unless league is deactivated and strictly member-gated
      if (req.user.platformRole === PlatformRole.SUPER_ADMIN && !member) {
        req.leagueMember = {
          id: 'super-admin-bypass',
          leagueId,
          userId: req.user.id,
          role: LeagueRole.ORGANIZER,
          teamId: null,
        };
        next();
        return;
      }

      if (!league.isActive) {
        throw new ForbiddenError('This league has been deactivated by platform administration');
      }

      if (!member || member.status !== 'ACTIVE') {
        throw new ForbiddenError('You are not an active member of this league');
      }

      if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(member.role)) {
        throw new ForbiddenError(`Requires one of roles: ${allowedRoles.join(', ')}`);
      }

      req.leagueMember = {
        id: member.id,
        leagueId: member.leagueId,
        userId: member.userId,
        role: member.role,
        teamId: member.teamId,
      };
      next();
    } catch (err) {
      next(err);
    }
  };
}

export async function requireTeamOwnershipOrManager(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user || !req.leagueMember) {
      throw new UnauthorizedError();
    }
    const teamId = req.params.teamId || req.body?.teamId;
    if (!teamId) {
      throw new ForbiddenError('Team context required');
    }

    if (
      req.leagueMember.role === LeagueRole.ORGANIZER ||
      req.leagueMember.role === LeagueRole.AUCTIONEER ||
      req.user.platformRole === PlatformRole.SUPER_ADMIN
    ) {
      next();
      return;
    }

    if (req.leagueMember.role === LeagueRole.TEAM_OWNER && req.leagueMember.teamId === teamId) {
      next();
      return;
    }

    throw new ForbiddenError('You can only access your own team');
  } catch (err) {
    next(err);
  }
}
