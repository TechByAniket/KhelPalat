import http from "node:http";
import { AddressInfo } from "node:net";
import {
  AuctionStatus,
  BiddingMode,
  LeagueRole,
  LotStatus,
  PlayerStatus,
  TransactionType,
  UserRole,
} from "@prisma/client";
import { io as ioClient, Socket } from "socket.io-client";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import app from "../src/app";
import { prisma } from "../src/config/prisma";
import { clearAllAuctionTimers } from "../src/modules/auctions/timerManager";
import { closeSocketServer, initSocketServer } from "../src/sockets/socketServer";
import { registerTestUser, resetTestDatabase } from "./testHelpers";

async function setupAuctionFixture(biddingMode: BiddingMode, timerSeconds = 30) {
  const admin = await registerTestUser(app, {
    name: "Admin",
    email: "admin@auction.test",
    role: UserRole.ADMIN,
  });
  const auctioneer = await registerTestUser(app, {
    name: "Auctioneer",
    email: "auctioneer@auction.test",
    role: UserRole.AUCTIONEER,
  });
  const owner1 = await registerTestUser(app, {
    name: "Owner One",
    email: "owner1@auction.test",
    role: UserRole.TEAM_OWNER,
  });
  const owner2 = await registerTestUser(app, {
    name: "Owner Two",
    email: "owner2@auction.test",
    role: UserRole.TEAM_OWNER,
  });

  const leagueRes = await request(app)
    .post("/api/leagues")
    .set("Authorization", `Bearer ${admin.token}`)
    .send({ name: "Test Auction League", season: "2026" })
    .expect(201);
  const leagueId = leagueRes.body.data.league.id as string;

  await request(app)
    .post(`/api/leagues/${leagueId}/members`)
    .set("Authorization", `Bearer ${admin.token}`)
    .send({ userId: auctioneer.user.id, role: LeagueRole.AUCTIONEER })
    .expect(201);

  const team1Res = await request(app)
    .post(`/api/leagues/${leagueId}/teams`)
    .set("Authorization", `Bearer ${admin.token}`)
    .send({
      name: "Royal Lions",
      shortName: "RL",
      ownerId: owner1.user.id,
      initialPurse: 500000,
    })
    .expect(201);

  const team2Res = await request(app)
    .post(`/api/leagues/${leagueId}/teams`)
    .set("Authorization", `Bearer ${admin.token}`)
    .send({
      name: "Super Kings",
      shortName: "SK",
      ownerId: owner2.user.id,
      initialPurse: 500000,
    })
    .expect(201);

  const playersRes = await request(app)
    .post(`/api/leagues/${leagueId}/players/bulk`)
    .set("Authorization", `Bearer ${admin.token}`)
    .send({
      players: [
        { name: "Player One", role: "Batsman", basePrice: 100000 },
        { name: "Player Two", role: "Bowler", basePrice: 150000 },
      ],
    })
    .expect(201);

  const auctionRes = await request(app)
    .post(`/api/leagues/${leagueId}/auctions`)
    .set("Authorization", `Bearer ${admin.token}`)
    .send({
      name: "Championship Auction",
      biddingMode,
      bidIncrement: 25000,
      timerSeconds,
      extensionSeconds: 5,
      maxSquadSize: 5,
    })
    .expect(201);

  const auctionId = auctionRes.body.data.auction.id as string;

  await request(app)
    .post(`/api/leagues/${leagueId}/auctions/${auctionId}/lots`)
    .set("Authorization", `Bearer ${admin.token}`)
    .send({ addAllAvailable: true, randomize: false })
    .expect(201);

  return {
    admin,
    auctioneer,
    owner1,
    owner2,
    leagueId,
    team1Id: team1Res.body.data.team.id as string,
    team2Id: team2Res.body.data.team.id as string,
    players: playersRes.body.data.players as Array<{ id: string; name: string }>,
    auctionId,
  };
}

