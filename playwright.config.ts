import { defineConfig, chromium } from '@playwright/test'
import { existsSync } from 'node:fs'
import { config } from 'dotenv'
import { randomBytes } from 'node:crypto'
config({ quiet: true })
const baseURL = 'http://127.0.0.1:3100'
process.env.ROADWATCH_TEST_PASSWORD ??= randomBytes(24).toString('hex')
const windowsBrowser = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].find((p) => existsSync(p))
const executablePath =
  process.env.CHROMIUM_PATH ||
  (existsSync('/usr/bin/chromium')
    ? '/usr/bin/chromium'
    : existsSync(chromium.executablePath())
      ? undefined
      : windowsBrowser)
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60000,
  workers: 1,
  use: {
    baseURL,
    launchOptions: { executablePath },
    reducedMotion: 'reduce',
  },
  webServer: {
    command: 'node scripts/dev.mjs --demo --e2e',
    env: {
      WEB_PORT: '3100',
      API_PORT: '4200',
      VISION_PORT: '8200',
      DATABASE_PORT: '55434',
      DEMO_PASSWORD: process.env.ROADWATCH_TEST_PASSWORD,
    },
    url: baseURL + '/api/health',
    gracefulShutdown: { signal: 'SIGTERM', timeout: 10000 },
    reuseExistingServer: false,
    timeout: 60000,
  },
})
