import { LeagueRole, LeagueStatus } from "@prisma/client";
import { z } from "zod";

export const leagueIdParamSchema = z.object({
  leagueId: z.string().uuid("Invalid league ID"),
});

export const leagueMemberParamSchema = z.object({
  leagueId: z.string().uuid("Invalid league ID"),
  memberId: z.string().uuid("Invalid member ID"),
});

export const createLeagueSchema = z.object({
  name: z.string().trim().min(2, "League name must be at least 2 characters").max(120),
  season: z.string().trim().max(60).optional(),
  description: z.string().trim().max(1000).optional(),
  logoUrl: z
    .string()
    .trim()
    .url("Logo URL must be a valid URL")
    .optional()
    .or(z.literal("")),
});

export const updateLeagueSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    season: z.string().trim().max(60).nullable().optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    logoUrl: z
      .string()
      .trim()
      .url("Logo URL must be a valid URL")
      .nullable()
      .optional()
      .or(z.literal("")),
    status: z.nativeEnum(LeagueStatus).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export const listLeaguesQuerySchema = z.object({
  status: z.nativeEnum(LeagueStatus).optional(),
  search: z.string().trim().optional(),
});

export const addLeagueMemberSchema = z
  .object({
    userId: z.string().uuid("Invalid user ID").optional(),
    email: z.string().trim().email("Valid email is required").toLowerCase().optional(),
    role: z.nativeEnum(LeagueRole),
  })
  .refine((data) => Boolean(data.userId || data.email), {
    message: "Either userId or email must be provided",
  });

export const updateLeagueMemberSchema = z.object({
  role: z.nativeEnum(LeagueRole),
});

export const listLeagueMembersQuerySchema = z.object({
  role: z.nativeEnum(LeagueRole).optional(),
});

export type CreateLeagueInput = z.infer<typeof createLeagueSchema>;
export type UpdateLeagueInput = z.infer<typeof updateLeagueSchema>;
export type ListLeaguesQuery = z.infer<typeof listLeaguesQuerySchema>;
export type AddLeagueMemberInput = z.infer<typeof addLeagueMemberSchema>;
export type UpdateLeagueMemberInput = z.infer<typeof updateLeagueMemberSchema>;
export type ListLeagueMembersQuery = z.infer<typeof listLeagueMembersQuerySchema>;
