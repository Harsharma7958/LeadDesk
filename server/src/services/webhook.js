import { Lead } from '../models/Lead.js';
import { cfg } from '../config.js';

export const RETRY_DELAYS_MS = [1000, 5000, 25000]; // 1 first try + 3 retries = 4 attempts
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// POST the lead as JSON to WEBHOOK_URL. Retries on network errors, timeouts, 5xx, 429 and 408.
// Other 4xx replies mean our request is wrong, so retrying would not help.
// Progress is stored on the lead (webhook.state) so a failure is visible in the admin screen.
export async function deliverWebhook(leadId, { fetchImpl = globalThis.fetch, delaysMs = RETRY_DELAYS_MS } = {}) {
  const url = cfg().webhookUrl;
  if (!url) return 'skipped';

  const lead = await Lead.findById(leadId).lean();
  if (!lead) return 'missing';

  const qualifiedAt = [...lead.statusHistory].reverse().find((h) => h.status === 'qualified')?.at ?? new Date();
  const body = JSON.stringify({
    event: 'lead.qualified',
    sentAt: new Date().toISOString(),
    lead: {
      id: String(lead._id),
      name: lead.name,
      email: lead.email,
      phone: lead.phone,
      company: lead.company,
      budget: lead.budget,
      message: lead.message,
      status: lead.status,
      qualifiedAt,
    },
  });
  // Lets the receiver ignore a duplicate if we ever deliver the same event twice.
  const idempotencyKey = `${lead._id}:${new Date(qualifiedAt).getTime()}`;

  let lastError = '';
  for (let attempt = 1; attempt <= delaysMs.length + 1; attempt++) {
    let retryable = true;
    try {
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-LeadDesk-Event': 'lead.qualified', 'Idempotency-Key': idempotencyKey },
        body,
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const now = new Date();
        await Lead.updateOne(
          { _id: leadId },
          { $set: { 'webhook.state': 'sent', 'webhook.attempts': attempt, 'webhook.lastError': '', 'webhook.lastAttemptAt': now, 'webhook.sentAt': now } }
        );
        return 'sent';
      }
      lastError = `HTTP ${res.status}`;
      retryable = res.status >= 500 || res.status === 429 || res.status === 408;
    } catch (err) {
      lastError = err?.message || String(err);
    }

    await Lead.updateOne(
      { _id: leadId },
      { $set: { 'webhook.attempts': attempt, 'webhook.lastError': lastError, 'webhook.lastAttemptAt': new Date() } }
    );
    if (!retryable || attempt > delaysMs.length) break;
    await sleep(delaysMs[attempt - 1]); // wait longer each time (exponential-style backoff)
  }

  await Lead.updateOne({ _id: leadId }, { $set: { 'webhook.state': 'failed' } });
  console.error(`[webhook] giving up on lead ${leadId}: ${lastError}`);
  return 'failed';
}

// If the server restarted while deliveries were in progress, finish them on startup.
export async function resumePendingWebhooks() {
  const pending = await Lead.find({ 'webhook.state': 'pending' }).select('_id').lean();
  for (const { _id } of pending) {
    deliverWebhook(_id).catch((err) => console.error('[webhook] resume failed', err));
  }
  return pending.length;
}
