import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cfg } from './config.js';
import healthRouter from './routes/health.js';
import leadsRouter from './routes/leads.js';
import adminRouter from './routes/admin.js';
import cronRouter from './routes/cron.js';
import { errorHandler, notFoundApi } from './middleware/errorHandler.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(here, '../../client/dist');

// Builds the app without starting it, so tests can import it with Supertest.
export function createApp() {
  const app = express();
  app.set('trust proxy', 1); // behind Render's proxy: use the real client IP (needed for rate limiting)
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: { useDefaults: true, directives: { 'upgrade-insecure-requests': cfg().isProd ? [] : null } } }));
  app.use(express.json({ limit: '10kb' })); // small limit: our biggest valid body is a few KB
  app.use(cookieParser());

  app.use('/api/health', healthRouter);
  app.use('/api/leads', leadsRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/cron', cronRouter);
  app.use('/api', notFoundApi); // unknown /api/... paths get JSON 404, not the React page

  // In production Express also serves the built React app, so the site is one service on one origin.
  if (existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}
