import { Router } from 'express';
import { LeagueRole, PlayerRole } from '@prisma/client';
import multer from 'multer';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.middleware';
import { requireLeagueRole } from '../../middleware/rbac.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import * as playersController from './players.controller';

const router = Router({ mergeParams: true });
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const statsSchema = z
  .object({
    hasStats: z.boolean().optional(),
    matches: z.coerce.number().int().min(0).nullable().optional(),
    runs: z.coerce.number().int().min(0).nullable().optional(),
    battingAvg: z.coerce.number().min(0).nullable().optional(),
    strikeRate: z.coerce.number().min(0).nullable().optional(),
    highestScore: z.coerce.number().int().min(0).nullable().optional(),
    fifties: z.coerce.number().int().min(0).nullable().optional(),
    hundreds: z.coerce.number().int().min(0).nullable().optional(),
    wickets: z.coerce.number().int().min(0).nullable().optional(),
    bowlingAvg: z.coerce.number().min(0).nullable().optional(),
    economyRate: z.coerce.number().min(0).nullable().optional(),
    bestBowling: z.string().max(20).nullable().optional(),
    catches: z.coerce.number().int().min(0).nullable().optional(),
    stumpings: z.coerce.number().int().min(0).nullable().optional(),
  })
  .optional();

const playerSchema = z.object({
  name: z.string().min(2).max(100),
  categoryId: z.string().nullable().optional(),
  photoUrl: z.string().url().nullable().optional().or(z.literal('')),
  age: z.coerce.number().int().min(10).max(75).nullable().optional(),
  mobile: z.string().max(20).nullable().optional(),
  city: z.string().max(80).nullable().optional(),
  jerseyNumber: z.coerce.number().int().min(0).max(999).nullable().optional(),
  role: z.nativeEnum(PlayerRole),
  battingStyle: z.string().max(50).nullable().optional(),
  bowlingStyle: z.string().max(50).nullable().optional(),
  experienceLevel: z.string().max(50).nullable().optional(),
  previousTeam: z.string().max(80).nullable().optional(),
  isOverseas: z.boolean().optional(),
  basePrice: z.coerce.number().int().min(100),
  lotNumber: z.coerce.number().int().min(1).nullable().optional(),
  statistics: statsSchema,
});

router.use(requireAuth, requireLeagueRole());

router.get('/', playersController.listPlayers);
router.get('/export', playersController.exportPlayers);
router.get('/:playerId', playersController.getPlayer);

router.post(
  '/',
  requireLeagueRole([LeagueRole.ORGANIZER]),
  validateBody(playerSchema),
  playersController.createPlayer
);
router.post(
  '/import',
  requireLeagueRole([LeagueRole.ORGANIZER]),
  upload.single('file'),
  playersController.importPlayers
);
router.patch(
  '/:playerId',
  requireLeagueRole([LeagueRole.ORGANIZER]),
  validateBody(playerSchema.partial()),
  playersController.updatePlayer
);
router.delete(
  '/:playerId',
  requireLeagueRole([LeagueRole.ORGANIZER]),
  playersController.deletePlayer
);

export const playerRoutes = router;
