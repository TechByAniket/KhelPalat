import http from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { LeagueRole } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { verifyUserToken } from '../middleware/auth.middleware';
import * as engine from '../modules/bids/auctionEngine.service';
import { timerManager } from './timerManager';

interface SocketUser {
  id: string;
  email: string;
  name: string;
  platformRole: string;
}

interface AuthedSocket extends Socket {
  user?: SocketUser;
}

const auctionConnections = new Map<string, Map<string, Set<string>>>(); // auctionId -> teamId -> socketIds

function trackTeamConnection(auctionId: string, teamId: string, socketId: string) {
  if (!auctionConnections.has(auctionId)) {
    auctionConnections.set(auctionId, new Map());
  }
  const byTeam = auctionConnections.get(auctionId)!;
  if (!byTeam.has(teamId)) {
    byTeam.set(teamId, new Set());
  }
  byTeam.get(teamId)!.add(socketId);
}

function untrackSocket(socketId: string) {
  const affectedAuctions: string[] = [];
  for (const [auctionId, byTeam] of auctionConnections.entries()) {
    for (const [teamId, sockets] of byTeam.entries()) {
      if (sockets.delete(socketId)) {
        affectedAuctions.push(auctionId);
        if (sockets.size === 0) {
          byTeam.delete(teamId);
        }
      }
    }
  }
  return affectedAuctions;
}

export function getConnectedTeamIds(auctionId: string): string[] {
  const byTeam = auctionConnections.get(auctionId);
  return byTeam ? Array.from(byTeam.keys()) : [];
}

let globalIO: SocketIOServer | null = null;

export function broadcastAuctionSnapshot(
  auctionId: string,
  snapshot: Awaited<ReturnType<typeof engine.getLiveAuctionSnapshot>>
) {
  if (!globalIO) return;
  globalIO.to(`auction:${auctionId}`).emit('auction:state', snapshot);
  globalIO.to(`league:${snapshot.auction.leagueId}`).emit('league:statsUpdated', snapshot.stats);
  if (snapshot.auction.settings?.enablePublicDisplay) {
    globalIO.to(`public:${snapshot.auction.league.slug}`).emit('auction:state', snapshot);
  }
}

