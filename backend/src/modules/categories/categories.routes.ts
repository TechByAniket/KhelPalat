import { Router, Request } from 'express';
import { LeagueRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { requireAuth } from '../../middleware/auth.middleware';
import { requireLeagueRole } from '../../middleware/rbac.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import { ConflictError, NotFoundError } from '../../utils/errors';

const router = Router({ mergeParams: true });

const categorySchema = z.object({
  name: z.string().min(2).max(60),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#F97316'),
  basePrice: z.coerce.number().int().min(100),
  maxPerTeam: z.coerce.number().int().min(1).nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).optional(),
});

router.use(requireAuth, requireLeagueRole());

router.get('/', async (req: Request<{ leagueId: string }>, res, next) => {
  try {
    const categories = await prisma.playerCategory.findMany({
      where: { leagueId: req.params.leagueId },
      include: { _count: { select: { players: true } } },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    res.json({ success: true, data: categories });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requireLeagueRole([LeagueRole.ORGANIZER]),
  validateBody(categorySchema),
  async (req: Request<{ leagueId: string }>, res, next) => {
    try {
      const existing = await prisma.playerCategory.findUnique({
        where: {
          leagueId_name: {
            leagueId: req.params.leagueId,
            name: req.body.name.trim(),
          },
        },
      });
      if (existing) {
        throw new ConflictError('A category with this name already exists in the league');
      }

      const category = await prisma.playerCategory.create({
        data: {
          leagueId: req.params.leagueId,
          name: req.body.name.trim(),
          color: req.body.color,
          basePrice: req.body.basePrice,
          maxPerTeam: req.body.maxPerTeam ?? null,
          sortOrder: req.body.sortOrder ?? 99,
        },
      });
      res.status(201).json({ success: true, data: category });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:categoryId',
  requireLeagueRole([LeagueRole.ORGANIZER]),
  validateBody(categorySchema.partial()),
  async (req: Request<{ leagueId: string; categoryId: string }>, res, next) => {
    try {
      const existing = await prisma.playerCategory.findFirst({
        where: { id: req.params.categoryId, leagueId: req.params.leagueId },
      });
      if (!existing) {
        throw new NotFoundError('Category not found');
      }

      const updated = await prisma.playerCategory.update({
        where: { id: existing.id },
        data: {
          ...(req.body.name !== undefined ? { name: req.body.name.trim() } : {}),
          ...(req.body.color !== undefined ? { color: req.body.color } : {}),
          ...(req.body.basePrice !== undefined ? { basePrice: req.body.basePrice } : {}),
          ...(req.body.maxPerTeam !== undefined ? { maxPerTeam: req.body.maxPerTeam } : {}),
          ...(req.body.sortOrder !== undefined ? { sortOrder: req.body.sortOrder } : {}),
        },
      });
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/:categoryId',
  requireLeagueRole([LeagueRole.ORGANIZER]),
  async (req: Request<{ leagueId: string; categoryId: string }>, res, next) => {
    try {
      const existing = await prisma.playerCategory.findFirst({
        where: { id: req.params.categoryId, leagueId: req.params.leagueId },
      });
      if (!existing) {
        throw new NotFoundError('Category not found');
      }
      await prisma.playerCategory.delete({ where: { id: existing.id } });
      res.json({ success: true, message: 'Category deleted' });
    } catch (err) {
      next(err);
    }
  }
);

export const categoryRoutes = router;
