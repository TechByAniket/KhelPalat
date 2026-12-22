import { LeagueRole, UserRole } from "@prisma/client";

export interface AuthenticatedUser {
  userId: string;
  email: string;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      leagueRole?: LeagueRole;
    }
  }
}

export {};
