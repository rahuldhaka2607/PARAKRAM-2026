import { test, expect, type Page } from '@playwright/test'
import { deflateSync } from 'node:zlib'

const label = (page: Page, name: string) => page.getByLabel(name, { exact: true })
const click = async (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click()

async function checkWidth(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth), page.url()).toBe(true)
}

function makeTestPng(): Buffer {
  const w = 160,
    h = 120
  const raw = Buffer.alloc(h * (1 + w * 3))
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0
    for (let x = 0; x < w; x++) {
      const p = y * (1 + w * 3) + 1 + x * 3
      const v = (x * 7 + y * 13) % 255
      raw[p] = v
      raw[p + 1] = 110
      raw[p + 2] = 140
    }
  }
  const crc32 = (buf: Buffer) => {
    let c = 0xffffffff
    for (let i = 0; i < buf.length; i++) {
      c ^= buf[i]
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
    }
    return (c ^ 0xffffffff) >>> 0
  }
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length, 0)
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(body), 0)
    return Buffer.concat([len, body, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

test('Phase 6 road health explainability, inspection risk, expenditure recording, Recharts analytics and CSV export', async ({
  page,
}) => {
  // 1. Public Dashboard shows Phase 6 charts, Road filter, Risk score badges and Export CSV
  await page.goto('/dashboard')
  await expect(page.getByRole('heading', { name: 'Road health distribution' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Damage category distribution' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Location-wise recorded expenditure' })).toBeVisible()
  await expect(page.getByLabel('Filter by road')).toBeVisible()
  await expect(page.getByRole('link', { name: /Export CSV/i })).toBeVisible()

  // Filter Dashboard by road and confirm CSV href tracks query parameters
  await page.getByLabel('Filter by road').selectOption({ index: 1 })
  await expect(page.getByRole('link', { name: /Export CSV/i })).toHaveAttribute('href', /siteId=/)

  // 2. Road History displays transparent Road Health Score & Inspection Risk explanation
  await page.goto('/road-history')
  await expect(page.getByText(/Report-based road health score:/i)).toBeVisible()
  await expect(page.getByText(/not a certified engineering assessment/i)).toBeVisible()
  await expect(page.getByText(/Inspection risk score:/i)).toBeVisible()
  await expect(page.getByText(/does not use machine learning/i)).toBeVisible()
  await checkWidth(page)

  // 3. Live Map Road health mode displays all 5 Phase 6 condition bands + Insufficient data
  await page.route('https://tile.openstreetmap.org/**', (route) => route.abort())
  await page.goto('/live-map')
  await click(page, 'Road health')
  await expect(page.getByText('Good (85–100)')).toBeVisible()
  await expect(page.getByText('Satisfactory (70–84)')).toBeVisible()
  await expect(page.getByText('Needs Attention (50–69)')).toBeVisible()
  await expect(page.getByText('Poor (30–49)')).toBeVisible()
  await expect(page.getByText('Critical (0–29)')).toBeVisible()
  await expect(page.getByText('Insufficient data')).toBeVisible()

  // 4. Officer records repair completion with expenditure INR
  const logout = async () => {
    await page.goto('/settings')
    await click(page, 'Log out')
    await expect(page).toHaveURL(/login$/)
  }

  await page.goto('/login')
  await page.getByLabel(/Use a demo email/).selectOption('officer@roadwatch.test')
  await label(page, 'Password').fill(process.env.ROADWATCH_TEST_PASSWORD!)
  await click(page, 'Log in')
  await expect(page).toHaveURL(/dashboard$/)

  await page.goto('/my-reports')
  await page.getByRole('button', { name: /Captain Shashi Kant Marg/i }).first().click()
  await page.getByLabel(/Repair completion photo/i).setInputFiles({
    name: 'repair-bill.png',
    mimeType: 'image/png',
    buffer: makeTestPng(),
  })
  await label(page, 'Completion notes').fill('Completed resurfacing with verified work bill.')
  await page.getByLabel(/Recorded expenditure/i).fill('77500')
  await click(page, 'Submit repair evidence')
  await expect(page.getByText(/₹77,500/)).toBeVisible()

  // 5. Admin views Contractor Scorecard + Recurrence & Road Health Analytics + CSV download + mobile layout
  await logout()
  await page.getByLabel(/Use a demo email/).selectOption('admin@roadwatch.test')
  await label(page, 'Password').fill(process.env.ROADWATCH_TEST_PASSWORD!)
  await click(page, 'Log in')
  await expect(page).toHaveURL(/dashboard$/)

  await page.goto('/contractor-analytics')
  await expect(page.getByRole('heading', { name: 'Contractor Analytics', level: 2 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Contractor accountability scorecard' })).toBeVisible()
  await expect(page.getByText(/Insufficient evidence for ranking/i).first()).toBeVisible()
  await expect(page.getByText(/Excludes .* cycle\(s\) under observation/i)).toBeVisible()
  await checkWidth(page)

  await page.goto('/recurrence-analytics')
  await expect(page.getByRole('heading', { name: 'Recurrence & Road Health Analytics' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Most frequently repaired roads' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Most overdue inspections' })).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Road health & inspection risk explainability explorer' }),
  ).toBeVisible()

  // Expand a road inside explainability explorer
  await page.getByRole('button', { name: /Indirapuram Main Road/i }).first().click()
  await expect(page.getByText(/Unresolved defect severity/i).first()).toBeVisible()

  // Verify CSV export endpoint works cleanly with active session
  const csvResp = await page.request.get('/api/analytics/export.csv?scope=roads')
  expect(csvResp.status()).toBe(200)
  expect(await csvResp.text()).toContain('Road Health Score (0-100)')

  // Check mobile responsive width at 390px
  await page.setViewportSize({ width: 390, height: 844 })
  await checkWidth(page)
})
