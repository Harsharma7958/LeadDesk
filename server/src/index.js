import { assertConfig, cfg } from './config.js';
import { connectDb } from './db.js';
import { createApp } from './app.js';
import { resumePendingWebhooks } from './services/webhook.js';

assertConfig();
await connectDb(cfg().mongoUri);
const app = createApp();
app.listen(cfg().port, () => console.log(`LeadDesk listening on port ${cfg().port}`));

resumePendingWebhooks()
  .then((n) => n && console.log(`Resuming ${n} pending webhook(s)`))
  .catch((err) => console.error('resumePendingWebhooks failed', err));
