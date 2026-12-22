import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
import { config } from 'dotenv'
config({ quiet: true })
const port = process.env.WEB_PORT || '3000'
const executablePath =
  process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60000,
  workers: 1,
  use: {
    baseURL: 'http://localhost:' + port,
    launchOptions: { executablePath },
    reducedMotion: 'reduce',
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:' + port + '/api/health',
    reuseExistingServer: true,
    timeout: 60000,
  },
})
