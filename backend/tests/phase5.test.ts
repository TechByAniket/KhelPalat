import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import {
  calculateMaxAffordableBid,
  getBidSuggestions,
  getNextMinimumBid,
  parseIncrementTiers,
} from '../src/utils/bidCalculator';
import { resetTestDb, startTestDb, stopTestDb } from './testDb';

describe('Phase 5: Auction Configuration, Bid Increments & Lot Queue', () => {
  const app = createApp();
  let orgToken = '';
  let leagueId = '';
  let auctionId = '';

  beforeAll(async () => {
    await startTestDb();
    await resetTestDb();

    const reg = await request(app).post('/api/auth/register').send({
      name: 'Org 5',
      email: 'org5@khelpalat.test',
      password: 'Password123!',
    });
    orgToken = reg.body.data.token;

    const league = await request(app)
      .post('/api/leagues')
      .set('Authorization', `Bearer ${orgToken}`)
      .send({
        name: 'Bandra Floodlit Cup',
        city: 'Mumbai',
        season: '2026',
        organizerName: 'Org 5',
        contactEmail: 'org5@khelpalat.test',
      });
    leagueId = league.body.data.id;
    auctionId = league.body.data.auctions[0].id;

    for (const p of [
      { name: 'Player One', role: 'BATSMAN', basePrice: 1000 },
      { name: 'Player Two', role: 'BOWLER', basePrice: 500 },
      { name: 'Player Three', role: 'ALL_ROUNDER', basePrice: 2000 },
    ]) {
      await request(app)
        .post(`/api/leagues/${leagueId}/players`)
        .set('Authorization', `Bearer ${orgToken}`)
        .send(p);
    }
  }, 60000);

  afterAll(async () => {
    await stopTestDb();
  }, 30000);

  it('computes tiered bid increments and purse reserve limits accurately', () => {
    const tiers = parseIncrementTiers([
      { upToAmount: 1000, increment: 100 },
      { upToAmount: 2000, increment: 200 },
      { upToAmount: 5000, increment: 500 },
      { upToAmount: null, increment: 500 },
    ]);

    expect(getNextMinimumBid(null, 500, tiers)).toBe(500);
    expect(getNextMinimumBid(500, 500, tiers)).toBe(600);
    expect(getNextMinimumBid(1000, 500, tiers)).toBe(1200);
    expect(getNextMinimumBid(2000, 500, tiers)).toBe(2500);
    expect(getBidSuggestions(2000, 500, tiers, 3)).toEqual([2500, 3000, 3500]);

    // Purse protection: ₹2,000 left, needs 3 more players (acquired=0, min=3), reserve=1000 -> max affordable = 0
    expect(
      calculateMaxAffordableBid({
        remainingPurse: 2000,
        acquiredCount: 0,
        minSquadSize: 3,
        reservePerSlot: 1000,
      })
    ).toBe(0);

    // ₹3,500 left, needs 3 more players -> max affordable on this player = 3500 - 2*1000 = 1500
    expect(
      calculateMaxAffordableBid({
        remainingPurse: 3500,
        acquiredCount: 0,
        minSquadSize: 3,
        reservePerSlot: 1000,
      })
    ).toBe(1500);
  });

  it('updates auction settings, generates lots, and reorders pending lots', async () => {
    const settingsRes = await request(app)
      .patch(`/api/leagues/${leagueId}/auctions/${auctionId}/settings`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({
        timerDurationSec: 25,
        antiSnipeThresholdSec: 5,
        antiSnipeExtensionSec: 10,
        purseReservePerSlot: 500,
      });
    expect(settingsRes.status).toBe(200);
    expect(settingsRes.body.data.timerDurationSec).toBe(25);

    const genRes = await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/lots/generate`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({ strategy: 'CATEGORY' });
    expect(genRes.status).toBe(201);
    const lots = genRes.body.data.lots;
    expect(lots.length).toBe(3);

    const reversedIds = lots.map((l: { id: string }) => l.id).reverse();
    const reorderRes = await request(app)
      .patch(`/api/leagues/${leagueId}/auctions/${auctionId}/lots/reorder`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({ orderedLotIds: reversedIds });

    expect(reorderRes.status).toBe(200);
    expect(reorderRes.body.data.lots[0].id).toBe(reversedIds[0]);
  });
});
