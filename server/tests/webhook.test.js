import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { startDb, clearDb, stopDb, validLead } from './helpers/db.js';
import { Lead } from '../src/models/Lead.js';
import { upsertLead } from '../src/services/leadService.js';
import { leadSchema } from '../src/validation/leadSchema.js';
import { deliverWebhook } from '../src/services/webhook.js';

const FAST = [0, 0, 0]; // no waiting between retries in tests
const make = async () => {
  const { lead } = await upsertLead(leadSchema.parse(validLead()));
  await Lead.updateOne({ _id: lead._id }, { status: 'qualified', 'webhook.state': 'pending' });
  return lead._id;
};
const reply = (status) => ({ ok: status >= 200 && status < 300, status });

beforeAll(startDb);
afterEach(clearDb);
afterAll(stopDb);

describe('webhook delivery with retries', () => {
  it('retries failures and succeeds on the 3rd attempt', async () => {
    const id = await make();
    const fetchImpl = vi.fn().mockResolvedValueOnce(reply(500)).mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce(reply(200));
    expect(await deliverWebhook(id, { fetchImpl, delaysMs: FAST })).toBe('sent');
    const lead = await Lead.findById(id);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(lead.webhook.state).toBe('sent');
    expect(lead.webhook.attempts).toBe(3);
  });

  it('gives up after 4 attempts and marks the webhook failed', async () => {
    const id = await make();
    const fetchImpl = vi.fn().mockResolvedValue(reply(503));
    expect(await deliverWebhook(id, { fetchImpl, delaysMs: FAST })).toBe('failed');
    expect(fetchImpl).toHaveBeenCalledTimes(4);
    const lead = await Lead.findById(id);
    expect(lead.webhook.state).toBe('failed');
    expect(lead.webhook.lastError).toBe('HTTP 503');
  });

  it('does not retry a 400 reply (retrying cannot fix our request)', async () => {
    const id = await make();
    const fetchImpl = vi.fn().mockResolvedValue(reply(400));
    expect(await deliverWebhook(id, { fetchImpl, delaysMs: FAST })).toBe('failed');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
