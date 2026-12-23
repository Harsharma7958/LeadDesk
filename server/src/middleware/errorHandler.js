export const httpError = (status, message) => Object.assign(new Error(message), { status });

export function notFoundApi(req, res) {
  res.status(404).json({ ok: false, error: 'Not found' });
}

// Last-resort handler: never leak stack traces or internals to the caller.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return res.end(); // e.g. CSV export failed half way
  if (err.type === 'entity.parse.failed') return res.status(400).json({ ok: false, error: 'Invalid JSON body' });
  if (err.type === 'entity.too.large') return res.status(413).json({ ok: false, error: 'Request body too large' });
  const status = err.status && err.status < 600 ? err.status : 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ ok: false, error: status < 500 ? err.message : 'Something went wrong' });
}
