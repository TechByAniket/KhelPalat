import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { PlatformRole, LeagueRole } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { UnauthorizedError } from '../utils/errors';

export interface AuthJwtPayload {
  sub: string;
  platformRole: PlatformRole;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  avatarUrl: string | null;
  platformRole: PlatformRole;
  isActive: boolean;
}

export interface ActiveLeagueMember {
  id: string;
  leagueId: string;
  userId: string;
  role: LeagueRole;
  teamId: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      leagueMember?: ActiveLeagueMember;
    }
  }
}

export function signUserToken(payload: AuthJwtPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function verifyUserToken(token: string): AuthJwtPayload {
  return jwt.verify(token, env.JWT_SECRET) as AuthJwtPayload;
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing or invalid authorization token');
    }

    const token = authHeader.slice(7).trim();
    const decoded = verifyUserToken(token);

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        avatarUrl: true,
        platformRole: true,
        isActive: true,
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedError('Account not found or inactive');
    }

    req.user = user;
    next();
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      next(err);
      return;
    }
    next(new UnauthorizedError('Invalid or expired authentication token'));
  }
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }
  await requireAuth(req, _res, (err) => {
    if (err) {
      req.user = undefined;
    }
    next();
  });
}
