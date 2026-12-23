import mongoose from 'mongoose';
import { BUDGETS, STATUSES } from '../constants.js';

const { Schema } = mongoose;

// Every status change is appended here with a timestamp (never edited or removed).
const historyEntry = new Schema(
  { status: { type: String, enum: STATUSES, required: true }, at: { type: Date, required: true } },
  { _id: false }
);

// Delivery state of the "lead qualified" webhook, kept on the lead so staff can see failures.
const webhookInfo = new Schema(
  {
    state: { type: String, enum: ['none', 'pending', 'sent', 'failed'], default: 'none' },
    attempts: { type: Number, default: 0 },
    lastError: String,
    lastAttemptAt: Date,
    sentAt: Date,
  },
  { _id: false }
);

const leadSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, required: true, trim: true },
    company: { type: String, required: true, trim: true },
    budget: { type: String, enum: BUDGETS, required: true },
    message: { type: String, required: true, trim: true },
    status: { type: String, enum: STATUSES, default: 'new' },
    statusHistory: { type: [historyEntry], default: [] },
    submissionCount: { type: Number, default: 1 },
    lastSubmittedAt: { type: Date, required: true },
    webhook: { type: webhookInfo, default: () => ({}) },
  },
  { timestamps: true }
);

// Indexes match the queries we run: newest-first list, duplicate lookup, filters.
leadSchema.index({ createdAt: -1, _id: -1 });
leadSchema.index({ email: 1, lastSubmittedAt: -1 });
leadSchema.index({ phone: 1, lastSubmittedAt: -1 });
leadSchema.index({ status: 1, createdAt: -1 });
leadSchema.index({ budget: 1, createdAt: -1 });
leadSchema.index({ 'webhook.state': 1 });

export const Lead = mongoose.models.Lead || mongoose.model('Lead', leadSchema);
