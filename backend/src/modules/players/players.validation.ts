import { PlayerStatus } from "@prisma/client";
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

export const listPlayersQuerySchema = z.object({
  search: z.string().trim().optional(),
  role: z.string().trim().optional(),
  category: z.string().trim().optional(),
  status: z.nativeEnum(PlayerStatus).optional(),
  soldToTeamId: z.string().uuid("Invalid team ID").optional(),
});

export const updatePlayerSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    category: z.string().trim().max(60).nullable().optional(),
    role: z.string().trim().min(2).max(60).optional(),
    basePrice: z.coerce
      .number()
      .int("Base price must be a whole number")
      .nonnegative("Base price must be 0 or greater")
      .optional(),
    statistics: z.record(z.unknown()).nullable().optional(),
    imageUrl: z
      .string()
      .trim()
      .url("Image URL must be a valid URL")
      .nullable()
      .optional()
      .or(z.literal("")),
    status: z.nativeEnum(PlayerStatus).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export const uploadPlayerPhotoSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  contentType: z.enum([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/gif",
  ]),
  dataUrl: z.string().min(20, "Image payload is required"),
});

export type CreatePlayerInput = z.infer<typeof createPlayerSchema>;
export type BulkCreatePlayersInput = z.infer<typeof bulkCreatePlayersSchema>;
export type ListPlayersQuery = z.infer<typeof listPlayersQuerySchema>;
export type UpdatePlayerInput = z.infer<typeof updatePlayerSchema>;
export type UploadPlayerPhotoInput = z.infer<typeof uploadPlayerPhotoSchema>;
