import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: ['./tests/globalSetup.ts'],
    testTimeout: 30000,
    hookTimeout: 30000,
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      PORT: '4099',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5434/khelpalat_test?schema=public',
      JWT_SECRET: 'khelpalat-test-secret-key-32-characters',
      JWT_EXPIRES_IN: '1d',
      FRONTEND_ORIGIN: 'http://localhost:5173',
      UPLOAD_DIR: 'uploads-test',
    },
  },
});
