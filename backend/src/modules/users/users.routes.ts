import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { requireAuth } from '../../middleware/auth.middleware';
import { requireSuperAdmin } from '../../middleware/rbac.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import { NotFoundError } from '../../utils/errors';

const router = Router();

router.use(requireAuth, requireSuperAdmin);

router.get('/stats', async (_req, res, next) => {
  try {
    const [totalUsers, totalLeagues, activeLeagues, liveAuctions, totalPlayers, totalTeams] =
      await Promise.all([
        prisma.user.count(),
        prisma.league.count(),
        prisma.league.count({ where: { isActive: true } }),
        prisma.auction.count({ where: { status: 'LIVE' } }),
        prisma.player.count(),
        prisma.team.count(),
      ]);

    res.json({
      success: true,
      data: {
        totalUsers,
        totalLeagues,
        activeLeagues,
        liveAuctions,
        totalPlayers,
        totalTeams,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/users', async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        platformRole: true,
        isActive: true,
        createdAt: true,
        _count: {
          select: { leagueMemberships: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: users });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/users/:userId/status',
  validateBody(z.object({ isActive: z.boolean() })),
  async (req, res, next) => {
    try {
      const target = await prisma.user.findUnique({ where: { id: req.params.userId } });
      if (!target) {
        throw new NotFoundError('User not found');
      }
      const updated = await prisma.user.update({
        where: { id: target.id },
        data: { isActive: req.body.isActive },
        select: {
          id: true,
          email: true,
          name: true,
          platformRole: true,
          isActive: true,
        },
      });
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/leagues', async (_req, res, next) => {
  try {
    const leagues = await prisma.league.findMany({
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        _count: { select: { teams: true, players: true, auctions: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: leagues });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/leagues/:leagueId/activation',
  validateBody(z.object({ isActive: z.boolean() })),
  async (req, res, next) => {
    try {
      const league = await prisma.league.findUnique({ where: { id: req.params.leagueId } });
      if (!league) {
        throw new NotFoundError('League not found');
      }
      const updated = await prisma.league.update({
        where: { id: league.id },
        data: { isActive: req.body.isActive },
      });
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

export const adminRoutes = router;
