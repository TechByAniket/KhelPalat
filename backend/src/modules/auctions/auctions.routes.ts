import { LeagueRole } from "@prisma/client";
import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { requireLeagueRole } from "../../middleware/rbac.middleware";
import { validateBody, validateParams } from "../../middleware/validate.middleware";
import { leagueIdParamSchema } from "../leagues/leagues.validation";
import {
  createAuctionHandler,
  deleteAuctionHandler,
  getAuctionByIdHandler,
  listLeagueAuctionsHandler,
  updateAuctionConfigHandler,
} from "./auctions.controller";
import {
  createAuctionSchema,
  leagueAuctionParamsSchema,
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

export default auctionsRouter;
