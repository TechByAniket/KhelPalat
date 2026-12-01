import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import fs from 'fs';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { errorHandler } from './middleware/error.middleware';
import { authRoutes } from './modules/auth/auth.routes';
import { adminRoutes } from './modules/users/users.routes';
import { leagueRoutes } from './modules/leagues/leagues.routes';
import { categoryRoutes } from './modules/categories/categories.routes';
import { playerRoutes } from './modules/players/players.routes';
import { teamRoutes } from './modules/teams/teams.routes';
import { auctionRoutes } from './modules/auctions/auctions.routes';
import { liveAuctionRoutes } from './modules/bids/liveAuction.routes';
import { analyticsRoutes } from './modules/analytics/analytics.routes';
import { notificationRoutes } from './modules/notifications/notifications.routes';
import { reportRoutes } from './modules/reports/reports.routes';

export function createApp() {
  const app = express();

  const uploadPath = path.resolve(process.cwd(), env.UPLOAD_DIR);
  if (!fs.existsSync(uploadPath)) {
    fs.mkdirSync(uploadPath, { recursive: true });
  }

  const allowedOrigins = env.FRONTEND_ORIGIN.split(',').map((o) => o.trim());
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.includes(origin)) {
          cb(null, true);
        } else {
          cb(null, false);
        }
      },
      credentials: true,
    })
  );
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use('/uploads', express.static(uploadPath));

  app.get('/api/health', async (_req, res) => {
    let dbStatus = 'disconnected';
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbStatus = 'connected';
    } catch {
      dbStatus = 'unavailable';
    }

    res.json({
      success: true,
      service: 'khelpalat-api',
      timestamp: new Date().toISOString(),
      database: dbStatus,
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/leagues', leagueRoutes);
  app.use('/api/leagues/:leagueId/categories', categoryRoutes);
  app.use('/api/leagues/:leagueId/players', playerRoutes);
  app.use('/api/leagues/:leagueId/teams', teamRoutes);
  app.use('/api/leagues/:leagueId/auctions', auctionRoutes);
  app.use('/api/leagues/:leagueId/live', liveAuctionRoutes);
  app.use('/api/leagues/:leagueId/analytics', analyticsRoutes);
  app.use('/api/leagues/:leagueId/reports', reportRoutes);
  app.use('/api/notifications', notificationRoutes);

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: 'API endpoint not found',
      },
    });
  });

  app.use(errorHandler);
  return app;
}
