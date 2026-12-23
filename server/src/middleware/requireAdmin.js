import { COOKIE_NAME, verifySessionToken } from '../utils/session.js';

// Put this on EVERY admin API route - hiding the page in the browser is not security.
export function requireAdmin(req, res, next) {
  if (!verifySessionToken(req.cookies?.[COOKIE_NAME])) {
    return res.status(401).json({ ok: false, error: 'Please log in' });
  }
  next();
}
