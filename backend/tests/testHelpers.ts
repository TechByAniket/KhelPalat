import type { Express } from "express";
import request from "supertest";
import { UserRole } from "@prisma/client";
import { prisma } from "../src/config/prisma";

export async function resetTestDatabase(): Promise<void> {
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      bids,
      team_transactions,
      auction_lots,
      auctions,
      players,
      team_members,
      teams,
      league_members,
      leagues,
      users
    RESTART IDENTITY CASCADE
  `);
}

export async function registerTestUser(
  app: Express,
  input: {
    name: string;
    email: string;
    password?: string;
    role: UserRole;
  }
): Promise<{
  token: string;
  user: { id: string; name: string; email: string; role: UserRole };
}> {
  const res = await request(app)
    .post("/api/auth/register")
    .send({
      name: input.name,
      email: input.email,
      password: input.password ?? "Password123!",
      role: input.role,
    })
    .expect(201);

  return res.body.data;
}
