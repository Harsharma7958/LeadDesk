import { describe, it, expect } from 'vitest';
import { leadSchema, formatErrors } from '../src/validation/leadSchema.js';
import { validLead } from './helpers/db.js';

const check = (over) => leadSchema.safeParse(validLead(over));

describe('lead validation (server rules)', () => {
  it('accepts a valid lead and normalises email to lowercase', () => {
    const r = check({ email: '  Asha@Example.COM ' });
    expect(r.success).toBe(true);
    expect(r.data.email).toBe('asha@example.com');
  });

  it('rejects a bad email', () => {
    const r = check({ email: 'not-an-email' });
    expect(r.success).toBe(false);
    expect(formatErrors(r.error).email).toMatch(/valid email/i);
  });

  it('accepts +91 and spaces but stores 10 digits only', () => {
    const r = check({ phone: '+91 98765-43210' });
    expect(r.success).toBe(true);
    expect(r.data.phone).toBe('9876543210');
  });

  it.each(['12345', '5876543210', '98765432101', 'abcdefghij', '+1 9876543210'])('rejects phone %s', (phone) => {
    const r = check({ phone });
    expect(r.success).toBe(false);
    expect(formatErrors(r.error).phone).toBeTruthy();
  });

  it('rejects a budget that is not in the list', () => {
    expect(check({ budget: 'a-million-dollars' }).success).toBe(false);
  });

  it('rejects a too-short message and reports every bad field', () => {
    const r = check({ message: 'hi', name: 'A' });
    expect(r.success).toBe(false);
    const errors = formatErrors(r.error);
    expect(errors.message).toBeTruthy();
    expect(errors.name).toBeTruthy();
  });

  it('rejects wrong types instead of crashing (e.g. objects used for NoSQL injection)', () => {
    expect(check({ email: { $ne: null } }).success).toBe(false);
    expect(check({ phone: 9876543210 }).success).toBe(false);
  });

  it('drops unknown fields such as status', () => {
    const r = check({ status: 'qualified', isAdmin: true });
    expect(r.success).toBe(true);
    expect(r.data).not.toHaveProperty('status');
    expect(r.data).not.toHaveProperty('isAdmin');
  });
});
