import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import * as XLSX from 'xlsx';
import { createApp } from '../src/app';
import { resetTestDb, startTestDb, stopTestDb } from './testDb';

describe('Phase 4: Categories, Players (000/0.00 Stats & Bulk Import) and Teams', () => {
  const app = createApp();
  let orgToken = '';
  let leagueId = '';
  let teamId = '';

  beforeAll(async () => {
    await startTestDb();
    await resetTestDb();

    const reg = await request(app).post('/api/auth/register').send({
      name: 'League Org',
      email: 'org4@khelpalat.test',
      password: 'Password123!',
    });
    orgToken = reg.body.data.token;

    const league = await request(app)
      .post('/api/leagues')
      .set('Authorization', `Bearer ${orgToken}`)
      .send({
        name: 'Dadar Box League',
        city: 'Mumbai',
        season: '2026',
        organizerName: 'League Org',
        contactEmail: 'org4@khelpalat.test',
      });
    leagueId = league.body.data.id;
  }, 60000);

  afterAll(async () => {
    await stopTestDb();
  }, 30000);

  it('creates player without stats and returns 000 / 0.00 formatted placeholders', async () => {
    const res = await request(app)
      .post(`/api/leagues/${leagueId}/players`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({
        name: 'Surya Patil',
        role: 'BATSMAN',
        basePrice: 1000,
        city: 'Dadar',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.formattedStats.hasStats).toBe(false);
    expect(res.body.data.formattedStats.runs).toBe('000');
    expect(res.body.data.formattedStats.strikeRate).toBe('0.00');
  });

  it('prevents duplicate player registration in the same league', async () => {
    const dup = await request(app)
      .post(`/api/leagues/${leagueId}/players`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({
        name: '  surya   patil ',
        role: 'BATSMAN',
        basePrice: 1000,
      });

    expect(dup.status).toBe(409);
  });

  it('bulk imports players from XLSX buffer and skips duplicates', async () => {
    const rows = [
      { Name: 'Surya Patil', Role: 'Batsman', BasePrice: 1000 },
      { Name: 'Rohan More', Role: 'All-Rounder', BasePrice: 1500, Matches: 18, Runs: 420, Wickets: 15 },
      { Name: 'Kiran Deshmukh', Role: 'Bowler', BasePrice: 800 },
    ];
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    const res = await request(app)
      .post(`/api/leagues/${leagueId}/players/import`)
      .set('Authorization', `Bearer ${orgToken}`)
      .attach('file', buffer, 'players.xlsx');

    expect(res.status).toBe(201);
    expect(res.body.data.importedCount).toBe(2);
    expect(res.body.data.skipped.length).toBe(1);
  });

  it('creates team with auto-provisioned owner login and returns team dashboard', async () => {
    const res = await request(app)
      .post(`/api/leagues/${leagueId}/teams`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({
        name: 'Dadar Challengers',
        shortCode: 'DC',
        ownerName: 'Amit Sawant',
        ownerEmail: 'amit.dc@khelpalat.test',
        ownerPassword: 'OwnerPass123!',
        initialPurse: 100000,
        minSquadSize: 11,
        maxSquadSize: 15,
      });

    expect(res.status).toBe(201);
    teamId = res.body.data.team.id;

    // Owner logs in and views their own dashboard
    const login = await request(app).post('/api/auth/login').send({
      email: 'amit.dc@khelpalat.test',
      password: 'OwnerPass123!',
    });
    expect(login.status).toBe(200);

    const dash = await request(app)
      .get(`/api/leagues/${leagueId}/teams/${teamId}/dashboard`)
      .set('Authorization', `Bearer ${login.body.data.token}`);
    expect(dash.status).toBe(200);
    expect(dash.body.data.metrics.totalPurse).toBe(100000);
    expect(dash.body.data.transactions[0].type).toBe('INITIAL_CREDIT');
  });
});
