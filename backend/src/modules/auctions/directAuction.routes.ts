import { LeagueRole, UserRole } from "@prisma/client";
import { NextFunction, Request, Response, Router } from "express";
import { prisma } from "../../config/prisma";
import { authenticate } from "../../middleware/auth.middleware";
import { validateParams } from "../../middleware/validate.middleware";
import { AppError } from "../../utils/errors";
import { getLiveAuctionState } from "./auctionEngine.service";
import { z } from "zod";

const directAuctionParamSchema = z.object({
  auctionId: z.string().uuid("Invalid auction ID"),
});

export const directAuctionRouter = Router();

directAuctionRouter.use(authenticate);

directAuctionRouter.get(
  "/:auctionId/state",
  validateParams(directAuctionParamSchema),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError("Authentication required", 401, "UNAUTHORIZED");
      }

      const auctionId = String(req.params.auctionId);
      const auction = await prisma.auction.findUnique({
        where: { id: auctionId },
        include: {
          league: { select: { id: true, createdBy: true } },
        },
      });

      if (!auction) {
        throw new AppError("Auction not found", 404, "AUCTION_NOT_FOUND");
      }

      if (
        req.user.role !== UserRole.ADMIN &&
        auction.league.createdBy !== req.user.userId
      ) {
        const member = await prisma.leagueMember.findUnique({
          where: {
            leagueId_userId: {
              leagueId: auction.leagueId,
              userId: req.user.userId,
            },
          },
          select: { role: true },
        });
        if (!member) {
          throw new AppError(
            "Insufficient league permissions",
            403,
            "FORBIDDEN"
          );
        }
        req.leagueRole = member.role as LeagueRole;
      }

      const state = await getLiveAuctionState(auction.leagueId, auction.id);
      res.status(200).json({
        success: true,
        data: state,
      });
    } catch (err) {
      next(err);
    }
  }
);
