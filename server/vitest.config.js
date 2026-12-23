import { defineConfig } from 'vitest/config';

// Fake settings used only while testing. The tests use an in-memory MongoDB, never your real one.
export default defineConfig({
  test: {
    environment: 'node',
    testTimeout: 60000,
    hookTimeout: 180000, // first run downloads a MongoDB binary for the in-memory database
    env: {
      NODE_ENV: 'test',
      ADMIN_PASSWORD: 'test-admin-password',
      SESSION_SECRET: 'test-session-secret-0123456789abcdef',
      CRON_SECRET: 'test-cron-secret',
      WEBHOOK_URL: 'https://hooks.example.test/lead',
    },
  },
});
