import { LeagueRole, UserRole } from "@prisma/client";
import { NextFunction, Request, Response } from "express";
import { prisma } from "../config/prisma";
import { AppError } from "../utils/errors";

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError("Authentication required", 401, "UNAUTHORIZED"));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError("Insufficient permissions for this action", 403, "FORBIDDEN"));
      return;
    }

    next();
  };
}

export function requireLeagueRole(allowedRoles: LeagueRole[], leagueIdParam = "leagueId") {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError("Authentication required", 401, "UNAUTHORIZED");
      }

      const rawParam = req.params[leagueIdParam];
      const leagueId = Array.isArray(rawParam) ? rawParam[0] : rawParam;
      if (!leagueId) {
        throw new AppError(`Missing route parameter: ${leagueIdParam}`, 400, "BAD_REQUEST");
      }

      const [league, membership] = await Promise.all([
        prisma.league.findUnique({
          where: { id: leagueId },
          select: { id: true, createdBy: true },
        }),
        prisma.leagueMember.findUnique({
          where: {
            leagueId_userId: {
              leagueId,
              userId: req.user.userId,
            },
          },
          select: { role: true },
        }),
      ]);

      if (!league) {
        throw new AppError("League not found", 404, "LEAGUE_NOT_FOUND");
      }

      if (membership && allowedRoles.includes(membership.role)) {
        req.leagueRole = membership.role;
        next();
        return;
      }

      if (league.createdBy === req.user.userId && allowedRoles.includes(LeagueRole.ADMIN)) {
        req.leagueRole = LeagueRole.ADMIN;
        next();
        return;
      }

      if (req.user.role === UserRole.ADMIN) {
        req.leagueRole = LeagueRole.ADMIN;
        next();
        return;
      }

      throw new AppError("Insufficient league permissions", 403, "FORBIDDEN");
    } catch (err) {
      next(err);
    }
  };
}