export function initSocketServer(httpServer: http.Server): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.FRONTEND_ORIGIN.split(',').map((o) => o.trim()),
      credentials: true,
    },
  });

  globalIO = io;
  timerManager.attachIO(io);

  io.use(async (socket: AuthedSocket, next) => {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) {
      // Allow connection strictly for public display joins; authenticated events will check socket.user
      next();
      return;
    }

    try {
      const decoded = verifyUserToken(token);
      const user = await prisma.user.findUnique({
        where: { id: decoded.sub },
        select: { id: true, email: true, name: true, platformRole: true, isActive: true },
      });
      if (!user || !user.isActive) {
        next(new Error('Unauthorized'));
        return;
      }
      socket.user = user;
      next();
    } catch {
      next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', (socket: AuthedSocket) => {
    socket.emit('system:connected', { serverTime: Date.now() });

    socket.on('auction:join', async (payload: { auctionId: string }, ack?: (res: unknown) => void) => {
      try {
        if (!socket.user) {
          ack?.({ success: false, message: 'Authentication required' });
          return;
        }
        const auction = await prisma.auction.findUnique({
          where: { id: payload.auctionId },
          select: { id: true, leagueId: true },
        });
        if (!auction) {
          ack?.({ success: false, message: 'Auction not found' });
          return;
        }

        const member = await prisma.leagueMember.findUnique({
          where: {
            leagueId_userId: { leagueId: auction.leagueId, userId: socket.user.id },
          },
        });

        if (!member && socket.user.platformRole !== 'SUPER_ADMIN') {
          ack?.({ success: false, message: 'Not authorized for this league' });
          return;
        }

        await socket.join(`league:${auction.leagueId}`);
        await socket.join(`auction:${auction.id}`);
        if (member?.teamId) {
          await socket.join(`team:${member.teamId}`);
          trackTeamConnection(auction.id, member.teamId, socket.id);
          io.to(`auction:${auction.id}`).emit('auction:presence', {
            connectedTeamIds: getConnectedTeamIds(auction.id),
          });
        }

        const snapshot = await engine.getLiveAuctionSnapshot(auction.id);
        socket.emit('auction:state', snapshot);
        ack?.({
          success: true,
          snapshot,
          connectedTeamIds: getConnectedTeamIds(auction.id),
        });
      } catch (err) {
        ack?.({ success: false, message: err instanceof Error ? err.message : 'Join failed' });
      }
    });

    socket.on('public:join', async (payload: { slug: string }, ack?: (res: unknown) => void) => {
      try {
        const league = await prisma.league.findUnique({
          where: { slug: payload.slug },
          include: {
            auctions: {
              include: { settings: true },
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
        });
        const auction = league?.auctions[0];
        if (!league || !league.isActive || !auction || !auction.settings?.enablePublicDisplay) {
          ack?.({ success: false, message: 'Public auction display is unavailable' });
          return;
        }

        await socket.join(`public:${league.slug}`);
        const snapshot = await engine.getLiveAuctionSnapshot(auction.id);
        socket.emit('auction:state', snapshot);
        ack?.({ success: true, snapshot });
      } catch (err) {
        ack?.({ success: false, message: err instanceof Error ? err.message : 'Join failed' });
      }
    });

    socket.on(
      'bid:place',
      async (
        payload: {
          auctionId: string;
          lotId: string;
          amount: number;
          idempotencyKey: string;
          teamId?: string;
        },
        ack?: (res: unknown) => void
      ) => {
        try {
          if (!socket.user) {
            ack?.({ success: false, code: 'UNAUTHORIZED', message: 'Authentication required' });
            return;
          }

          const auction = await prisma.auction.findUnique({
            where: { id: payload.auctionId },
            select: { id: true, leagueId: true },
          });
          if (!auction) {
            ack?.({ success: false, code: 'NOT_FOUND', message: 'Auction not found' });
            return;
          }

          const member = await prisma.leagueMember.findUnique({
            where: {
              leagueId_userId: { leagueId: auction.leagueId, userId: socket.user.id },
            },
          });
          if (!member || member.status !== 'ACTIVE') {
            ack?.({ success: false, code: 'FORBIDDEN', message: 'Not a member of this league' });
            return;
          }

          // Team owners can ONLY bid for their own teamId (never trust client teamId!)
          let effectiveTeamId: string | null = null;
          let isAuctioneerOverride = false;
          if (member.role === LeagueRole.TEAM_OWNER) {
            effectiveTeamId = member.teamId;
          } else if (
            (member.role === LeagueRole.AUCTIONEER || member.role === LeagueRole.ORGANIZER) &&
            payload.teamId
          ) {
            effectiveTeamId = payload.teamId;
            isAuctioneerOverride = true;
          }

          if (!effectiveTeamId) {
            ack?.({ success: false, code: 'FORBIDDEN', message: 'No authorized team assigned for bidding' });
            return;
          }

          const result = await engine.placeBidTransactional({
            auctionId: payload.auctionId,
            lotId: payload.lotId,
            teamId: effectiveTeamId,
            userId: socket.user.id,
            amount: payload.amount,
            idempotencyKey: payload.idempotencyKey,
            isAuctioneerOverride,
          });

          if (!result.idempotent && result.biddingEndsAt) {
            timerManager.scheduleLotExpiration(payload.auctionId, payload.lotId, result.biddingEndsAt);
          }

          broadcastAuctionSnapshot(payload.auctionId, result.snapshot);

          if (!result.idempotent && result.previousHighestTeamId) {
            io.to(`team:${result.previousHighestTeamId}`).emit('team:outbid', {
              lotId: payload.lotId,
              newAmount: payload.amount,
              byTeamId: effectiveTeamId,
            });
          }

          ack?.({ success: true, data: result.bid, snapshot: result.snapshot });
        } catch (err) {
          ack?.({
            success: false,
            code: 'BID_REJECTED',
            message: err instanceof Error ? err.message : 'Bid rejected',
          });
        }
      }
    );

    socket.on('disconnect', () => {
      const affected = untrackSocket(socket.id);
      for (const auctionId of affected) {
        io.to(`auction:${auctionId}`).emit('auction:presence', {
          connectedTeamIds: getConnectedTeamIds(auctionId),
        });
      }
    });
  });

  return io;
}
