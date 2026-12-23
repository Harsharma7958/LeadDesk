import { hit } from '../services/rateLimit.js';

// Express middleware: allow `limit` requests per `windowMs` for each IP address.
export function limitBy({ name, limit, windowMs }) {
  return async (req, res, next) => {
    try {
      const result = await hit({ name, id: req.ip, limit, windowMs });
      res.set('RateLimit-Remaining', String(result.remaining));
      if (!result.allowed) {
        res.set('Retry-After', String(result.retryAfterSec));
        return res.status(429).json({ ok: false, error: 'Too many requests. Please try again later.' });
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
