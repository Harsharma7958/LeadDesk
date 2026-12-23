// Turn a value into one safe CSV cell.
export function csvCell(value) {
  if (value === null || value === undefined) return '';
  let s = value instanceof Date ? value.toISOString() : String(value);
  // CSV/formula injection: Excel runs cells starting with = + - @ as formulas. Prefix a quote to neutralise.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export const csvRow = (cells) => cells.map(csvCell).join(',') + '\r\n';

export const CSV_HEADERS = ['id', 'name', 'email', 'phone', 'company', 'budget', 'status', 'message', 'submissions', 'created_at', 'last_submitted_at'];

export const leadToCsvRow = (l) =>
  csvRow([l._id, l.name, l.email, l.phone, l.company, l.budget, l.status, l.message, l.submissionCount, l.createdAt, l.lastSubmittedAt]);
