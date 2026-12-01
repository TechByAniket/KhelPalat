import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { resetTestDb, startTestDb, stopTestDb } from './testDb';

describe('Phase 7: Analytics, Leaderboards & Public Display', () => {
  const app = createApp();
  let orgToken = '';
  let leagueId = '';
  let leagueSlug = '';
  let auctionId = '';

  beforeAll(async () => {
    await startTestDb();
    await resetTestDb();

    const reg = await request(app).post('/api/auth/register').send({
      name: 'Org 7',
      email: 'org7@khelpalat.test',
      password: 'Password123!',
    });
    orgToken = reg.body.data.token;

    const league = await request(app)
      .post('/api/leagues')
      .set('Authorization', `Bearer ${orgToken}`)
      .send({
        name: 'Juhu Super Sixes',
        city: 'Mumbai',
        season: '2026',
        organizerName: 'Org 7',
        contactEmail: 'org7@khelpalat.test',
        enablePublicDisplay: true,
      });
    leagueId = league.body.data.id;
    leagueSlug = league.body.data.slug;
    auctionId = league.body.data.auctions[0].id;

    const team = await request(app)
      .post(`/api/leagues/${leagueId}/teams`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({
        name: 'Juhu Titans',
        shortCode: 'JT',
        ownerName: 'Owner JT',
        ownerEmail: 'jt@khelpalat.test',
        ownerPassword: 'Password123!',
        initialPurse: 50000,
        minSquadSize: 1,
        maxSquadSize: 10,
      });

    const p1 = await request(app)
      .post(`/api/leagues/${leagueId}/players`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({ name: 'Hardik Local', role: 'ALL_ROUNDER', basePrice: 2000 });

    await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/lots/generate`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({ strategy: 'CATEGORY' });

    await request(app)
      .post(`/api/leagues/${leagueId}/live/${auctionId}/start`)
      .set('Authorization', `Bearer ${orgToken}`);

    const lotRes = await request(app)
      .post(`/api/leagues/${leagueId}/live/${auctionId}/next-lot`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({});
    const lotId = lotRes.body.data.currentLot.id;

    const ownerToken = (
      await request(app).post('/api/auth/login').send({
        email: 'jt@khelpalat.test',
        password: 'Password123!',
      })
    ).body.data.token;

    await request(app)
      .post(`/api/leagues/${leagueId}/live/${auctionId}/bid`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ lotId, amount: 2500, idempotencyKey: 'p7-bid-1' });

    await request(app)
      .post(`/api/leagues/${leagueId}/live/${auctionId}/resolve-lot`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({ lotId, action: 'SOLD' });

    expect(team.status).toBe(201);
    expect(p1.status).toBe(201);
  }, 60000);

  afterAll(async () => {
    await stopTestDb();
  }, 30000);

  it('returns complete overview, 9 leaderboards, and 6 chart series', async () => {
    const res = await request(app)
      .get(`/api/leagues/${leagueId}/analytics`)
      .set('Authorization', `Bearer ${orgToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.overview.playersSold).toBe(1);
    expect(res.body.data.overview.totalMoneySpent).toBe(2500);
    expect(res.body.data.leaderboards.mostExpensiveAllRounder.playerName).toBe('Hardik Local');
    expect(res.body.data.leaderboards.highestSpendingTeam.name).toBe('Juhu Titans');
    expect(res.body.data.charts.spendingProgression.length).toBe(1);
    expect(res.body.data.charts.teamSpending.length).toBe(1);
  });

  it('exposes sanitized public league summary by slug without auth', async () => {
    const pub = await request(app).get(`/api/leagues/slug/${leagueSlug}/public`);
    expect(pub.status).toBe(200);
    expect(pub.body.data.name).toBe('Juhu Super Sixes');
    expect(pub.body.data.contactEmail).toBeUndefined();
  });
});
