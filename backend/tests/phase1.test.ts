import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { startTestDb, stopTestDb } from './testDb';

describe('Phase 1: Health & Database Foundation', () => {
  beforeAll(async () => {
    await startTestDb();
  }, 60000);

  afterAll(async () => {
    await stopTestDb();
  }, 30000);

  it('GET /api/health returns 200 and connected database status', async () => {
    const app = createApp();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.service).toBe('khelpalat-api');
    expect(res.body.database).toBe('connected');
  });
});