describe("KhelPalat Auction Engine & Real-Time Tests (Step 23)", () => {
  beforeEach(async () => {
    clearAllAuctionTimers();
    await resetTestDatabase();
  });

  afterAll(async () => {
    clearAllAuctionTimers();
    await closeSocketServer();
    await prisma.$disconnect();
  });

  it("supports TEAM_OWNER bidding, sold/unsold flows, purse deductions, and re-auctioning", async () => {
    const f = await setupAuctionFixture(BiddingMode.TEAM_OWNER);

    const startRes = await request(app)
      .post(`/api/leagues/${f.leagueId}/auctions/${f.auctionId}/start`)
      .set("Authorization", `Bearer ${f.auctioneer.token}`)
      .expect(200);

    expect(startRes.body.data.auction.status).toBe(AuctionStatus.LIVE);
    const firstLotId = startRes.body.data.auction.currentLot.id as string;

    // Owner 1 places opening bid at base price (100000)
    const bid1 = await request(app)
      .post(`/api/leagues/${f.leagueId}/auctions/${f.auctionId}/bids`)
      .set("Authorization", `Bearer ${f.owner1.token}`)
      .send({ lotId: firstLotId })
      .expect(201);
    expect(bid1.body.data.bid.amount).toBe(100000);
    expect(bid1.body.data.bid.teamId).toBe(f.team1Id);
    expect(bid1.body.data.bid.placedBy).toBe(f.owner1.user.id);

    // Owner 1 cannot bid for Team 2
    await request(app)
      .post(`/api/leagues/${f.leagueId}/auctions/${f.auctionId}/bids`)
      .set("Authorization", `Bearer ${f.owner1.token}`)
      .send({ teamId: f.team2Id })
      .expect(403);

    // Owner 2 outbids at 125000
    const bid2 = await request(app)
      .post(`/api/leagues/${f.leagueId}/auctions/${f.auctionId}/bids`)
      .set("Authorization", `Bearer ${f.owner2.token}`)
      .send({ amount: 125000 })
      .expect(201);
    expect(bid2.body.data.bid.amount).toBe(125000);
    expect(bid2.body.data.bid.teamId).toBe(f.team2Id);

    // Finalize lot 1 as SOLD (auto-advances to lot 2)
    const soldRes = await request(app)
      .post(`/api/leagues/${f.leagueId}/auctions/${f.auctionId}/sold`)
      .set("Authorization", `Bearer ${f.auctioneer.token}`)
      .send({ autoAdvance: true })
      .expect(200);

    expect(soldRes.body.data.outcome).toBe("SOLD");
    expect(soldRes.body.data.winningTeamId).toBe(f.team2Id);
    expect(soldRes.body.data.finalPrice).toBe(125000);

    const team2After = await prisma.team.findUniqueOrThrow({
      where: { id: f.team2Id },
    });
    expect(Number(team2After.remainingPurse)).toBe(375000);

    const txRecord = await prisma.teamTransaction.findFirst({
      where: { teamId: f.team2Id, transactionType: TransactionType.PLAYER_PURCHASE },
    });
    expect(Number(txRecord?.amount)).toBe(125000);

    // Mark lot 2 as UNSOLD with no bids (completes auction since no pending lots remain)
    const unsoldRes = await request(app)
      .post(`/api/leagues/${f.leagueId}/auctions/${f.auctionId}/unsold`)
      .set("Authorization", `Bearer ${f.auctioneer.token}`)
      .send({ autoAdvance: true })
      .expect(200);

    expect(unsoldRes.body.data.outcome).toBe("UNSOLD");
    expect(unsoldRes.body.data.auctionCompleted).toBe(true);

    const player2After = await prisma.player.findUniqueOrThrow({
      where: { id: f.players[1].id },
    });
    expect(player2After.status).toBe(PlayerStatus.UNSOLD);

    // Re-auction unsold player
    const reauctionRes = await request(app)
      .post(`/api/leagues/${f.leagueId}/auctions/${f.auctionId}/reauction`)
      .set("Authorization", `Bearer ${f.admin.token}`)
      .send({})
      .expect(201);

    expect(reauctionRes.body.data.requeuedCount).toBe(1);
    expect(reauctionRes.body.data.auction.status).toBe(AuctionStatus.PAUSED);
  });

  it("supports AUCTIONEER mode and rejects unauthorized direct owner bids", async () => {
    const f = await setupAuctionFixture(BiddingMode.AUCTIONEER);

    await request(app)
      .post(`/api/leagues/${f.leagueId}/auctions/${f.auctionId}/start`)
      .set("Authorization", `Bearer ${f.auctioneer.token}`)
      .expect(200);

    // Owner cannot bid directly in AUCTIONEER mode
    await request(app)
      .post(`/api/leagues/${f.leagueId}/auctions/${f.auctionId}/bids`)
      .set("Authorization", `Bearer ${f.owner1.token}`)
      .send({ teamId: f.team1Id })
      .expect(403);

    // Auctioneer places bid on behalf of Team 1
    const aucBid = await request(app)
      .post(`/api/leagues/${f.leagueId}/auctions/${f.auctionId}/bids`)
      .set("Authorization", `Bearer ${f.auctioneer.token}`)
      .send({ teamId: f.team1Id })
      .expect(201);

    expect(aucBid.body.data.bid.teamId).toBe(f.team1Id);
    expect(aucBid.body.data.bid.placedBy).toBe(f.auctioneer.user.id);
  });

  it("prevents conflicting simultaneous bids using PostgreSQL row locks", async () => {
    const f = await setupAuctionFixture(BiddingMode.TEAM_OWNER);

    await request(app)
      .post(`/api/leagues/${f.leagueId}/auctions/${f.auctionId}/start`)
      .set("Authorization", `Bearer ${f.auctioneer.token}`)
      .expect(200);

    // Both owners submit opening bid of 100000 simultaneously with expectedCurrentBid=0
    const [resA, resB] = await Promise.all([
      request(app)
        .post(`/api/leagues/${f.leagueId}/auctions/${f.auctionId}/bids`)
        .set("Authorization", `Bearer ${f.owner1.token}`)
        .send({ amount: 100000, expectedCurrentBid: 0 }),
      request(app)
        .post(`/api/leagues/${f.leagueId}/auctions/${f.auctionId}/bids`)
        .set("Authorization", `Bearer ${f.owner2.token}`)
        .send({ amount: 100000, expectedCurrentBid: 0 }),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const bidsInDb = await prisma.bid.findMany({
      where: { auctionLot: { auctionId: f.auctionId } },
    });
    expect(bidsInDb).toHaveLength(1);
  });

  it("broadcasts live Socket.IO events and auto-finalizes on timer expiration", async () => {
    const f = await setupAuctionFixture(BiddingMode.TEAM_OWNER, 5);

    const server = http.createServer(app);
    initSocketServer(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as AddressInfo).port;

    let socket: Socket | null = null;
    try {
      socket = ioClient(`http://127.0.0.1:${port}`, {
        auth: { token: f.owner1.token },
        transports: ["websocket"],
      });

      await new Promise<void>((resolve, reject) => {
        socket!.on("connect", () => resolve());
        socket!.on("connect_error", reject);
      });

      await new Promise<void>((resolve, reject) => {
        socket!.emit(
          "auction:join",
          { auctionId: f.auctionId, leagueId: f.leagueId },
          (ack: { success: boolean; error?: string }) => {
            if (ack.success) resolve();
            else reject(new Error(ack.error));
          }
        );
      });

      await request(app)
        .post(`/api/leagues/${f.leagueId}/auctions/${f.auctionId}/start`)
        .set("Authorization", `Bearer ${f.auctioneer.token}`)
        .expect(200);

      // Move deadline to 150ms in the future and re-trigger via a quick pause/resume or direct timer
      const startedLot = await prisma.auctionLot.findFirstOrThrow({
        where: { auctionId: f.auctionId, status: LotStatus.ACTIVE },
      });

      const bidPlacedPromise = new Promise<unknown>((resolve) => {
        socket!.once("bid:placed", resolve);
      });

      await new Promise<void>((resolve, reject) => {
        socket!.emit(
          "bid:place",
          { auctionId: f.auctionId, lotId: startedLot.id, amount: 100000 },
          (ack: { success: boolean; error?: { message: string } }) => {
            if (ack.success) resolve();
            else reject(new Error(ack.error?.message));
          }
        );
      });

      await bidPlacedPromise;

      const soldEventPromise = new Promise<{ outcome?: string; winningTeamId: string }>(
        (resolve) => {
          socket!.once("auction:player_sold", resolve);
        }
      );

      const soldEvent = await soldEventPromise;
      expect(soldEvent.winningTeamId).toBe(f.team1Id);
    } finally {
      socket?.disconnect();
      await closeSocketServer();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }, 15000);

  it("keeps next player lot ACTIVE without auto-unsold when timerSeconds is 0 (unlimited)", async () => {
    const f = await setupAuctionFixture(BiddingMode.AUCTIONEER, 0);

    const startRes = await request(app)
      .post(`/api/leagues/${f.leagueId}/auctions/${f.auctionId}/start`)
      .set("Authorization", `Bearer ${f.auctioneer.token}`)
      .expect(200);

    const lot1Id = startRes.body.data.auction.currentLot.id as string;
    expect(startRes.body.data.auction.currentLot.deadlineAt).toBeNull();

    await request(app)
      .post(`/api/leagues/${f.leagueId}/auctions/${f.auctionId}/bids`)
      .set("Authorization", `Bearer ${f.auctioneer.token}`)
      .send({ lotId: lot1Id, teamId: f.team1Id, amount: 100000 })
      .expect(201);

    const soldRes = await request(app)
      .post(`/api/leagues/${f.leagueId}/auctions/${f.auctionId}/sold`)
      .set("Authorization", `Bearer ${f.auctioneer.token}`)
      .send({ lotId: lot1Id, autoAdvance: true })
      .expect(200);

    expect(soldRes.body.data.outcome).toBe("SOLD");
    expect(soldRes.body.data.nextLotId).toBeTruthy();

    await new Promise((resolve) => setTimeout(resolve, 250));

    const stateRes = await request(app)
      .get(`/api/leagues/${f.leagueId}/auctions/${f.auctionId}/state`)
      .set("Authorization", `Bearer ${f.auctioneer.token}`)
      .expect(200);

    expect(stateRes.body.data.auction.status).toBe(AuctionStatus.LIVE);
    expect(stateRes.body.data.auction.currentLot).toBeTruthy();
    expect(stateRes.body.data.auction.currentLot.id).toBe(soldRes.body.data.nextLotId);
    expect(stateRes.body.data.auction.currentLot.status).toBe(LotStatus.ACTIVE);
    expect(stateRes.body.data.auction.currentLot.deadlineAt).toBeNull();
  });

  it("enforces slab-based bid increments (₹1L/₹2L/₹5L) and ₹85L maximum bid cap", async () => {
    const admin = await registerTestUser(app, {
      name: "Slab Admin",
      email: "slabadmin@auction.test",
      role: UserRole.ADMIN,
    });
    const owner1 = await registerTestUser(app, {
      name: "Slab Owner 1",
      email: "slabowner1@auction.test",
      role: UserRole.TEAM_OWNER,
    });
    const owner2 = await registerTestUser(app, {
      name: "Slab Owner 2",
      email: "slabowner2@auction.test",
      role: UserRole.TEAM_OWNER,
    });

    const leagueRes = await request(app)
      .post("/api/leagues")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ name: "Slab League", season: "2026" })
      .expect(201);
    const leagueId = leagueRes.body.data.league.id as string;

    const team1Res = await request(app)
      .post(`/api/leagues/${leagueId}/teams`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        name: "Titans",
        shortName: "TIT",
        ownerId: owner1.user.id,
        initialPurse: 10000000, // ₹1 Cr
      })
      .expect(201);
    const team1Id = team1Res.body.data.team.id as string;

    const team2Res = await request(app)
      .post(`/api/leagues/${leagueId}/teams`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        name: "Royals",
        shortName: "ROY",
        ownerId: owner2.user.id,
        initialPurse: 10000000, // ₹1 Cr
      })
      .expect(201);
    const team2Id = team2Res.body.data.team.id as string;

    await request(app)
      .post(`/api/leagues/${leagueId}/players`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ name: "Slab Star", role: "All-Rounder", basePrice: 500000 })
      .expect(201);

    const auctionRes = await request(app)
      .post(`/api/leagues/${leagueId}/auctions`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        name: "Slab Auction",
        biddingMode: BiddingMode.TEAM_OWNER,
        useBidSlabs: true,
        timerSeconds: 0,
        extensionSeconds: 0,
      })
      .expect(201);
    const auctionId = auctionRes.body.data.auction.id as string;
    expect(auctionRes.body.data.auction.useBidSlabs).toBe(true);
    expect(auctionRes.body.data.auction.maxBidAmount).toBe(8500000);

    await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/lots`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ addAllAvailable: true })
      .expect(201);

    await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/start`)
      .set("Authorization", `Bearer ${admin.token}`)
      .expect(200);

    // Jump to ₹19 Lakh (within ₹5L–₹20L slab -> +₹1L)
    await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/bids`)
      .set("Authorization", `Bearer ${owner1.token}`)
      .send({ amount: 1900000 })
      .expect(201);

    // Automatic next bid from ₹19L must be ₹20L
    const at20L = await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/bids`)
      .set("Authorization", `Bearer ${owner2.token}`)
      .send({})
      .expect(201);
    expect(at20L.body.data.currentBid).toBe(2000000);

    // At ₹20L, increment switches to ₹2L -> next bid must be ₹22L (reject ₹21L!)
    await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/bids`)
      .set("Authorization", `Bearer ${owner1.token}`)
      .send({ amount: 2100000 })
      .expect(400);

    const at22L = await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/bids`)
      .set("Authorization", `Bearer ${owner1.token}`)
      .send({})
      .expect(201);
    expect(at22L.body.data.currentBid).toBe(2200000);

    // Jump to ₹48 Lakh (in ₹20L to below ₹50L slab -> +₹2L -> ₹50L)
    await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/bids`)
      .set("Authorization", `Bearer ${owner2.token}`)
      .send({ amount: 4800000 })
      .expect(201);

    const at50L = await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/bids`)
      .set("Authorization", `Bearer ${owner1.token}`)
      .send({})
      .expect(201);
    expect(at50L.body.data.currentBid).toBe(5000000);

    // At exact ₹50L boundary, increment MUST immediately switch to +₹5L (= ₹55L); ₹52L must be rejected!
    await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/bids`)
      .set("Authorization", `Bearer ${owner2.token}`)
      .send({ amount: 5200000 })
      .expect(400);

    const at55L = await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/bids`)
      .set("Authorization", `Bearer ${owner2.token}`)
      .send({})
      .expect(201);
    expect(at55L.body.data.currentBid).toBe(5500000);

    const at60L = await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/bids`)
      .set("Authorization", `Bearer ${owner1.token}`)
      .send({})
      .expect(201);
    expect(at60L.body.data.currentBid).toBe(6000000);

    // Step to ₹80L then verify auto-increment hits ₹85L max and stops
    await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/bids`)
      .set("Authorization", `Bearer ${owner2.token}`)
      .send({ amount: 8000000 })
      .expect(201);

    // Reject bid exceeding ₹85L maximum
    await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/bids`)
      .set("Authorization", `Bearer ${owner1.token}`)
      .send({ amount: 8600000 })
      .expect(400);

    // Accept exact ₹85L max bid via automatic next-bid, then reject further bids
    const at85L = await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/bids`)
      .set("Authorization", `Bearer ${owner1.token}`)
      .send({})
      .expect(201);
    expect(at85L.body.data.currentBid).toBe(8500000);
    expect(at85L.body.data.highestBidTeamId).toBe(team1Id);

    const afterMax = await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/bids`)
      .set("Authorization", `Bearer ${owner2.token}`)
      .send({});
    expect(afterMax.status).toBe(400);
    expect(afterMax.body.error.code).toBe("MAX_BID_REACHED");
    void team2Id;
  });

  it("generates locked randomized auction order excluding captains/sold/unsold and prevents duplicate concurrent Next Player calls", async () => {
    const admin = await registerTestUser(app, {
      name: "Random Order Admin",
      email: "randadmin@auction.test",
      role: UserRole.ADMIN,
    });
    const auctioneer = await registerTestUser(app, {
      name: "Random Order Auctioneer",
      email: "randauc@auction.test",
      role: UserRole.AUCTIONEER,
    });

    const leagueRes = await request(app)
      .post("/api/leagues")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ name: "Random Queue Premier League", season: "2026" })
      .expect(201);
    const leagueId = leagueRes.body.data.league.id as string;

    await request(app)
      .post(`/api/leagues/${leagueId}/members`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ userId: auctioneer.user.id, role: LeagueRole.AUCTIONEER })
      .expect(201);

    const team1Res = await request(app)
      .post(`/api/leagues/${leagueId}/teams`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ name: "Sunrisers", shortName: "SRH", initialPurse: 1000000 })
      .expect(201);
    const team1Id = team1Res.body.data.team.id as string;

    const team2Res = await request(app)
      .post(`/api/leagues/${leagueId}/teams`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ name: "Challengers", shortName: "RCB", initialPurse: 1000000 })
      .expect(201);
    const team2Id = team2Res.body.data.team.id as string;

    await request(app)
      .post(`/api/leagues/${leagueId}/players/bulk`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        players: [
          { name: "Captain One", role: "Batsman", basePrice: 200000 },
          { name: "Captain Two", role: "Bowler", basePrice: 200000 },
          { name: "Already Sold", role: "Batsman", basePrice: 100000 },
          { name: "Already Unsold", role: "Bowler", basePrice: 100000 },
          { name: "Pool Player A", role: "Batsman", basePrice: 100000 },
          { name: "Pool Player B", role: "Bowler", basePrice: 100000 },
          { name: "Pool Player C", role: "All-Rounder", basePrice: 100000 },
          { name: "Pool Player D", role: "Wicket-Keeper", basePrice: 100000 },
          { name: "Pool Player E", role: "Batsman", basePrice: 100000 },
          { name: "Pool Player F", role: "Bowler", basePrice: 100000 },
          { name: "Pool Player G", role: "All-Rounder", basePrice: 100000 },
          { name: "Pool Player H", role: "Wicket-Keeper", basePrice: 100000 },
          { name: "Pool Player I", role: "Batsman", basePrice: 100000 },
          { name: "Pool Player J", role: "Bowler", basePrice: 100000 },
        ],
      })
      .expect(201);

    const allPlayersRes = await request(app)
      .get(`/api/leagues/${leagueId}/players`)
      .set("Authorization", `Bearer ${admin.token}`)
      .expect(200);
    const allPlayers = allPlayersRes.body.data.players as Array<{
      id: string;
      name: string;
    }>;
    const byName = new Map(allPlayers.map((p) => [p.name, p.id]));

    // Assign two team captains
    await request(app)
      .put(`/api/leagues/${leagueId}/teams/${team1Id}/captain`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ playerId: byName.get("Captain One") })
      .expect(200);
    await request(app)
      .put(`/api/leagues/${leagueId}/teams/${team2Id}/captain`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ playerId: byName.get("Captain Two") })
      .expect(200);

    // Mark one player already SOLD and one already UNSOLD
    await prisma.player.update({
      where: { id: byName.get("Already Sold")! },
      data: { status: PlayerStatus.SOLD, soldToTeamId: team1Id, soldPrice: 100000n },
    });
    await prisma.player.update({
      where: { id: byName.get("Already Unsold")! },
      data: { status: PlayerStatus.UNSOLD },
    });

    const auctionRes = await request(app)
      .post(`/api/leagues/${leagueId}/auctions`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        name: "Randomized Season Auction",
        biddingMode: BiddingMode.AUCTIONEER,
        bidIncrement: 50000,
        timerSeconds: 0,
        extensionSeconds: 0,
      })
      .expect(201);
    const auctionId = auctionRes.body.data.auction.id as string;

    // Generate randomized order (round 1)
    const gen1Res = await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/generate-order`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({})
      .expect(200);
    expect(gen1Res.body.data.count).toBe(10);
    const gen1PlayerIds = (
      gen1Res.body.data.lots as Array<{ playerId: string }>
    ).map((l) => l.playerId);

    // Regenerate before start -> produces a fresh randomized sequence of exact 10 eligible non-captain players
    const gen2Res = await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/generate-order`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({})
      .expect(200);
    const lots = gen2Res.body.data.lots as Array<{
      id: string;
      lotNumber: number;
      playerId: string;
    }>;
    expect(lots).toHaveLength(10);
    expect(lots.map((l) => l.lotNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

    const registrationOrderIds = [
      byName.get("Pool Player A")!,
      byName.get("Pool Player B")!,
      byName.get("Pool Player C")!,
      byName.get("Pool Player D")!,
      byName.get("Pool Player E")!,
      byName.get("Pool Player F")!,
      byName.get("Pool Player G")!,
      byName.get("Pool Player H")!,
      byName.get("Pool Player I")!,
      byName.get("Pool Player J")!,
    ];
    const generatedPlayerIds = lots.map((l) => l.playerId);
    expect([...generatedPlayerIds].sort()).toEqual([...registrationOrderIds].sort());
    expect(new Set(generatedPlayerIds).size).toBe(10);
    expect(generatedPlayerIds).not.toEqual(registrationOrderIds);
    expect(generatedPlayerIds).not.toEqual(gen1PlayerIds);
    expect(generatedPlayerIds).not.toContain(byName.get("Captain One")!);
    expect(generatedPlayerIds).not.toContain(byName.get("Captain Two")!);
    expect(generatedPlayerIds).not.toContain(byName.get("Already Sold")!);
    expect(generatedPlayerIds).not.toContain(byName.get("Already Unsold")!);

    // Persisted order survives refetch ("page refresh")
    const fetchedAuctionRes = await request(app)
      .get(`/api/leagues/${leagueId}/auctions/${auctionId}`)
      .set("Authorization", `Bearer ${auctioneer.token}`)
      .expect(200);
    const persistedIds = (
      fetchedAuctionRes.body.data.auction.lots as Array<{ playerId: string }>
    ).map((l) => l.playerId);
    expect(persistedIds).toEqual(generatedPlayerIds);

    // Start auction -> nominates lot #1
    const startRes = await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/start`)
      .set("Authorization", `Bearer ${auctioneer.token}`)
      .expect(200);
    expect(startRes.body.data.auction.currentLot.playerId).toBe(generatedPlayerIds[0]);

    // Order is now locked (regenerate, reorder, and lot deletion all rejected)
    const regenLockedRes = await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/generate-order`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({})
      .expect(400);
    expect(regenLockedRes.body.error.code).toBe("AUCTION_ORDER_LOCKED");

    const reorderLockedRes = await request(app)
      .patch(`/api/leagues/${leagueId}/auctions/${auctionId}/lots/reorder`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ lotIds: [lots[3].id, lots[2].id, lots[1].id] })
      .expect(400);
    expect(reorderLockedRes.body.error.code).toBe("AUCTION_ORDER_LOCKED");

    await request(app)
      .delete(`/api/leagues/${leagueId}/auctions/${auctionId}/lots/${lots[1].id}`)
      .set("Authorization", `Bearer ${admin.token}`)
      .expect(400);

    // Pause and resume preserves current lot and remaining order
    await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/pause`)
      .set("Authorization", `Bearer ${auctioneer.token}`)
      .expect(200);
    const resumeRes = await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/resume`)
      .set("Authorization", `Bearer ${auctioneer.token}`)
      .expect(200);
    expect(resumeRes.body.data.auction.currentLot.playerId).toBe(generatedPlayerIds[0]);

    // Finalize lot #1 without autoAdvance, then race two concurrent Next Player requests
    await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/unsold`)
      .set("Authorization", `Bearer ${auctioneer.token}`)
      .send({ autoAdvance: false })
      .expect(200);

    const [next1, next2] = await Promise.all([
      request(app)
        .post(`/api/leagues/${leagueId}/auctions/${auctionId}/next-lot`)
        .set("Authorization", `Bearer ${auctioneer.token}`),
      request(app)
        .post(`/api/leagues/${leagueId}/auctions/${auctionId}/next-lot`)
        .set("Authorization", `Bearer ${auctioneer.token}`),
    ]);

    const nextStatuses = [next1.status, next2.status].sort((a, b) => a - b);
    expect(nextStatuses).toEqual([200, 400]);
    const succeededNext = next1.status === 200 ? next1 : next2;
    expect(succeededNext.body.data.auction.currentLot.playerId).toBe(
      generatedPlayerIds[1]
    );

    // Sell lot #2 then advance sequentially through all remaining lots #3..#10 without repeats
    await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/bids`)
      .set("Authorization", `Bearer ${auctioneer.token}`)
      .send({ teamId: team1Id })
      .expect(201);

    const soldLot2Res = await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/sold`)
      .set("Authorization", `Bearer ${auctioneer.token}`)
      .send({ autoAdvance: true })
      .expect(200);
    expect(soldLot2Res.body.data.state.auction.currentLot.playerId).toBe(
      generatedPlayerIds[2]
    );

    const nominatedPlayerIds = [
      generatedPlayerIds[0],
      generatedPlayerIds[1],
      generatedPlayerIds[2],
    ];

    for (let idx = 3; idx < generatedPlayerIds.length; idx += 1) {
      await request(app)
        .post(`/api/leagues/${leagueId}/auctions/${auctionId}/unsold`)
        .set("Authorization", `Bearer ${auctioneer.token}`)
        .send({ autoAdvance: false })
        .expect(200);

      const nextRes = await request(app)
        .post(`/api/leagues/${leagueId}/auctions/${auctionId}/next-lot`)
        .set("Authorization", `Bearer ${auctioneer.token}`)
        .expect(200);
      const nominatedId = nextRes.body.data.auction.currentLot.playerId as string;
      expect(nominatedId).toBe(generatedPlayerIds[idx]);
      expect(nominatedPlayerIds).not.toContain(nominatedId);
      nominatedPlayerIds.push(nominatedId);
    }

    expect(nominatedPlayerIds).toEqual(generatedPlayerIds);

    // Final lot concludes the auction cleanly without repeating any sold/unsold players
    const completeRes = await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/unsold`)
      .set("Authorization", `Bearer ${auctioneer.token}`)
      .send({ autoAdvance: true })
      .expect(200);
    expect(completeRes.body.data.auctionCompleted).toBe(true);
  });

  it("shuffles 18 alphabetically registered players randomly, persists DB sequence, and nominates strictly in saved random order on Next Player", async () => {
    const admin = await registerTestUser(app, {
      name: "Seq Admin",
      email: "seqadmin@auction.test",
      role: UserRole.ADMIN,
    });
    const auctioneer = await registerTestUser(app, {
      name: "Seq Auctioneer",
      email: "seqauc@auction.test",
      role: UserRole.AUCTIONEER,
    });

    const leagueRes = await request(app)
      .post("/api/leagues")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ name: "Alphabetical Rejection League", season: "2026" })
      .expect(201);
    const leagueId = leagueRes.body.data.league.id as string;

    await request(app)
      .post(`/api/leagues/${leagueId}/members`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ userId: auctioneer.user.id, role: LeagueRole.AUCTIONEER })
      .expect(201);

    const team1Res = await request(app)
      .post(`/api/leagues/${leagueId}/teams`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ name: "Deccan Chargers", shortName: "DC", initialPurse: 5000000 })
      .expect(201);
    const team1Id = team1Res.body.data.team.id as string;

    const alphabeticalNames = Array.from({ length: 18 }, (_, i) => {
      const code = String.fromCharCode(65 + i); // A .. R
      return `Alpha Player ${code}`;
    });

    await request(app)
      .post(`/api/leagues/${leagueId}/players/bulk`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        players: [
          { name: "Captain Alpha", role: "Batsman", basePrice: 200000 },
          ...alphabeticalNames.map((name) => ({
            name,
            role: "All-Rounder",
            basePrice: 100000,
          })),
        ],
      })
      .expect(201);

    const playersListRes = await request(app)
      .get(`/api/leagues/${leagueId}/players`)
      .set("Authorization", `Bearer ${admin.token}`)
      .expect(200);
    const captainRow = (
      playersListRes.body.data.players as Array<{ id: string; name: string }>
    ).find((p) => p.name === "Captain Alpha")!;

    await request(app)
      .put(`/api/leagues/${leagueId}/teams/${team1Id}/captain`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ playerId: captainRow.id })
      .expect(200);

    const auctionRes = await request(app)
      .post(`/api/leagues/${leagueId}/auctions`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({
        name: "18-Player Randomization Auction",
        biddingMode: BiddingMode.AUCTIONEER,
        bidIncrement: 50000,
        timerSeconds: 0,
        extensionSeconds: 0,
      })
      .expect(201);
    const auctionId = auctionRes.body.data.auction.id as string;

    // 1. Generate randomized auction order on backend
    const genRes = await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/generate-order`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({})
      .expect(200);

    const generatedNames = (
      genRes.body.data.lots as Array<{ player: { name: string } }>
    ).map((l) => l.player.name);

    // 2. Verify generated sequence differs from alphabetical order, excludes captain, and has no duplicates
    console.log("Generated 18-player randomized order:", JSON.stringify(generatedNames));
    expect(generatedNames).toHaveLength(18);
    expect(new Set(generatedNames).size).toBe(18);
    expect(generatedNames).not.toEqual(alphabeticalNames);
    expect(generatedNames).not.toContain("Captain Alpha");

    // 3. Verify database rows match the API-generated sequence
    const dbLots = await prisma.auctionLot.findMany({
      where: { auctionId },
      include: { player: { select: { name: true } } },
      orderBy: { lotNumber: "asc" },
    });
    expect(dbLots.map((l) => l.player.name)).toEqual(generatedNames);

    // 4. Start auction & repeatedly call Next Player, verifying actual nomination sequence matches saved sequence 1-for-1
    const startRes = await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/start`)
      .set("Authorization", `Bearer ${auctioneer.token}`)
      .expect(200);

    const nominatedNames: string[] = [
      startRes.body.data.auction.currentLot.player.name as string,
    ];

    for (let idx = 1; idx < generatedNames.length; idx += 1) {
      await request(app)
        .post(`/api/leagues/${leagueId}/auctions/${auctionId}/unsold`)
        .set("Authorization", `Bearer ${auctioneer.token}`)
        .send({ autoAdvance: false })
        .expect(200);

      const nextRes = await request(app)
        .post(`/api/leagues/${leagueId}/auctions/${auctionId}/next-lot`)
        .set("Authorization", `Bearer ${auctioneer.token}`)
        .expect(200);

      nominatedNames.push(nextRes.body.data.auction.currentLot.player.name as string);
    }

    expect(nominatedNames).toEqual(generatedNames);
    expect(nominatedNames).not.toContain("Captain Alpha");
  });

  it("finalizes SOLD and UNSOLD quickly, blocks concurrent duplicate finalization, and broadcasts confirmed results to multiple clients", async () => {
    const f = await setupAuctionFixture(BiddingMode.TEAM_OWNER, 0);

    const server = http.createServer(app);
    initSocketServer(server);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const port = (server.address() as AddressInfo).port;

    let ownerSocket: Socket | null = null;
    let viewerSocket: Socket | null = null;

    try {
      ownerSocket = ioClient(`http://127.0.0.1:${port}`, {
        auth: { token: f.owner1.token },
        transports: ["websocket"],
      });
      viewerSocket = ioClient(`http://127.0.0.1:${port}`, {
        auth: { token: f.admin.token },
        transports: ["websocket"],
      });

      await Promise.all([
        new Promise<void>((resolve) => ownerSocket!.on("connect", resolve)),
        new Promise<void>((resolve) => viewerSocket!.on("connect", resolve)),
      ]);

      await Promise.all([
        new Promise<void>((resolve) =>
          ownerSocket!.emit("auction:join", { auctionId: f.auctionId }, () => resolve())
        ),
        new Promise<void>((resolve) =>
          viewerSocket!.emit("auction:join", { auctionId: f.auctionId }, () => resolve())
        ),
      ]);

      const startRes = await request(app)
        .post(`/api/leagues/${f.leagueId}/auctions/${f.auctionId}/start`)
        .set("Authorization", `Bearer ${f.auctioneer.token}`)
        .expect(200);
      const lot1Id = startRes.body.data.auction.currentLot.id as string;

      await request(app)
        .post(`/api/leagues/${f.leagueId}/auctions/${f.auctionId}/bids`)
        .set("Authorization", `Bearer ${f.owner1.token}`)
        .send({ lotId: lot1Id })
        .expect(201);

      const ownerSoldP = new Promise<{ lotId: string; finalPrice: number }>((resolve) =>
        ownerSocket!.once("auction:player_sold", resolve)
      );
      const viewerSoldP = new Promise<{ lotId: string; finalPrice: number }>((resolve) =>
        viewerSocket!.once("auction:player_sold", resolve)
      );

      // Fire duplicate concurrent SOLD clicks simultaneously for the same lot
      const soldStart = performance.now();
      const [sold1, sold2] = await Promise.all([
        request(app)
          .post(`/api/leagues/${f.leagueId}/auctions/${f.auctionId}/sold`)
          .set("Authorization", `Bearer ${f.auctioneer.token}`)
          .send({ lotId: lot1Id, autoAdvance: true }),
        request(app)
          .post(`/api/leagues/${f.leagueId}/auctions/${f.auctionId}/sold`)
          .set("Authorization", `Bearer ${f.auctioneer.token}`)
          .send({ lotId: lot1Id, autoAdvance: true }),
      ]);
      const soldElapsedMs = Math.round(performance.now() - soldStart);

      expect([sold1.status, sold2.status].sort((a, b) => a - b)).toEqual([200, 409]);

      const [ownerSold, viewerSold] = await Promise.all([ownerSoldP, viewerSoldP]);
      expect(ownerSold.lotId).toBe(lot1Id);
      expect(viewerSold.lotId).toBe(lot1Id);
      expect(ownerSold.finalPrice).toBe(100000);

      // Verify exactly ONE purchase transaction and exact purse deduction
      const txCount = await prisma.teamTransaction.count({
        where: { teamId: f.team1Id, transactionType: TransactionType.PLAYER_PURCHASE },
      });
      expect(txCount).toBe(1);
      const team1 = await prisma.team.findUniqueOrThrow({ where: { id: f.team1Id } });
      expect(Number(team1.remainingPurse)).toBe(400000);

      // Verify UNSOLD delivery & timing on lot 2
      const lot2Id =
        (sold1.status === 200 ? sold1.body.data.nextLotId : sold2.body.data.nextLotId) as string;
      const ownerUnsoldP = new Promise<{ lotId: string }>((resolve) =>
        ownerSocket!.once("auction:player_unsold", resolve)
      );
      const viewerUnsoldP = new Promise<{ lotId: string }>((resolve) =>
        viewerSocket!.once("auction:player_unsold", resolve)
      );

      const unsoldStart = performance.now();
      await request(app)
        .post(`/api/leagues/${f.leagueId}/auctions/${f.auctionId}/unsold`)
        .set("Authorization", `Bearer ${f.auctioneer.token}`)
        .send({ lotId: lot2Id, autoAdvance: true })
        .expect(200);
      const unsoldElapsedMs = Math.round(performance.now() - unsoldStart);

      const [ownerUnsold, viewerUnsold] = await Promise.all([ownerUnsoldP, viewerUnsoldP]);
      expect(ownerUnsold.lotId).toBe(lot2Id);
      expect(viewerUnsold.lotId).toBe(lot2Id);

      console.log(
        `SOLD elapsed: ${soldElapsedMs}ms | UNSOLD elapsed: ${unsoldElapsedMs}ms`
      );
    } finally {
      ownerSocket?.disconnect();
      viewerSocket?.disconnect();
      await closeSocketServer();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
