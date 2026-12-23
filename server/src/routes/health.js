import { Router } from 'express';
import mongoose from 'mongoose';

const router = Router();

// Used by the host and by uptime monitors: confirms the app AND the database are reachable.
router.get('/', async (req, res) => {
  try {
    await mongoose.connection.db.admin().ping();
    res.json({ ok: true, db: 'up' });
  } catch {
    res.status(503).json({ ok: false, db: 'down' });
  }
});

export default router;
