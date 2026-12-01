import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { resetTestDb, startTestDb, stopTestDb } from './testDb';

describe('Phase 3: Multi-League Registration, Isolation & Status', () => {
  const app = createApp();
  let orgAToken = '';
  let orgBToken = '';
  let leagueAId = '';

  beforeAll(async () => {
    await startTestDb();
    await resetTestDb();
    const resA = await request(app).post('/api/auth/register').send({
      name: 'Organizer A',
      email: 'orga@khelpalat.test',
      password: 'Password123!',
    });
    orgAToken = resA.body.data.token;

    const resB = await request(app).post('/api/auth/register').send({
      name: 'Organizer B',
      email: 'orgb@khelpalat.test',
      password: 'Password123!',
    });
    orgBToken = resB.body.data.token;
  }, 60000);

  afterAll(async () => {
    await stopTestDb();
  }, 30000);

  it('creates a league with unique slug, default categories, and default auction settings', async () => {
    const res = await request(app)
      .post('/api/leagues')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        name: 'Mumbai Turf Cup',
        city: 'Mumbai',
        season: '2026',
        organizerName: 'Organizer A',
        contactEmail: 'orga@khelpalat.test',
        defaultPurse: 150000,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.slug).toBe('mumbai-turf-cup');
    expect(res.body.data.categories.length).toBeGreaterThanOrEqual(5);
    expect(res.body.data.auctions[0].settings.defaultPurse).toBe(150000);
    leagueAId = res.body.data.id;
  });

  it('enforces multi-league isolation (Organizer B cannot view or mutate League A)', async () => {
    const getRes = await request(app)
      .get(`/api/leagues/${leagueAId}`)
      .set('Authorization', `Bearer ${orgBToken}`);
    expect(getRes.status).toBe(403);

    const listB = await request(app)
      .get('/api/leagues')
      .set('Authorization', `Bearer ${orgBToken}`);
    expect(listB.status).toBe(200);
    expect(listB.body.data.length).toBe(0);
  });

  it('allows Organizer A to transition status and assign an auctioneer', async () => {
    const statusRes = await request(app)
      .patch(`/api/leagues/${leagueAId}/status`)
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({ status: 'REGISTRATION_OPEN' });
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.status).toBe('REGISTRATION_OPEN');

    const memberRes = await request(app)
      .post(`/api/leagues/${leagueAId}/members`)
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        name: 'Auctioneer Vikram',
        email: 'vikram.auc@khelpalat.test',
        role: 'AUCTIONEER',
      });
    expect(memberRes.status).toBe(201);
    expect(memberRes.body.data.member.role).toBe('AUCTIONEER');
    expect(memberRes.data?.temporaryPassword ?? memberRes.body.data.temporaryPassword).toBeTruthy();
  });
});
