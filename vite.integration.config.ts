import { configDefaults, defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    include: ['tests/api_client.integration.test.ts'],
    exclude: configDefaults.exclude,
    testTimeout: 30_000,
  },
});
