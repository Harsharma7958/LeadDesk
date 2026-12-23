import { Router } from 'express';
import { leadSchema, formatErrors } from '../validation/leadSchema.js';
import { upsertLead } from '../services/leadService.js';
import { limitBy } from '../middleware/rateLimit.js';
import { HOUR_MS, SUBMIT_LIMIT_PER_HOUR } from '../constants.js';

const router = Router();

// Same reply whether the lead was new, updated, or a bot: callers learn nothing
// (for example whether an email is already in our system).
const THANKS = { ok: true, message: 'Thanks! We will get back to you soon.' };

router.post(
  '/',
  limitBy({ name: 'lead-submit', limit: SUBMIT_LIMIT_PER_HOUR, windowMs: HOUR_MS }),
  async (req, res, next) => {
    try {
      // Honeypot: the form has a hidden "website" field real people never fill in. Bots do.
      // We pretend it worked and save nothing.
      if (req.body && req.body.website) return res.json(THANKS);

      // Server-side validation: runs even if someone skips the browser form entirely.
      const parsed = leadSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ ok: false, errors: formatErrors(parsed.error) });

      await upsertLead(parsed.data);
      res.json(THANKS);
    } catch (err) {
      next(err);
    }
  }
);

export default router;
