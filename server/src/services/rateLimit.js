import { RateLimit } from '../models/RateLimit.js';

// Fixed-window counter. The window number is floor(time / windowMs), e.g. "hour #482113".
// One atomic upsert+$inc per request means two simultaneous requests can never both read "4".
export async function hit({ name, id, limit, windowMs, now = new Date() }) {
  const bucket = Math.floor(now.getTime() / windowMs);
  const key = `${name}:${id}:${bucket}`;
  const update = { $inc: { count: 1 }, $setOnInsert: { expireAt: new Date((bucket + 2) * windowMs) } };

  let doc;
  try {
    doc = await RateLimit.findOneAndUpdate({ key }, update, { upsert: true, new: true });
  } catch (err) {
    // Two first-requests can race to create the same key; the loser gets a duplicate-key error. Retry once.
    if (err?.code !== 11000) throw err;
    doc = await RateLimit.findOneAndUpdate({ key }, update, { upsert: true, new: true });
  }
  const resetAt = (bucket + 1) * windowMs;
  return {
    allowed: doc.count <= limit,
    count: doc.count,
    remaining: Math.max(0, limit - doc.count),
    retryAfterSec: Math.max(1, Math.ceil((resetAt - now.getTime()) / 1000)),
  };
}
