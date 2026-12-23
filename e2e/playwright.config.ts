import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: __dirname,
  testMatch: 'flow.spec.ts',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:3210',
    headless: true,
    trace: 'off',
  },
  webServer: {
    command: 'bash e2e/start_server.sh',
    cwd: process.cwd(),
    url: 'http://127.0.0.1:3210/api/health',
    reuseExistingServer: false,
    timeout: 240_000,
  },
})
