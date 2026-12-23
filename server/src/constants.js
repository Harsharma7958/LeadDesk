// Single place for the allowed values, so validation, the database and filters always agree.
export const BUDGETS = ['under-50k', '50k-2l', '2l-10l', 'above-10l'];
export const STATUSES = ['new', 'contacted', 'qualified', 'lost'];

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

export const SUBMIT_LIMIT_PER_HOUR = 5; // public form: 5 submissions per IP per hour
