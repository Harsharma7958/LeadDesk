import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import { startDb, clearDb, stopDb, validLead } from './helpers/db.js';
import { hit } from '../src/services/rateLimit.js';
import { createApp } from '../src/app.js';
import { Lead } from '../src/models/Lead.js';

const HOUR = 3600 * 1000;
const app = createApp();

beforeAll(startDb);
afterEach(clearDb);
afterAll(stopDb);

describe('rate limit service', () => {
  const opts = { name: 't', id: '1.1.1.1', limit: 5, windowMs: HOUR };
  const t0 = new Date('2026-12-01T10:10:00Z');

  it('allows 5 hits and blocks the 6th', async () => {
    for (let i = 1; i <= 5; i++) expect((await hit({ ...opts, now: t0 })).allowed).toBe(true);
    const sixth = await hit({ ...opts, now: t0 });
    expect(sixth.allowed).toBe(false);
    expect(sixth.retryAfterSec).toBeGreaterThan(0);
  });

  it('counts each IP separately', async () => {
    for (let i = 0; i < 6; i++) await hit({ ...opts, now: t0 });
    expect((await hit({ ...opts, id: '2.2.2.2', now: t0 })).allowed).toBe(true);
  });

  it('starts fresh in the next hour', async () => {
    for (let i = 0; i < 6; i++) await hit({ ...opts, now: t0 });
    expect((await hit({ ...opts, now: new Date(t0.getTime() + HOUR) })).allowed).toBe(true);
  });

  it('handles many simultaneous requests without losing count', async () => {
    const results = await Promise.all(Array.from({ length: 8 }, () => hit({ ...opts, now: t0 })));
    expect(results.filter((r) => r.allowed)).toHaveLength(5);
  });
});

describe('POST /api/leads rate limit and spam protection', () => {
  const post = (ip, body) => request(app).post('/api/leads').set('X-Forwarded-For', ip).send(body);

  it('returns 429 on the 6th submission from one IP, but other IPs still work', async () => {
    for (let i = 0; i < 5; i++) {
      expect((await post('8.8.8.8', validLead({ email: `p${i}@example.com`, phone: `98000000${i}0` }))).status).toBe(200);
    }
    const blocked = await post('8.8.8.8', validLead({ email: 'p9@example.com', phone: '9800000099' }));
    expect(blocked.status).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();
    expect((await post('9.9.9.9', validLead({ email: 'z@example.com', phone: '9811111111' }))).status).toBe(200);
  });

  it('silently ignores honeypot submissions (nothing is saved)', async () => {
    const res = await post('7.7.7.7', validLead({ website: 'http://spam.example' }));
    expect(res.status).toBe(200);
    expect(await Lead.countDocuments()).toBe(0);
  });
});
