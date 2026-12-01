import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import * as XLSX from 'xlsx';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { resetTestDb, startTestDb, stopTestDb } from './testDb';

describe('Phase 8: Reports, Multi-Sheet XLSX/CSV Exports & Anti-Sniping', () => {
  const app = createApp();
  let orgToken = '';
  let ownerToken = '';
  let leagueId = '';
  let auctionId = '';

  beforeAll(async () => {
    await startTestDb();
    await resetTestDb();

    orgToken = (
      await request(app).post('/api/auth/register').send({
        name: 'Org 8',
        email: 'org8@khelpalat.test',
        password: 'Password123!',
      })
    ).body.data.token;

    const league = await request(app)
      .post('/api/leagues')
      .set('Authorization', `Bearer ${orgToken}`)
      .send({
        name: 'Powai Champions Trophy',
        city: 'Mumbai',
        season: '2026',
        organizerName: 'Org 8',
        contactEmail: 'org8@khelpalat.test',
      });
    leagueId = league.body.data.id;
    auctionId = league.body.data.auctions[0].id;

    const settingsRes = await request(app)
      .patch(`/api/leagues/${leagueId}/auctions/${auctionId}/settings`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({
        timerDurationSec: 5,
        antiSnipeThresholdSec: 5,
        antiSnipeExtensionSec: 12,
        minSquadSize: 1,
        maxSquadSize: 10,
      });
    expect(settingsRes.status).toBe(200);

    await request(app)
      .post(`/api/leagues/${leagueId}/teams`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({
        name: 'Powai Panthers',
        shortCode: 'PP',
        ownerName: 'Owner PP',
        ownerEmail: 'pp@khelpalat.test',
        ownerPassword: 'Password123!',
        initialPurse: 50000,
        minSquadSize: 1,
        maxSquadSize: 10,
      });

    ownerToken = (
      await request(app).post('/api/auth/login').send({
        email: 'pp@khelpalat.test',
        password: 'Password123!',
      })
    ).body.data.token;

    await request(app)
      .post(`/api/leagues/${leagueId}/players`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({ name: 'Shubman Local', role: 'BATSMAN', basePrice: 1000 });

    await request(app)
      .post(`/api/leagues/${leagueId}/auctions/${auctionId}/lots/generate`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({ strategy: 'CATEGORY' });
  }, 60000);

  afterAll(async () => {
    await stopTestDb();
  }, 30000);

  it('extends countdown via anti-sniping, settles sale, exports XLSX/CSV, and publishes results', async () => {
    await request(app)
      .post(`/api/leagues/${leagueId}/live/${auctionId}/start`)
      .set('Authorization', `Bearer ${orgToken}`);

    const lotRes = await request(app)
      .post(`/api/leagues/${leagueId}/live/${auctionId}/next-lot`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({});
    const lot = lotRes.body.data.currentLot;
    const initialEndsAt = new Date(lot.biddingEndsAt).getTime();

    // Bid within anti-snipe threshold (4s) -> extends by 12s
    const bidRes = await request(app)
      .post(`/api/leagues/${leagueId}/live/${auctionId}/bid`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ lotId: lot.id, amount: 1000, idempotencyKey: 'snipe-1' });
    expect(bidRes.status).toBe(201);
    const extendedEndsAt = new Date(bidRes.body.snapshot.currentLot.biddingEndsAt).getTime();
    expect(extendedEndsAt).toBeGreaterThan(initialEndsAt);

    await request(app)
      .post(`/api/leagues/${leagueId}/live/${auctionId}/resolve-lot`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({ lotId: lot.id, action: 'SOLD' });

    const summary = await request(app)
      .get(`/api/leagues/${leagueId}/reports/summary`)
      .set('Authorization', `Bearer ${orgToken}`);
    expect(summary.status).toBe(200);
    expect(summary.body.data.teams[0].squad.length).toBe(1);

    const xlsxRes = await request(app)
      .get(`/api/leagues/${leagueId}/reports/export?format=xlsx&type=all`)
      .set('Authorization', `Bearer ${orgToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(xlsxRes.status).toBe(200);
    const wb = XLSX.read(xlsxRes.body, { type: 'buffer' });
    expect(wb.SheetNames).toContain('FinalSquads');
    expect(wb.SheetNames).toContain('Purchases');

    const csvRes = await request(app)
      .get(`/api/leagues/${leagueId}/reports/export?format=csv&type=squads`)
      .set('Authorization', `Bearer ${orgToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain('Shubman Local');

    const pubRes = await request(app)
      .post(`/api/leagues/${leagueId}/reports/publish`)
      .set('Authorization', `Bearer ${orgToken}`);
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.league.publishedResults).toBe(true);
    expect(pubRes.body.data.league.status).toBe('COMPLETED');

    const dbLeague = await prisma.league.findUnique({ where: { id: leagueId } });
    expect(dbLeague?.status).toBe('COMPLETED');
  });
});
