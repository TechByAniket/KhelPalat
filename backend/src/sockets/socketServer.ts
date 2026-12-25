import http from "node:http";
import { LeagueRole, UserRole } from "@prisma/client";
import { Server, Socket } from "socket.io";
import { corsOriginDelegate } from "../config/env";
import { prisma } from "../config/prisma";
import {
  getLiveAuctionState,
  placeBid,
  registerTimerFinalizedListener,
} from "../modules/auctions/auctionEngine.service";
import { placeBidSchema } from "../modules/auctions/auctions.validation";
import { AppError } from "../utils/errors";
import { verifyToken } from "../utils/jwt";
import { broadcastBidPlaced, broadcastLotFinalized } from "./auctionEvents";

export interface SocketUser {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
}

interface JoinAuctionPayload {
  auctionId: string;
  leagueId?: string;
}

interface SocketBidPayload {
  auctionId: string;
  teamId?: string;
  lotId?: string;
  expectedCurrentBid?: number;
  amount?: number;
}

let ioInstance: Server | null = null;

export function getAuctionRoom(auctionId: string): string {
  return `auction:${auctionId}`;
}

export function getIO(): Server | null {
  return ioInstance;
}

function extractSocketToken(socket: Socket): string | null {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === "string" && authToken.trim()) {
    return authToken.startsWith("Bearer ") ? authToken.slice(7).trim() : authToken.trim();
  }

  const headerAuth = socket.handshake.headers?.authorization;
  if (typeof headerAuth === "string" && headerAuth.startsWith("Bearer ")) {
    return headerAuth.slice(7).trim();
  }

  return null;
}

async function resolveAuctionAuthorization(
  user: SocketUser,
  auctionId: string,
  expectedLeagueId?: string
): Promise<{ leagueId: string; leagueRole: LeagueRole } | null> {
  const auction = await prisma.auction.findUnique({
    where: { id: auctionId },
    include: {
      league: {
        select: { id: true, createdBy: true },
      },
    },
  });

  if (!auction) return null;
  if (expectedLeagueId && auction.leagueId !== expectedLeagueId) return null;

  if (user.role === UserRole.ADMIN || auction.league.createdBy === user.userId) {
    return { leagueId: auction.leagueId, leagueRole: LeagueRole.ADMIN };
  }

  const membership = await prisma.leagueMember.findUnique({
    where: {
      leagueId_userId: {
        leagueId: auction.leagueId,
        userId: user.userId,
      },
    },
    select: { role: true },
  });

  if (!membership) return null;

  return { leagueId: auction.leagueId, leagueRole: membership.role };
}

export function initSocketServer(httpServer: http.Server): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: corsOriginDelegate,
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    },
  });

  registerTimerFinalizedListener((_leagueId, auctionId, result) => {
    broadcastLotFinalized(auctionId, result);
  });

  io.use(async (socket, next) => {
    try {
      const token = extractSocketToken(socket);
      if (!token) {
        next(new Error("UNAUTHORIZED"));
        return;
      }

      const payload = verifyToken(token);
      const user = await prisma.user.findUnique({
        where: { id: payload.userId },
        select: { id: true, email: true, name: true, role: true },
      });

      if (!user) {
        next(new Error("UNAUTHORIZED"));
        return;
      }

      socket.data.user = {
        userId: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      } satisfies SocketUser;

      next();
    } catch {
      next(new Error("UNAUTHORIZED"));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.data.user as SocketUser;
    const joinedAuctions = new Map<string, { leagueId: string; leagueRole: LeagueRole }>();

    socket.on(
      "auction:join",
      async (
        payload: JoinAuctionPayload,
        ack?: (response: { success: boolean; data?: unknown; error?: string }) => void
      ) => {
        try {
          if (!payload || !payload.auctionId) {
            ack?.({ success: false, error: "auctionId is required" });
            return;
          }

          const authz = await resolveAuctionAuthorization(
            user,
            payload.auctionId,
            payload.leagueId
          );

          if (!authz) {
            ack?.({ success: false, error: "Forbidden or auction not found" });
            return;
          }

          joinedAuctions.set(payload.auctionId, authz);
          const room = getAuctionRoom(payload.auctionId);
          await socket.join(room);

          const state = await getLiveAuctionState(authz.leagueId, payload.auctionId);
          socket.emit("auction:state", state);
          ack?.({ success: true, data: state });
        } catch (err) {
          const message = err instanceof Error ? err.message : "Failed to join auction";
          ack?.({ success: false, error: message });
        }
      }
    );

    socket.on("auction:leave", async (payload: { auctionId?: string }) => {
      if (payload?.auctionId) {
        joinedAuctions.delete(payload.auctionId);
        await socket.leave(getAuctionRoom(payload.auctionId));
      }
    });

    socket.on(
      "bid:place",
      async (
        payload: SocketBidPayload,
        ack?: (response: {
          success: boolean;
          data?: unknown;
          error?: { code: string; message: string };
        }) => void
      ) => {
        try {
          if (!payload || !payload.auctionId) {
            throw new AppError("auctionId is required", 400, "BAD_REQUEST");
          }

          let authz = joinedAuctions.get(payload.auctionId);
          if (!authz) {
            const resolved = await resolveAuctionAuthorization(user, payload.auctionId);
            if (!resolved) {
              throw new AppError("Forbidden or auction not found", 403, "FORBIDDEN");
            }
            authz = resolved;
            joinedAuctions.set(payload.auctionId, authz);
          }

          const parsedInput = placeBidSchema.parse({
            teamId: payload.teamId,
            lotId: payload.lotId,
            expectedCurrentBid: payload.expectedCurrentBid,
            amount: payload.amount,
          });

          const result = await placeBid({
            leagueId: authz.leagueId,
            auctionId: payload.auctionId,
            user: { userId: user.userId, role: user.role },
            leagueRole: authz.leagueRole,
            input: parsedInput,
          });

          broadcastBidPlaced(payload.auctionId, result);
          ack?.({ success: true, data: result });
        } catch (err) {
          const errorPayload =
            err instanceof AppError
              ? { code: err.code, message: err.message }
              : {
                  code: "BID_REJECTED",
                  message: err instanceof Error ? err.message : "Bid rejected",
                };

          socket.emit("bid:rejected", {
            auctionId: payload?.auctionId,
            ...errorPayload,
          });
          ack?.({ success: false, error: errorPayload });
        }
      }
    );
  });

  ioInstance = io;
  return io;
}

export async function closeSocketServer(): Promise<void> {
  if (ioInstance) {
    await ioInstance.close();
    ioInstance = null;
  }
}
