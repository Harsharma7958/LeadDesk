import mongoose from 'mongoose';

const { Schema } = mongoose;

// One document per (limiter name, IP, time window). Kept in MongoDB rather than in memory
// because hosting platforms can run several instances or restart, which would reset memory.
const rateLimitSchema = new Schema({
  key: { type: String, required: true, unique: true },
  count: { type: Number, default: 0 },
  expireAt: { type: Date, required: true },
});
// MongoDB deletes expired documents automatically (TTL index), so the collection stays small.
rateLimitSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

export const RateLimit = mongoose.models.RateLimit || mongoose.model('RateLimit', rateLimitSchema);
