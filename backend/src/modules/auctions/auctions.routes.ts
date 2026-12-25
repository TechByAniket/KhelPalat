import { LeagueRole } from "@prisma/client";
import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { requireLeagueRole } from "../../middleware/rbac.middleware";
import { validateBody, validateParams } from "../../middleware/validate.middleware";
import { leagueIdParamSchema } from "../leagues/leagues.validation";
import {
  activateNextLotHandler,
  addPlayersToAuctionHandler,
  completeAuctionHandler,
  createAuctionHandler,
  deleteAuctionHandler,
  finalizeLotHandler,
  generateAuctionOrderHandler,
  getAuctionByIdHandler,
  getLiveAuctionStateHandler,
  listAuctionBidsHandler,
  listAuctionLotsHandler,
  listLeagueAuctionsHandler,
  markLotSoldHandler,
  markLotUnsoldHandler,
  overrideBidHandler,
  pauseAuctionHandler,
  placeBidHandler,
  reauctionUnsoldHandler,
  removeAuctionLotHandler,
  reorderAuctionLotsHandler,
  resetAuctionHandler,
  resumeAuctionHandler,
  startAuctionHandler,
  undoBidHandler,
  updateAuctionConfigHandler,
} from "./auctions.controller";
import {
  addAuctionLotsSchema,
  createAuctionSchema,
  finalizeLotSchema,
  leagueAuctionLotParamsSchema,
  leagueAuctionParamsSchema,
  overrideBidSchema,
  placeBidSchema,
  reauctionSchema,
  reorderLotsSchema,
  undoBidSchema,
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

auctionsRouter.post(
  "/:auctionId/generate-order",
  validateParams(leagueAuctionParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  generateAuctionOrderHandler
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

auctionsRouter.post(
  "/:auctionId/finalize",
  validateParams(leagueAuctionParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN, LeagueRole.AUCTIONEER]),
  validateBody(finalizeLotSchema),
  finalizeLotHandler
);

auctionsRouter.post(
  "/:auctionId/sold",
  validateParams(leagueAuctionParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN, LeagueRole.AUCTIONEER]),
  validateBody(finalizeLotSchema),
  markLotSoldHandler
);

auctionsRouter.post(
  "/:auctionId/unsold",
  validateParams(leagueAuctionParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN, LeagueRole.AUCTIONEER]),
  validateBody(finalizeLotSchema),
  markLotUnsoldHandler
);

auctionsRouter.post(
  "/:auctionId/reauction",
  validateParams(leagueAuctionParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN, LeagueRole.AUCTIONEER]),
  validateBody(reauctionSchema),
  reauctionUnsoldHandler
);

auctionsRouter.post(
  "/:auctionId/complete",
  validateParams(leagueAuctionParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN, LeagueRole.AUCTIONEER]),
  completeAuctionHandler
);

auctionsRouter.post(
  "/:auctionId/override-bid",
  validateParams(leagueAuctionParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN, LeagueRole.AUCTIONEER]),
  validateBody(overrideBidSchema),
  overrideBidHandler
);

auctionsRouter.post(
  "/:auctionId/undo-bid",
  validateParams(leagueAuctionParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN, LeagueRole.AUCTIONEER]),
  validateBody(undoBidSchema),
  undoBidHandler
);

auctionsRouter.post(
  "/:auctionId/reset",
  validateParams(leagueAuctionParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN, LeagueRole.AUCTIONEER]),
  resetAuctionHandler
);

export default auctionsRouter;
