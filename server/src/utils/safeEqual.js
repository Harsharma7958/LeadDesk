import crypto from 'node:crypto';

// Compare secrets in constant time. Hashing first makes both buffers the same length,
// which timingSafeEqual requires, and avoids leaking the length of the real secret.
export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}
