import jwt, { SignOptions } from "jsonwebtoken";
import { UserRole } from "@prisma/client";
import { env } from "../config/env";
import { AppError } from "./errors";

export interface AuthTokenPayload {
  userId: string;
  email: string;
  role: UserRole;
}

export function signToken(payload: AuthTokenPayload): string {
  const options: SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"],
  };
  return jwt.sign(payload, env.JWT_SECRET, options);
}

export function verifyToken(token: string): AuthTokenPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as jwt.JwtPayload & AuthTokenPayload;
    if (!decoded || !decoded.userId || !decoded.email || !decoded.role) {
      throw new AppError("Invalid authentication token", 401, "INVALID_TOKEN");
    }
    return {
      userId: decoded.userId,
      email: decoded.email,
      role: decoded.role,
    };
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError("Invalid or expired authentication token", 401, "INVALID_TOKEN");
  }
}
