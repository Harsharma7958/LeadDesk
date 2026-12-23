import 'dotenv/config';

// Read env variables lazily (at call time) so tests can set them before use.
export function cfg() {
  const e = process.env;
  return {
    port: Number(e.PORT) || 5000,
    mongoUri: e.MONGODB_URI,
    adminPassword: e.ADMIN_PASSWORD,
    sessionSecret: e.SESSION_SECRET,
    cronSecret: e.CRON_SECRET || '',
    webhookUrl: e.WEBHOOK_URL || '',
    isProd: e.NODE_ENV === 'production',
  };
}

// Fail at startup with a clear message instead of failing mysteriously later.
export function assertConfig() {
  const c = cfg();
  const problems = [];
  if (!c.mongoUri) problems.push('MONGODB_URI is missing');
  if (!c.adminPassword) problems.push('ADMIN_PASSWORD is missing');
  if (!c.sessionSecret || c.sessionSecret.length < 16) problems.push('SESSION_SECRET is missing or shorter than 16 characters');
  if (problems.length) throw new Error('Bad configuration: ' + problems.join('; '));
}
