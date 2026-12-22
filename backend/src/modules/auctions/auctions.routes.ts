import { LeagueRole } from "@prisma/client";
import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { requireLeagueRole } from "../../middleware/rbac.middleware";
import { validateBody, validateParams } from "../../middleware/validate.middleware";
import { leagueIdParamSchema } from "../leagues/leagues.validation";
import {
  activateNextLotHandler,
  addPlayersToAuctionHandler,
  createAuctionHandler,
  deleteAuctionHandler,
  getAuctionByIdHandler,
  getLiveAuctionStateHandler,
  listAuctionBidsHandler,
  listAuctionLotsHandler,
  listLeagueAuctionsHandler,
  pauseAuctionHandler,
  placeBidHandler,
  removeAuctionLotHandler,
  reorderAuctionLotsHandler,
  resumeAuctionHandler,
  startAuctionHandler,
  updateAuctionConfigHandler,
} from "./auctions.controller";
import {
  addAuctionLotsSchema,
  createAuctionSchema,
  leagueAuctionLotParamsSchema,
  leagueAuctionParamsSchema,
  placeBidSchema,
  reorderLotsSchema,
  updateAuctionSchema,
} from "./auctions.validation";

const auctionsRouter = Router({ mergeParams: true });

auctionsRouter.use(authenticate);

auctionsRouter.get(
  "/",
  validateParams(leagueIdParamSchema),
  requireLeagueRole([
    LeagueRole.ADMIN,
    LeagueRole.AUCTIONEER,
    LeagueRole.TEAM_OWNER,
    LeagueRole.VIEWER,
  ]),
  listLeagueAuctionsHandler
);

auctionsRouter.get(
  "/:auctionId",
  validateParams(leagueAuctionParamsSchema),
  requireLeagueRole([
    LeagueRole.ADMIN,
    LeagueRole.AUCTIONEER,
    LeagueRole.TEAM_OWNER,
    LeagueRole.VIEWER,
  ]),
  getAuctionByIdHandler
);

auctionsRouter.post(
  "/",
  validateParams(leagueIdParamSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  validateBody(createAuctionSchema),
  createAuctionHandler
);

auctionsRouter.patch(
  "/:auctionId",
  validateParams(leagueAuctionParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  validateBody(updateAuctionSchema),
  updateAuctionConfigHandler
);

auctionsRouter.delete(
  "/:auctionId",
  validateParams(leagueAuctionParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  deleteAuctionHandler
);

auctionsRouter.get(
  "/:auctionId/lots",
  validateParams(leagueAuctionParamsSchema),
  requireLeagueRole([
    LeagueRole.ADMIN,
    LeagueRole.AUCTIONEER,
    LeagueRole.TEAM_OWNER,
    LeagueRole.VIEWER,
  ]),
  listAuctionLotsHandler
);

auctionsRouter.post(
  "/:auctionId/lots",
  validateParams(leagueAuctionParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  validateBody(addAuctionLotsSchema),
  addPlayersToAuctionHandler
);

auctionsRouter.patch(
  "/:auctionId/lots/reorder",
  validateParams(leagueAuctionParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  validateBody(reorderLotsSchema),
  reorderAuctionLotsHandler
);

auctionsRouter.delete(
  "/:auctionId/lots/:lotId",
  validateParams(leagueAuctionLotParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  removeAuctionLotHandler
);

auctionsRouter.get(
  "/:auctionId/state",
  validateParams(leagueAuctionParamsSchema),
  requireLeagueRole([
    LeagueRole.ADMIN,
    LeagueRole.AUCTIONEER,
    LeagueRole.TEAM_OWNER,
    LeagueRole.VIEWER,
  ]),
  getLiveAuctionStateHandler
);

auctionsRouter.post(
  "/:auctionId/start",
  validateParams(leagueAuctionParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN, LeagueRole.AUCTIONEER]),
  startAuctionHandler
);

auctionsRouter.post(
  "/:auctionId/pause",
  validateParams(leagueAuctionParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN, LeagueRole.AUCTIONEER]),
  pauseAuctionHandler
);

auctionsRouter.post(
  "/:auctionId/resume",
  validateParams(leagueAuctionParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN, LeagueRole.AUCTIONEER]),
  resumeAuctionHandler
);

auctionsRouter.post(
  "/:auctionId/next-lot",
  validateParams(leagueAuctionParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN, LeagueRole.AUCTIONEER]),
  activateNextLotHandler
);

auctionsRouter.get(
  "/:auctionId/bids",
  validateParams(leagueAuctionParamsSchema),
  requireLeagueRole([
    LeagueRole.ADMIN,
    LeagueRole.AUCTIONEER,
    LeagueRole.TEAM_OWNER,
    LeagueRole.VIEWER,
  ]),
  listAuctionBidsHandler
);

auctionsRouter.post(
  "/:auctionId/bids",
  validateParams(leagueAuctionParamsSchema),
  requireLeagueRole([
    LeagueRole.ADMIN,
    LeagueRole.AUCTIONEER,
    LeagueRole.TEAM_OWNER,
  ]),
  validateBody(placeBidSchema),
  placeBidHandler
);

export default auctionsRouter;
