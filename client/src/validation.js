// Browser-side checks for instant feedback. They mirror server/src/validation/leadSchema.js,
// but the SERVER is the real gatekeeper: these can be bypassed, the server's cannot.
import { BUDGETS } from './constants.js';

export function normalisePhone(raw) {
  return raw.trim().replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, '');
}

export function validateLead(v) {
  const e = {};
  const name = v.name.trim();
  if (name.length < 2) e.name = 'Name must be at least 2 characters';
  else if (name.length > 80) e.name = 'Name must be at most 80 characters';

  const email = v.email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) e.email = 'Enter a valid email address';
  else if (email.length > 254) e.email = 'Email is too long';

  if (!/^[6-9]\d{9}$/.test(normalisePhone(v.phone))) e.phone = 'Enter a valid 10-digit Indian mobile number';

  const company = v.company.trim();
  if (!company) e.company = 'Company is required';
  else if (company.length > 100) e.company = 'Company must be at most 100 characters';

  if (!BUDGETS.some((b) => b.value === v.budget)) e.budget = 'Choose a budget';

  const message = v.message.trim();
  if (message.length < 10) e.message = 'Message must be at least 10 characters';
  else if (message.length > 2000) e.message = 'Message must be at most 2000 characters';
  return e;
}
