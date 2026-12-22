import { LeagueStatus } from "@prisma/client";
import { z } from "zod";

export const leagueIdParamSchema = z.object({
  leagueId: z.string().uuid("Invalid league ID"),
});

export const createLeagueSchema = z.object({
  name: z.string().trim().min(2, "League name must be at least 2 characters").max(120),
  season: z.string().trim().max(60).optional(),
  description: z.string().trim().max(1000).optional(),
});

export const updateLeagueSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    season: z.string().trim().max(60).nullable().optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    status: z.nativeEnum(LeagueStatus).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export const listLeaguesQuerySchema = z.object({
  status: z.nativeEnum(LeagueStatus).optional(),
  search: z.string().trim().optional(),
});

export type CreateLeagueInput = z.infer<typeof createLeagueSchema>;
export type UpdateLeagueInput = z.infer<typeof updateLeagueSchema>;
export type ListLeaguesQuery = z.infer<typeof listLeaguesQuerySchema>;
