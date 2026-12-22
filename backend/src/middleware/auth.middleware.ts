import { UserRole } from "@prisma/client";
import { NextFunction, Request, Response } from "express";
import { env } from "../config/env";
import { prisma } from "../config/prisma";
import { AppError } from "../utils/errors";
import { verifyToken } from "../utils/jwt";

interface CachedAuthUser {
  id: string;
  email: string;
  role: UserRole;
  expiresAt: number;
}

const USER_CACHE_TTL_MS = 15_000;
const authUserCache = new Map<string, CachedAuthUser>();

async function resolveAuthenticatedUser(userId: string) {
  if (env.NODE_ENV !== "test") {
    const cached = authUserCache.get(userId);
    if (cached && cached.expiresAt > Date.now()) {
      return { id: cached.id, email: cached.email, role: cached.role };
    }
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, role: true },
  });

  if (user) {
    authUserCache.set(userId, {
      ...user,
      expiresAt: Date.now() + USER_CACHE_TTL_MS,
    });
  } else {
    authUserCache.delete(userId);
  }

  return user;
}

function extractBearerToken(authHeader?: string): string | null {
  if (!authHeader) return null;
  const [scheme, token] = authHeader.split(" ");
  if (scheme !== "Bearer" || !token) return null;
  return token.trim();
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const payload = verifyToken(token);
    const user = await resolveAuthenticatedUser(payload.userId);

    if (!user) {
      throw new AppError("User account no longer exists", 401, "UNAUTHORIZED");
    }

    req.user = {
      userId: user.id,
      email: user.email,
      role: user.role,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuthenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      next();
      return;
    }

    const payload = verifyToken(token);
    const user = await resolveAuthenticatedUser(payload.userId);

    if (user) {
      req.user = {
        userId: user.id,
        email: user.email,
        role: user.role,
      };
    }

    next();
  } catch {
    next();
  }
}
