import { LeagueRole } from "@prisma/client";
import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { requireLeagueRole } from "../../middleware/rbac.middleware";
import { validateBody, validateParams } from "../../middleware/validate.middleware";
import { leagueIdParamSchema } from "../leagues/leagues.validation";
import {
  bulkCreatePlayersHandler,
  createPlayerHandler,
} from "./players.controller";
import {
  bulkCreatePlayersSchema,
  createPlayerSchema,
} from "./players.validation";

const playersRouter = Router({ mergeParams: true });

playersRouter.use(authenticate);

playersRouter.post(
  "/",
  validateParams(leagueIdParamSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  validateBody(createPlayerSchema),
  createPlayerHandler
);

playersRouter.post(
  "/bulk",
  validateParams(leagueIdParamSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  validateBody(bulkCreatePlayersSchema),
  bulkCreatePlayersHandler
);

export default playersRouter;
