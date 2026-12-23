import { Router } from 'express';
import mongoose from 'mongoose';
import { Lead } from '../models/Lead.js';
import { cfg } from '../config.js';
import { BUDGETS, STATUSES } from '../constants.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import { limitBy } from '../middleware/rateLimit.js';
import { httpError } from '../middleware/errorHandler.js';
import { COOKIE_NAME, cookieOptions, createSessionToken } from '../utils/session.js';
import { safeEqual } from '../utils/safeEqual.js';
import { deliverWebhook } from '../services/webhook.js';
import { CSV_HEADERS, csvRow, leadToCsvRow } from '../services/csv.js';

const router = Router();

// ---- auth -------------------------------------------------------------

// 10 attempts per IP per 15 minutes stops password guessing.
router.post('/login', limitBy({ name: 'admin-login', limit: 10, windowMs: 15 * 60 * 1000 }), (req, res) => {
  const password = req.body?.password;
  if (typeof password !== 'string' || !safeEqual(password, cfg().adminPassword)) {
    return res.status(401).json({ ok: false, error: 'Incorrect password' });
  }
  res.cookie(COOKIE_NAME, createSessionToken(), { ...cookieOptions(), maxAge: 8 * 60 * 60 * 1000 });
  res.json({ ok: true });
});

router.post('/logout', (req, res) => {
  res.clearCookie(COOKIE_NAME, cookieOptions());
  res.json({ ok: true });
});

router.get('/me', requireAdmin, (req, res) => res.json({ ok: true }));

// ---- helpers ----------------------------------------------------------

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Build the MongoDB filter from query-string values. Everything is checked to be a plain
// string first, so `?budget[$ne]=x` cannot inject a MongoDB operator (NoSQL injection).
function buildFilter(query) {
  const filter = {};
  const search = typeof query.search === 'string' ? query.search.trim().slice(0, 100) : '';
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i'); // escaped, so user text is never a regex
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }
  if (query.budget) {
    if (typeof query.budget !== 'string' || !BUDGETS.includes(query.budget)) throw httpError(400, 'Unknown budget filter');
    filter.budget = query.budget;
  }
  if (query.status) {
    if (typeof query.status !== 'string' || !STATUSES.includes(query.status)) throw httpError(400, 'Unknown status filter');
    filter.status = query.status;
  }
  return filter;
}

const NEWEST_FIRST = { createdAt: -1, _id: -1 };

// ---- leads ------------------------------------------------------------

router.get('/leads', requireAdmin, async (req, res, next) => {
  try {
    const filter = buildFilter(req.query);
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));
    const [leads, total] = await Promise.all([
      Lead.find(filter).sort(NEWEST_FIRST).skip((page - 1) * limit).limit(limit).select('-__v').lean(),
      Lead.countDocuments(filter),
    ]);
    res.json({ ok: true, leads, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (err) {
    next(err);
  }
});

router.patch('/leads/:id/status', requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    const status = req.body?.status;
    if (!mongoose.isValidObjectId(id)) throw httpError(400, 'Invalid lead id');
    if (typeof status !== 'string' || !STATUSES.includes(status)) {
      throw httpError(400, `Status must be one of: ${STATUSES.join(', ')}`);
    }

    const sendWebhook = status === 'qualified' && Boolean(cfg().webhookUrl);
    const set = { status };
    if (sendWebhook) Object.assign(set, { 'webhook.state': 'pending', 'webhook.attempts': 0, 'webhook.lastError': '' });

    // One atomic update: set the new status AND append a timestamped history entry.
    // The { status: { $ne: status } } condition means "only if it really changes".
    const lead = await Lead.findOneAndUpdate(
      { _id: id, status: { $ne: status } },
      { $set: set, $push: { statusHistory: { status, at: new Date() } } },
      { new: true }
    ).lean();

    if (!lead) {
      const existing = await Lead.findById(id).lean();
      if (!existing) throw httpError(404, 'Lead not found');
      return res.json({ ok: true, changed: false, lead: existing });
    }

    // Do NOT wait for the webhook: the staff member should not be blocked by a slow or broken receiver.
    if (sendWebhook) deliverWebhook(lead._id).catch((err) => console.error('[webhook] crashed', err));
    res.json({ ok: true, changed: true, lead });
  } catch (err) {
    next(err);
  }
});

router.post('/leads/:id/webhook/retry', requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) throw httpError(400, 'Invalid lead id');
    if (!cfg().webhookUrl) throw httpError(400, 'WEBHOOK_URL is not configured');
    const lead = await Lead.findOneAndUpdate(
      { _id: id, status: 'qualified' },
      { $set: { 'webhook.state': 'pending', 'webhook.attempts': 0, 'webhook.lastError': '' } },
      { new: true }
    ).lean();
    if (!lead) throw httpError(404, 'Qualified lead not found');
    deliverWebhook(lead._id).catch((err) => console.error('[webhook] crashed', err));
    res.status(202).json({ ok: true, lead });
  } catch (err) {
    next(err);
  }
});

// ---- CSV export of the current filtered list ---------------------------

router.get('/export', requireAdmin, async (req, res, next) => {
  try {
    const filter = buildFilter(req.query);
    const day = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="leads-${day}.csv"`);
    res.write('\uFEFF' + csvRow(CSV_HEADERS)); // BOM so Excel reads UTF-8 (e.g. the rupee sign) correctly
    // A cursor streams rows one by one instead of loading every lead into memory.
    for await (const lead of Lead.find(filter).sort(NEWEST_FIRST).lean().cursor()) {
      res.write(leadToCsvRow(lead));
    }
    res.end();
  } catch (err) {
    next(err);
  }
});

export default router;
