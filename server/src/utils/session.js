import crypto from 'node:crypto';
import { cfg } from '../config.js';

export const COOKIE_NAME = 'ld_session';
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

const sign = (data) => crypto.createHmac('sha256', cfg().sessionSecret).update(data).digest('base64url');

// Token = base64url(payload) + "." + HMAC signature. Without SESSION_SECRET nobody can forge one.
export function createSessionToken(now = Date.now()) {
  const payload = Buffer.from(
    JSON.stringify({ role: 'admin', exp: now + SESSION_TTL_MS, n: crypto.randomBytes(8).toString('hex') })
  ).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(token, now = Date.now()) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const a = Buffer.from(sig);
  const b = Buffer.from(sign(payload));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (data.role !== 'admin' || typeof data.exp !== 'number' || data.exp <= now) return null;
    return data;
  } catch {
    return null;
  }
}

// httpOnly: JavaScript cannot read it (protects from XSS theft).
// secure: only sent over HTTPS in production. sameSite=strict: not sent on cross-site requests (CSRF).
export function cookieOptions() {
  return { httpOnly: true, sameSite: 'strict', secure: cfg().isProd, path: '/' };
}
