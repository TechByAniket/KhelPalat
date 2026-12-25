import { BiddingMode } from "@prisma/client";
import { z } from "zod";

export const leagueAuctionParamsSchema = z.object({
  leagueId: z.string().uuid("Invalid league ID"),
  auctionId: z.string().uuid("Invalid auction ID"),
});

export const leagueAuctionLotParamsSchema = z.object({
  leagueId: z.string().uuid("Invalid league ID"),
  auctionId: z.string().uuid("Invalid auction ID"),
  lotId: z.string().uuid("Invalid lot ID"),
});

export const createAuctionSchema = z
  .object({
    name: z.string().trim().min(2, "Auction name must be at least 2 characters").max(120),
    biddingMode: z.nativeEnum(BiddingMode),
    bidIncrement: z.coerce
      .number()
      .int("Bid increment must be a whole number")
      .positive("Bid increment must be greater than 0")
      .default(100000),
    useBidSlabs: z.boolean().optional().default(false),
    maxBidAmount: z.coerce
      .number()
      .int("Maximum bid must be a whole number")
      .positive("Maximum bid must be greater than 0")
      .nullable()
      .optional(),
    timerSeconds: z.coerce.number().int().min(0).max(300).default(0),
    extensionSeconds: z.coerce.number().int().min(0).max(120).default(0),
    minSquadSize: z.coerce.number().int().min(1).max(50).optional(),
    maxSquadSize: z.coerce.number().int().min(1).max(50).optional(),
  })
  .refine(
    (d) =>
      d.minSquadSize === undefined ||
      d.maxSquadSize === undefined ||
      d.maxSquadSize >= d.minSquadSize,
    {
      message: "maxSquadSize must be greater than or equal to minSquadSize",
      path: ["maxSquadSize"],
    }
  );

export const updateAuctionSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    biddingMode: z.nativeEnum(BiddingMode).optional(),
    bidIncrement: z.coerce
      .number()
      .int("Bid increment must be a whole number")
      .positive("Bid increment must be greater than 0")
      .optional(),
    useBidSlabs: z.boolean().optional(),
    maxBidAmount: z.coerce
      .number()
      .int("Maximum bid must be a whole number")
      .positive("Maximum bid must be greater than 0")
      .nullable()
      .optional(),
    timerSeconds: z.coerce.number().int().min(0).max(300).optional(),
    extensionSeconds: z.coerce.number().int().min(0).max(120).optional(),
    minSquadSize: z.coerce.number().int().min(1).max(50).nullable().optional(),
    maxSquadSize: z.coerce.number().int().min(1).max(50).nullable().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: "At least one field must be provided for update",
  });

export const addAuctionLotsSchema = z
  .object({
    playerIds: z.array(z.string().uuid("Invalid player ID")).min(1).max(500).optional(),
    addAllAvailable: z.boolean().optional(),
    randomize: z.boolean().optional().default(true),
  })
  .refine(
    (d) => (d.playerIds && d.playerIds.length > 0) || d.addAllAvailable === true,
    {
      message: "Provide playerIds or set addAllAvailable to true",
    }
  );

export const reorderLotsSchema = z.object({
  lotIds: z.array(z.string().uuid("Invalid lot ID")).min(1, "lotIds cannot be empty"),
});

export const placeBidSchema = z.object({
  teamId: z.string().uuid("Invalid team ID").optional(),
  lotId: z.string().uuid("Invalid lot ID").optional(),
  expectedCurrentBid: z.coerce
    .number()
    .int("expectedCurrentBid must be a whole number")
    .nonnegative("expectedCurrentBid must be 0 or greater")
    .optional(),
  amount: z.coerce
    .number()
    .int("Bid amount must be a whole number")
    .positive("Bid amount must be greater than 0")
    .optional(),
});

export const finalizeLotSchema = z.object({
  lotId: z.string().uuid("Invalid lot ID").optional(),
  autoAdvance: z.boolean().optional().default(true),
});

export const reauctionSchema = z.object({
  playerIds: z.array(z.string().uuid("Invalid player ID")).min(1).max(500).optional(),
});

export const overrideBidSchema = z
  .object({
    lotId: z.string().uuid("Invalid lot ID").optional(),
    teamId: z.string().uuid("Invalid team ID").nullable(),
    amount: z.coerce
      .number()
      .int("Bid amount must be a whole number")
      .nonnegative("Bid amount must be 0 or greater"),
  })
  .refine(
    (d) =>
      (d.teamId === null && d.amount === 0) ||
      (d.teamId !== null && d.amount > 0),
    {
      message: "Provide a team and positive amount, or clear team with amount 0",
      path: ["amount"],
    }
  );

export const undoBidSchema = z.object({
  lotId: z.string().uuid("Invalid lot ID").optional(),
});

export type CreateAuctionInput = z.infer<typeof createAuctionSchema>;
export type UpdateAuctionInput = z.infer<typeof updateAuctionSchema>;
export type AddAuctionLotsInput = z.infer<typeof addAuctionLotsSchema>;
export type ReorderLotsInput = z.infer<typeof reorderLotsSchema>;
export type PlaceBidInput = z.infer<typeof placeBidSchema>;
export type FinalizeLotInput = z.infer<typeof finalizeLotSchema>;
export type ReauctionInput = z.infer<typeof reauctionSchema>;
export type OverrideBidInput = z.infer<typeof overrideBidSchema>;
export type UndoBidInput = z.infer<typeof undoBidSchema>;
