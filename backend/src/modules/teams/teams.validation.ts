import { z } from "zod";

export const leagueTeamParamsSchema = z.object({
  leagueId: z.string().uuid("Invalid league ID"),
  teamId: z.string().uuid("Invalid team ID"),
});

export const createTeamSchema = z.object({
  name: z.string().trim().min(2, "Team name must be at least 2 characters").max(100),
  shortName: z.string().trim().min(2).max(12).optional(),
  logoUrl: z
    .string()
    .trim()
    .url("Logo URL must be a valid URL")
    .optional()
    .or(z.literal("")),
  ownerId: z.string().uuid("Invalid owner user ID").optional(),
  ownerEmail: z.string().trim().email("Valid owner email is required").toLowerCase().optional(),
  initialPurse: z.coerce
    .number()
    .int("Initial purse must be a whole number")
    .positive("Initial purse must be greater than 0"),
});

export const updateTeamSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    shortName: z.string().trim().min(2).max(12).nullable().optional(),
    logoUrl: z
      .string()
      .trim()
      .url("Logo URL must be a valid URL")
      .nullable()
      .optional()
      .or(z.literal("")),
    ownerId: z.string().uuid("Invalid owner user ID").nullable().optional(),
    initialPurse: z.coerce
      .number()
      .int("Initial purse must be a whole number")
      .positive("Initial purse must be greater than 0")
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export const assignCaptainSchema = z.object({
  playerId: z.string().uuid("Invalid player ID").nullable(),
});

export type CreateTeamInput = z.infer<typeof createTeamSchema>;
export type UpdateTeamInput = z.infer<typeof updateTeamSchema>;
export type AssignCaptainInput = z.infer<typeof assignCaptainSchema>;
