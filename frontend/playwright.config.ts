import { defineConfig, devices } from '@playwright/test'

const baseURL = process.env.PROCUREX_TEST_URL ?? 'http://localhost:5173'
const startStack = process.env.PROCUREX_START_STACK === '1'

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: 'html',
  timeout: 60_000,

  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  webServer: {
    stdout: 'pipe',
    command: startStack ? 'npm --prefix .. run dev' : 'npm run dev',
    url: startStack ? `${baseURL}/api/health` : baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: startStack ? 210_000 : 30_000,
  },
})
