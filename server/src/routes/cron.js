import { Router } from 'express';
import { Lead } from '../models/Lead.js';
import { cfg } from '../config.js';
import { BUDGETS, STATUSES } from '../constants.js';
import { safeEqual } from '../utils/safeEqual.js';
import { yesterdayRangeIST } from '../utils/time.js';

const router = Router();

const toCounts = (keys, rows) => {
  const out = Object.fromEntries(keys.map((k) => [k, 0]));
  for (const r of rows) if (r._id in out) out[r._id] = r.count;
  return out;
};

// Called once a day by an external scheduler (see OPERATIONS.md) with header  x-cron-secret: <CRON_SECRET>
router.get('/daily', async (req, res, next) => {
  try {
    const secret = cfg().cronSecret;
    if (!secret || !safeEqual(req.get('x-cron-secret') || '', secret)) {
      return res.status(401).json({ ok: false, error: 'Unauthorized' });
    }
    const { start, end, date } = yesterdayRangeIST();
    const created = { createdAt: { $gte: start, $lt: end } };

    const [byStatus, byBudget, webhooksFailed] = await Promise.all([
      Lead.aggregate([{ $match: created }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
      Lead.aggregate([{ $match: created }, { $group: { _id: '$budget', count: { $sum: 1 } } }]),
      Lead.countDocuments({ 'webhook.state': 'failed' }),
    ]);
    const statusCounts = toCounts(STATUSES, byStatus);

    res.json({
      ok: true,
      date, // the Indian calendar day being reported
      timezone: 'Asia/Kolkata',
      totalNewLeads: Object.values(statusCounts).reduce((a, b) => a + b, 0),
      byStatus: statusCounts,
      byBudget: toCounts(BUDGETS, byBudget),
      webhooksFailed, // all-time leads whose webhook still needs attention
    });
  } catch (err) {
    next(err);
  }
});

export default router;
