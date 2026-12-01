import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { resetTestDb, startTestDb, stopTestDb } from './testDb';

describe('Phase 2: Authentication & RBAC', () => {
  const app = createApp();
  let userToken = '';
  let adminToken = '';

  beforeAll(async () => {
    await startTestDb();
    await resetTestDb();
    const hash = await bcrypt.hash('Admin123!', 10);
    await prisma.user.upsert({
      where: { email: 'superadmin@khelpalat.test' },
      update: {},
      create: {
        email: 'superadmin@khelpalat.test',
        name: 'Platform Super Admin',
        passwordHash: hash,
        platformRole: 'SUPER_ADMIN',
      },
    });
  }, 60000);

  afterAll(async () => {
    await stopTestDb();
  }, 30000);

  it('registers a new organizer account with USER platformRole and hashes password', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Rohan Kulkarni',
      email: 'rohan@turfleague.test',
      password: 'Password123!',
      phone: '9876543210',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.token).toBeTypeOf('string');
    expect(res.body.data.user.platformRole).toBe('USER');
    expect(res.body.data.user.passwordHash).toBeUndefined();
    userToken = res.body.data.token;
  });

  it('rejects duplicate email registration', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Rohan Duplicate',
      email: 'rohan@turfleague.test',
      password: 'Password123!',
    });

    expect(res.status).toBe(409);
  });

  it('logs in with valid credentials and rejects wrong password', async () => {
    const bad = await request(app).post('/api/auth/login').send({
      email: 'rohan@turfleague.test',
      password: 'WrongPassword',
    });
    expect(bad.status).toBe(401);

    const good = await request(app).post('/api/auth/login').send({
      email: 'rohan@turfleague.test',
      password: 'Password123!',
    });
    expect(good.status).toBe(200);
    expect(good.body.data.token).toBeTypeOf('string');
  });

  it('blocks unauthenticated /api/auth/me and allows authenticated profile update', async () => {
    const unauth = await request(app).get('/api/auth/me');
    expect(unauth.status).toBe(401);

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${userToken}`);
    expect(me.status).toBe(200);
    expect(me.body.data.email).toBe('rohan@turfleague.test');

    const patch = await request(app)
      .patch('/api/auth/profile')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ name: 'Rohan K.' });
    expect(patch.status).toBe(200);
    expect(patch.body.data.name).toBe('Rohan K.');
  });

  it('forbids regular USER from accessing /api/admin/* while allowing SUPER_ADMIN', async () => {
    const forbidden = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${userToken}`);
    expect(forbidden.status).toBe(403);

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'superadmin@khelpalat.test',
      password: 'Admin123!',
    });
    adminToken = adminLogin.body.data.token;

    const allowed = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(allowed.status).toBe(200);
    expect(allowed.body.data.totalUsers).toBeGreaterThanOrEqual(2);
  });
});
