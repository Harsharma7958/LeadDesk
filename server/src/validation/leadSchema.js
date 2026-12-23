import { z } from 'zod';
import { BUDGETS } from '../constants.js';

const text = (label) =>
  z.string({ required_error: `${label} is required`, invalid_type_error: `${label} must be text` });

// Phone: allow spaces/dashes and an optional +91 / 91 / 0 prefix, then require
// exactly 10 digits starting with 6-9 (valid Indian mobile numbers).
const phone = text('Phone')
  .trim()
  .transform((s) => s.replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, ''))
  .pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'));

// z.object() drops unknown keys, so a client cannot sneak in fields such as "status".
export const leadSchema = z.object({
  name: text('Name').trim().min(2, 'Name must be at least 2 characters').max(80, 'Name must be at most 80 characters'),
  email: text('Email').trim().toLowerCase().email('Enter a valid email address').max(254, 'Email is too long'),
  phone,
  company: text('Company').trim().min(1, 'Company is required').max(100, 'Company must be at most 100 characters'),
  budget: z.enum(BUDGETS, { errorMap: () => ({ message: 'Choose a budget' }) }),
  message: text('Message')
    .trim()
    .min(10, 'Message must be at least 10 characters')
    .max(2000, 'Message must be at most 2000 characters'),
});

// { field: "first error message" } - the shape the browser expects.
export function formatErrors(zodError) {
  const out = {};
  for (const issue of zodError.issues) {
    const key = issue.path[0] ?? 'form';
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
