import { Lead } from '../models/Lead.js';
import { DAY_MS } from '../constants.js';

// Duplicate rule: if a lead with the same email OR the same phone was last submitted within
// the past 24 hours, update that lead instead of creating a new one.
// findOneAndUpdate is a single atomic database operation (find + update together).
export async function upsertLead(data, now = new Date()) {
  const since = new Date(now.getTime() - DAY_MS);

  const existing = await Lead.findOneAndUpdate(
    { lastSubmittedAt: { $gte: since }, $or: [{ email: data.email }, { phone: data.phone }] },
    {
      $set: {
        name: data.name,
        email: data.email,
        phone: data.phone,
        company: data.company,
        budget: data.budget,
        message: data.message,
        lastSubmittedAt: now,
      },
      $inc: { submissionCount: 1 },
    },
    { new: true, sort: { lastSubmittedAt: -1 } }
  );
  if (existing) return { lead: existing, created: false };

  const lead = await Lead.create({
    ...data,
    lastSubmittedAt: now,
    statusHistory: [{ status: 'new', at: now }],
  });
  return { lead, created: true };
}
