import { LeagueRole } from "@prisma/client";
import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { requireLeagueRole } from "../../middleware/rbac.middleware";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../middleware/validate.middleware";
import { leagueIdParamSchema } from "../leagues/leagues.validation";
import {
  bulkCreatePlayersHandler,
  createPlayerHandler,
  deletePlayerHandler,
  getPlayerByIdHandler,
  listPlayersHandler,
  updatePlayerHandler,
  uploadPlayerPhotoHandler,
} from "./players.controller";
import {
  bulkCreatePlayersSchema,
  createPlayerSchema,
  leaguePlayerParamsSchema,
  listPlayersQuerySchema,
  updatePlayerSchema,
  uploadPlayerPhotoSchema,
} from "./players.validation";

const playersRouter = Router({ mergeParams: true });

playersRouter.use(authenticate);

playersRouter.get(
  "/",
  validateParams(leagueIdParamSchema),
  requireLeagueRole([
    LeagueRole.ADMIN,
    LeagueRole.AUCTIONEER,
    LeagueRole.TEAM_OWNER,
    LeagueRole.VIEWER,
  ]),
  validateQuery(listPlayersQuerySchema),
  listPlayersHandler
);

playersRouter.get(
  "/:playerId",
  validateParams(leaguePlayerParamsSchema),
  requireLeagueRole([
    LeagueRole.ADMIN,
    LeagueRole.AUCTIONEER,
    LeagueRole.TEAM_OWNER,
    LeagueRole.VIEWER,
  ]),
  getPlayerByIdHandler
);

playersRouter.post(
  "/",
  validateParams(leagueIdParamSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  validateBody(createPlayerSchema),
  createPlayerHandler
);

playersRouter.post(
  "/photo",
  validateParams(leagueIdParamSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  validateBody(uploadPlayerPhotoSchema),
  uploadPlayerPhotoHandler
);

playersRouter.post(
  "/bulk",
  validateParams(leagueIdParamSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  validateBody(bulkCreatePlayersSchema),
  bulkCreatePlayersHandler
);

playersRouter.patch(
  "/:playerId",
  validateParams(leaguePlayerParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  validateBody(updatePlayerSchema),
  updatePlayerHandler
);

playersRouter.delete(
  "/:playerId",
  validateParams(leaguePlayerParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  deletePlayerHandler
);

export default playersRouter;
