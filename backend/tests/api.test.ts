import { BiddingMode, LeagueRole, PlayerStatus, UserRole } from "@prisma/client";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import app from "../src/app";
import { prisma } from "../src/config/prisma";
import { registerTestUser, resetTestDatabase } from "./testHelpers";

describe("KhelPalat Core API Integration Tests (Step 22)", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("handles user registration, duplicate checks, login, and protected /me", async () => {
    const admin = await registerTestUser(app, {
      name: "League Admin",
      email: "admin@khelpalat.test",
      role: UserRole.ADMIN,
    });

    expect(admin.token).toBeTruthy();
    expect(admin.user.role).toBe(UserRole.ADMIN);

    await request(app)
      .post("/api/auth/register")
      .send({
        name: "Duplicate Admin",
        email: "admin@khelpalat.test",
        password: "Password123!",
        role: UserRole.ADMIN,
      })
      .expect(409);

    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({
        email: "admin@khelpalat.test",
        password: "Password123!",
      })
      .expect(200);

    expect(loginRes.body.data.token).toBeTruthy();

    await request(app)
      .post("/api/auth/login")
      .send({
        email: "admin@khelpalat.test",
        password: "WrongPassword!",
      })
      .expect(401);

    await request(app).get("/api/auth/me").expect(401);

    const meRes = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${admin.token}`)
      .expect(200);

    expect(meRes.body.data.user.email).toBe("admin@khelpalat.test");
  });

  it("enforces RBAC and manages leagues and league members", async () => {
    const admin = await registerTestUser(app, {
      name: "Organizer",
      email: "org@khelpalat.test",
      role: UserRole.ADMIN,
    });
    const viewer = await registerTestUser(app, {
      name: "Viewer",
      email: "viewer@khelpalat.test",
      role: UserRole.VIEWER,
    });
    const auctioneer = await registerTestUser(app, {
      name: "Auctioneer",
      email: "auc@khelpalat.test",
      role: UserRole.AUCTIONEER,
    });

    await request(app)
      .post("/api/leagues")
      .set("Authorization", `Bearer ${viewer.token}`)
      .send({ name: "Unauthorized League" })
      .expect(403);

    const createLeagueRes = await request(app)
      .post("/api/leagues")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        name: "Gully Premier League",
        season: "2026",
        description: "Turf cricket championship",
      })
      .expect(201);

    const leagueId = createLeagueRes.body.data.league.id as string;

    await request(app)
      .get(`/api/leagues/${leagueId}`)
      .set("Authorization", `Bearer ${viewer.token}`)
      .expect(403);

    const addMemberRes = await request(app)
      .post(`/api/leagues/${leagueId}/members`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        email: auctioneer.user.email,
        role: LeagueRole.AUCTIONEER,
      })
      .expect(201);

    const memberId = addMemberRes.body.data.member.id as string;

    const membersRes = await request(app)
      .get(`/api/leagues/${leagueId}/members`)
      .set("Authorization", `Bearer ${auctioneer.token}`)
      .expect(200);

    expect(membersRes.body.data.members).toHaveLength(2);

    await request(app)
      .patch(`/api/leagues/${leagueId}/members/${memberId}`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ role: LeagueRole.VIEWER })
      .expect(200);

    await request(app)
      .delete(`/api/leagues/${leagueId}/members/${memberId}`)
      .set("Authorization", `Bearer ${admin.token}`)
      .expect(200);
  });

  it("manages teams, purses, players, and auction configuration queue", async () => {
    const admin = await registerTestUser(app, {
      name: "Admin",
      email: "admin2@khelpalat.test",
      role: UserRole.ADMIN,
    });
    const owner = await registerTestUser(app, {
      name: "Team Owner",
      email: "owner@khelpalat.test",
      role: UserRole.TEAM_OWNER,
    });

    const leagueRes = await request(app)
      .post("/api/leagues")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        name: "City Turf Cup",
        season: "S1",
        logoUrl: "https://example.com/league-logo.png",
      })
      .expect(201);
    const leagueId = leagueRes.body.data.league.id as string;
    expect(leagueRes.body.data.league.logoUrl).toBe(
      "https://example.com/league-logo.png"
    );

    const teamRes = await request(app)
      .post(`/api/leagues/${leagueId}/teams`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        name: "Mumbai Strikers",
        shortName: "MS",
        ownerId: owner.user.id,
        initialPurse: 1000000,
      })
      .expect(201);
    const teamId = teamRes.body.data.team.id as string;

    const updatedTeamRes = await request(app)
      .patch(`/api/leagues/${leagueId}/teams/${teamId}`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        name: "Mumbai Strikers",
        shortName: "MS",
        logoUrl: "https://example.com/team-logo.webp",
      })
      .expect(200);
    expect(updatedTeamRes.body.data.team.logoUrl).toBe(
      "https://example.com/team-logo.webp"
    );

    const myTeamsRes = await request(app)
      .get("/api/teams/my-teams")
      .set("Authorization", `Bearer ${owner.token}`)
      .expect(200);
    expect(myTeamsRes.body.data.teams).toHaveLength(1);
    expect(myTeamsRes.body.data.teams[0].remainingPurse).toBe(1000000);
    expect(myTeamsRes.body.data.teams[0].squadSize).toBe(0);

    const teamDetailsRes = await request(app)
      .get(`/api/leagues/${leagueId}/teams/${teamId}`)
      .set("Authorization", `Bearer ${owner.token}`)
      .expect(200);
    expect(teamDetailsRes.body.data.team.transactions).toHaveLength(1);

    const bulkPlayersRes = await request(app)
      .post(`/api/leagues/${leagueId}/players/bulk`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        players: [
          {
            name: "Rohit Sharma",
            category: "Marquee",
            role: "Batsman",
            basePrice: 100000,
            statistics: { matches: 50, runs: 2100 },
          },
          {
            name: "Jasprit Bumrah",
            category: "Marquee",
            role: "Bowler",
            basePrice: 100000,
            statistics: { matches: 45, wickets: 78 },
          },
        ],
      })
      .expect(201);
    expect(bulkPlayersRes.body.data.count).toBe(2);

    const listPlayersRes = await request(app)
      .get(`/api/leagues/${leagueId}/players?role=Bowler&status=${PlayerStatus.AVAILABLE}`)
      .set("Authorization", `Bearer ${owner.token}`)
      .expect(200);
    expect(listPlayersRes.body.data.players).toHaveLength(1);
    expect(listPlayersRes.body.data.summary.total).toBe(2);

    const auctionRes = await request(app)
      .post(`/api/leagues/${leagueId}/auctions`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        name: "Main Season Auction",
        biddingMode: BiddingMode.TEAM_OWNER,
        bidIncrement: 10000,
        timerSeconds: 30,
        extensionSeconds: 10,
        maxSquadSize: 15,
      })
      .expect(201);
    const auctionId = auctionRes.body.data.auction.id as string;

    const addLotsRes = await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/lots`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ addAllAvailable: true })
      .expect(201);

    const lots = addLotsRes.body.data.lots as Array<{ id: string; lotNumber: number }>;
    expect(lots).toHaveLength(2);
    expect(lots.map((l) => l.lotNumber)).toEqual([1, 2]);

    const reorderRes = await request(app)
      .patch(`/api/leagues/${leagueId}/auctions/${auctionId}/lots/reorder`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ lotIds: [lots[1].id, lots[0].id] })
      .expect(200);

    expect(reorderRes.body.data.lots[0].id).toBe(lots[1].id);
    expect(reorderRes.body.data.lots[0].lotNumber).toBe(1);
  });

  it("supports direct pre-auction team captain assignment without purse deduction and excludes captains from auctions", async () => {
    const admin = await registerTestUser(app, {
      name: "Captain Admin",
      email: "capadmin@khelpalat.test",
      role: UserRole.ADMIN,
    });
    const owner = await registerTestUser(app, {
      name: "Captain Owner",
      email: "capowner@khelpalat.test",
      role: UserRole.TEAM_OWNER,
    });

    const league1Res = await request(app)
      .post("/api/leagues")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ name: "Captain League 1", season: "2026" })
      .expect(201);
    const league1Id = league1Res.body.data.league.id as string;

    const league2Res = await request(app)
      .post("/api/leagues")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ name: "Captain League 2", season: "2026" })
      .expect(201);
    const league2Id = league2Res.body.data.league.id as string;

    const teamARes = await request(app)
      .post(`/api/leagues/${league1Id}/teams`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        name: "Alpha Titans",
        shortName: "AT",
        ownerId: owner.user.id,
        initialPurse: 1000000,
      })
      .expect(201);
    const teamAId = teamARes.body.data.team.id as string;

    const teamBRes = await request(app)
      .post(`/api/leagues/${league1Id}/teams`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        name: "Beta Royals",
        shortName: "BR",
        initialPurse: 1000000,
      })
      .expect(201);
    const teamBId = teamBRes.body.data.team.id as string;

    const league2TeamRes = await request(app)
      .post(`/api/leagues/${league2Id}/teams`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        name: "Gamma Warriors",
        shortName: "GW",
        initialPurse: 1000000,
      })
      .expect(201);
    const league2TeamId = league2TeamRes.body.data.team.id as string;

    const l1PlayersRes = await request(app)
      .post(`/api/leagues/${league1Id}/players/bulk`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        players: [
          { name: "MS Dhoni", role: "Wicket-Keeper", basePrice: 200000 },
          { name: "Virat Kohli", role: "Batsman", basePrice: 200000 },
          { name: "Hardik Pandya", role: "All-Rounder", basePrice: 150000 },
        ],
      })
      .expect(201);
    expect(l1PlayersRes.body.data.count).toBe(3);

    const l1ListRes = await request(app)
      .get(`/api/leagues/${league1Id}/players`)
      .set("Authorization", `Bearer ${admin.token}`)
      .expect(200);
    const l1Players = l1ListRes.body.data.players as Array<{ id: string; name: string }>;
    const dhoni = l1Players.find((p) => p.name === "MS Dhoni")!;
    const virat = l1Players.find((p) => p.name === "Virat Kohli")!;
    const hardik = l1Players.find((p) => p.name === "Hardik Pandya")!;

    const l2PlayerRes = await request(app)
      .post(`/api/leagues/${league2Id}/players`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ name: "Sanju Samson", role: "Wicket-Keeper", basePrice: 150000 })
      .expect(201);
    const sanjuId = l2PlayerRes.body.data.player.id as string;

    // 1. Assign MS Dhoni as Team A captain (no purse deducted, squadSize = 1)
    const assignARes = await request(app)
      .put(`/api/leagues/${league1Id}/teams/${teamAId}/captain`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ playerId: dhoni.id })
      .expect(200);
    expect(assignARes.body.data.team.captainId).toBe(dhoni.id);
    expect(assignARes.body.data.team.captain.name).toBe("MS Dhoni");
    expect(assignARes.body.data.team.remainingPurse).toBe(1000000);
    expect(assignARes.body.data.team.squadSize).toBe(1);

    // 2. Verify captain in team details and /my-teams, and zero extra transactions
    const teamADetailRes = await request(app)
      .get(`/api/leagues/${league1Id}/teams/${teamAId}`)
      .set("Authorization", `Bearer ${owner.token}`)
      .expect(200);
    expect(teamADetailRes.body.data.team.captain.id).toBe(dhoni.id);
    expect(teamADetailRes.body.data.team.transactions).toHaveLength(1);
    expect(teamADetailRes.body.data.team.remainingPurse).toBe(1000000);

    const myTeamsRes = await request(app)
      .get("/api/teams/my-teams")
      .set("Authorization", `Bearer ${owner.token}`)
      .expect(200);
    expect(myTeamsRes.body.data.teams[0].captain.id).toBe(dhoni.id);
    expect(myTeamsRes.body.data.teams[0].squadSize).toBe(1);

    // 3. Cannot assign the same player to Team B in the same league
    await request(app)
      .put(`/api/leagues/${league1Id}/teams/${teamBId}/captain`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ playerId: dhoni.id })
      .expect(409);

    // 4. Cannot assign a captain from another league
    await request(app)
      .put(`/api/leagues/${league1Id}/teams/${teamBId}/captain`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ playerId: sanjuId })
      .expect(404);

    // Independent captain in League 2 succeeds
    const assignL2Res = await request(app)
      .put(`/api/leagues/${league2Id}/teams/${league2TeamId}/captain`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ playerId: sanjuId })
      .expect(200);
    expect(assignL2Res.body.data.team.captainId).toBe(sanjuId);

    // 5. Captain is excluded from player summary counts and auction lot creation
    const summaryCheckRes = await request(app)
      .get(`/api/leagues/${league1Id}/players`)
      .set("Authorization", `Bearer ${admin.token}`)
      .expect(200);
    expect(summaryCheckRes.body.data.summary.captains).toBe(1);
    expect(summaryCheckRes.body.data.summary.AVAILABLE).toBe(2);

    const auctionRes = await request(app)
      .post(`/api/leagues/${league1Id}/auctions`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        name: "Captain Exclusion Auction",
        biddingMode: BiddingMode.AUCTIONEER,
        bidIncrement: 10000,
        timerSeconds: 30,
        extensionSeconds: 10,
        maxSquadSize: 15,
      })
      .expect(201);
    const auctionId = auctionRes.body.data.auction.id as string;

    // Manual add of captain is rejected
    await request(app)
      .post(`/api/leagues/${league1Id}/auctions/${auctionId}/lots`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ playerIds: [dhoni.id] })
      .expect(400);

    // addAllAvailable only adds Virat Kohli & Hardik Pandya (excludes MS Dhoni)
    const addAvailableRes = await request(app)
      .post(`/api/leagues/${league1Id}/auctions/${auctionId}/lots`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ addAllAvailable: true })
      .expect(201);
    const addedPlayerIds = (
      addAvailableRes.body.data.lots as Array<{ playerId: string }>
    ).map((l) => l.playerId);
    expect(addedPlayerIds).toHaveLength(2);
    expect(addedPlayerIds).not.toContain(dhoni.id);
    expect(addedPlayerIds).toContain(virat.id);
    expect(addedPlayerIds).toContain(hardik.id);

    // 6. Replace Team A captain (Hardik replaces Dhoni) -> also cleans any PENDING lot for Hardik
    const replaceRes = await request(app)
      .put(`/api/leagues/${league1Id}/teams/${teamAId}/captain`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ playerId: hardik.id })
      .expect(200);
    expect(replaceRes.body.data.team.captainId).toBe(hardik.id);

    const auctionAfterReplaceRes = await request(app)
      .get(`/api/leagues/${league1Id}/auctions/${auctionId}`)
      .set("Authorization", `Bearer ${admin.token}`)
      .expect(200);
    const remainingLots = auctionAfterReplaceRes.body.data.auction.lots as Array<{
      playerId: string;
    }>;
    expect(remainingLots.map((l) => l.playerId)).toEqual([virat.id]);

    // Clear Team A captain
    const clearRes = await request(app)
      .put(`/api/leagues/${league1Id}/teams/${teamAId}/captain`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ playerId: null })
      .expect(200);
    expect(clearRes.body.data.team.captainId).toBeNull();
    expect(clearRes.body.data.team.squadSize).toBe(0);
  });
});
