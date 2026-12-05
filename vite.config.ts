import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: '/Customer-Churn-Engagement/',
  test: {
    exclude: [...configDefaults.exclude, 'tests/api_client.integration.test.ts'],
  },
})
