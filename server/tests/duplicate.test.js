import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { startDb, clearDb, stopDb, validLead } from './helpers/db.js';
import { Lead } from '../src/models/Lead.js';
import { upsertLead } from '../src/services/leadService.js';
import { leadSchema } from '../src/validation/leadSchema.js';

const parse = (over) => leadSchema.parse(validLead(over));
const HOUR = 3600 * 1000;
const t0 = new Date('2026-12-01T10:00:00Z');

beforeAll(startDb);
afterEach(clearDb);
afterAll(stopDb);

describe('duplicate rule (same email or phone within 24 hours)', () => {
  it('updates the existing lead when the same email is submitted again', async () => {
    await upsertLead(parse(), t0);
    const second = await upsertLead(parse({ message: 'Updated requirement for an app', phone: '9123456780' }), new Date(t0.getTime() + HOUR));
    expect(second.created).toBe(false);
    expect(await Lead.countDocuments()).toBe(1);
    const lead = await Lead.findOne();
    expect(lead.message).toBe('Updated requirement for an app');
    expect(lead.phone).toBe('9123456780');
    expect(lead.submissionCount).toBe(2);
  });

  it('updates the existing lead when the same phone is used with a different email', async () => {
    await upsertLead(parse(), t0);
    const second = await upsertLead(parse({ email: 'other@example.com' }), new Date(t0.getTime() + 2 * HOUR));
    expect(second.created).toBe(false);
    expect(await Lead.countDocuments()).toBe(1);
  });

  it('creates a NEW lead once more than 24 hours have passed', async () => {
    await upsertLead(parse(), t0);
    const later = await upsertLead(parse(), new Date(t0.getTime() + 25 * HOUR));
    expect(later.created).toBe(true);
    expect(await Lead.countDocuments()).toBe(2);
  });

  it('creates a new lead when both email and phone are different', async () => {
    await upsertLead(parse(), t0);
    const other = await upsertLead(parse({ email: 'b@example.com', phone: '9000000001' }), new Date(t0.getTime() + HOUR));
    expect(other.created).toBe(true);
    expect(await Lead.countDocuments()).toBe(2);
  });

  it('keeps the status when a duplicate updates the lead', async () => {
    const { lead } = await upsertLead(parse(), t0);
    await Lead.updateOne({ _id: lead._id }, { status: 'contacted' });
    await upsertLead(parse(), new Date(t0.getTime() + HOUR));
    expect((await Lead.findOne()).status).toBe('contacted');
  });
});
