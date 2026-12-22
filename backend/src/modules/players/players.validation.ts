import { z } from "zod";

export const leaguePlayerParamsSchema = z.object({
  leagueId: z.string().uuid("Invalid league ID"),
  playerId: z.string().uuid("Invalid player ID"),
});

export const createPlayerSchema = z.object({
  name: z.string().trim().min(2, "Player name must be at least 2 characters").max(120),
  category: z.string().trim().max(60).optional(),
  role: z.string().trim().min(2, "Playing role is required").max(60),
  basePrice: z.coerce
    .number()
    .int("Base price must be a whole number")
    .nonnegative("Base price must be 0 or greater"),
  statistics: z.record(z.unknown()).optional(),
  imageUrl: z
    .string()
    .trim()
    .url("Image URL must be a valid URL")
    .optional()
    .or(z.literal("")),
});

export const bulkCreatePlayersSchema = z.object({
  players: z.array(createPlayerSchema).min(1, "At least one player is required").max(500),
});

export type CreatePlayerInput = z.infer<typeof createPlayerSchema>;
export type BulkCreatePlayersInput = z.infer<typeof bulkCreatePlayersSchema>;
