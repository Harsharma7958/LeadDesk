import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import request from 'supertest';
import { startDb, clearDb, stopDb, validLead } from './helpers/db.js';
import { createApp } from '../src/app.js';
import { Lead } from '../src/models/Lead.js';
import { upsertLead } from '../src/services/leadService.js';
import { leadSchema } from '../src/validation/leadSchema.js';

const app = createApp();
const seed = (over) => upsertLead(leadSchema.parse(validLead(over)));

async function loggedInAgent() {
  const agent = request.agent(app);
  const res = await agent.post('/api/admin/login').send({ password: 'test-admin-password' });
  expect(res.status).toBe(200);
  return agent;
}

beforeAll(startDb);
afterEach(async () => {
  vi.restoreAllMocks();
  await clearDb();
});
afterAll(stopDb);

describe('public form: server-side validation', () => {
  it('saves a valid lead', async () => {
    const res = await request(app).post('/api/leads').set('X-Forwarded-For', '1.0.0.1').send(validLead());
    expect(res.status).toBe(200);
    const lead = await Lead.findOne();
    expect(lead.email).toBe('asha@example.com');
    expect(lead.statusHistory).toHaveLength(1);
  });

  it('rejects bad data with 400 and field errors, even without using the form', async () => {
    const res = await request(app).post('/api/leads').set('X-Forwarded-For', '1.0.0.2').send({ name: 'x', email: 'bad', phone: '1', budget: 'x', message: '' });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.errors)).toEqual(expect.arrayContaining(['name', 'email', 'phone', 'budget', 'message']));
    expect(await Lead.countDocuments()).toBe(0);
  });

  it('ignores a client-supplied status', async () => {
    await request(app).post('/api/leads').set('X-Forwarded-For', '1.0.0.3').send(validLead({ status: 'qualified' }));
    expect((await Lead.findOne()).status).toBe('new');
  });
});

describe('admin area', () => {
  it('blocks every admin API without a session', async () => {
    for (const [method, url] of [['get', '/api/admin/leads'], ['get', '/api/admin/export'], ['get', '/api/admin/me'], ['patch', '/api/admin/leads/507f1f77bcf86cd799439011/status']]) {
      expect((await request(app)[method](url)).status).toBe(401);
    }
  });

  it('rejects a wrong password and a forged cookie', async () => {
    expect((await request(app).post('/api/admin/login').send({ password: 'nope' })).status).toBe(401);
    const forged = await request(app).get('/api/admin/leads').set('Cookie', 'ld_session=abc.def');
    expect(forged.status).toBe(401);
  });

  it('login sets an httpOnly cookie', async () => {
    const res = await request(app).post('/api/admin/login').send({ password: 'test-admin-password' });
    expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly/i);
    expect(res.headers['set-cookie'][0]).toMatch(/SameSite=Strict/i);
  });

  it('lists newest first, searches by name/email/phone and filters by budget', async () => {
    await seed({ name: 'Old Lead', email: 'old@example.com', phone: '9000000001', budget: 'under-50k' });
    await new Promise((r) => setTimeout(r, 15));
    await seed({ name: 'New Lead', email: 'new@example.com', phone: '9000000002', budget: 'above-10l' });
    const agent = await loggedInAgent();

    const all = await agent.get('/api/admin/leads');
    expect(all.body.leads.map((l) => l.name)).toEqual(['New Lead', 'Old Lead']);
    expect((await agent.get('/api/admin/leads?search=old@')).body.leads).toHaveLength(1);
    expect((await agent.get('/api/admin/leads?search=9000000002')).body.leads[0].name).toBe('New Lead');
    expect((await agent.get('/api/admin/leads?budget=under-50k')).body.leads[0].name).toBe('Old Lead');
  });

  it('rejects operator injection and treats search text literally', async () => {
    const agent = await loggedInAgent();
    expect((await agent.get('/api/admin/leads?budget[$ne]=x')).status).toBe(400);
    expect((await agent.get('/api/admin/leads?search=.*')).body.leads).toHaveLength(0);
  });

  it('changes status, records a timestamped history, and exports filtered CSV', async () => {
    const { lead } = await seed({ name: '=HYPERLINK("evil")' });
    const agent = await loggedInAgent();
    const res = await agent.patch(`/api/admin/leads/${lead._id}/status`).send({ status: 'contacted' });
    expect(res.body.changed).toBe(true);
    expect(res.body.lead.statusHistory.map((h) => h.status)).toEqual(['new', 'contacted']);
    expect(res.body.lead.statusHistory[1].at).toBeTruthy();
    expect((await agent.patch(`/api/admin/leads/${lead._id}/status`).send({ status: 'bogus' })).status).toBe(400);

    const csv = await agent.get('/api/admin/export?status=contacted');
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text).toContain("'=HYPERLINK"); // formula injection neutralised
    expect((await agent.get('/api/admin/export?status=lost')).text.trim().split('\n')).toHaveLength(1); // header only
  });

  it('sends the webhook when a lead becomes qualified', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, status: 200 });
    const { lead } = await seed();
    const agent = await loggedInAgent();
    await agent.patch(`/api/admin/leads/${lead._id}/status`).send({ status: 'qualified' });
    await vi.waitFor(async () => expect((await Lead.findById(lead._id)).webhook.state).toBe('sent'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).event).toBe('lead.qualified');
  });
});

describe('GET /api/cron/daily', () => {
  it('needs the secret header', async () => {
    expect((await request(app).get('/api/cron/daily')).status).toBe(401);
    expect((await request(app).get('/api/cron/daily').set('x-cron-secret', 'wrong')).status).toBe(401);
  });

  it('returns zero-filled counts by status and budget for yesterday', async () => {
    const res = await request(app).get('/api/cron/daily').set('x-cron-secret', 'test-cron-secret');
    expect(res.status).toBe(200);
    expect(res.body.byStatus).toEqual({ new: 0, contacted: 0, qualified: 0, lost: 0 });
    expect(res.body.byBudget['under-50k']).toBe(0);
    expect(res.body.timezone).toBe('Asia/Kolkata');
  });

  it('counts a lead created yesterday (India time)', async () => {
    const { yesterdayRangeIST } = await import('../src/utils/time.js');
    const { start } = yesterdayRangeIST();
    const { lead } = await seed({ budget: 'above-10l' });
    await Lead.collection.updateOne({ _id: lead._id }, { $set: { createdAt: new Date(start.getTime() + 3600 * 1000) } });
    const res = await request(app).get('/api/cron/daily').set('x-cron-secret', 'test-cron-secret');
    expect(res.body.totalNewLeads).toBe(1);
    expect(res.body.byBudget['above-10l']).toBe(1);
  });
});
