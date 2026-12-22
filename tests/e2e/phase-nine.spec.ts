import { test, expect } from '@playwright/test'

const viewports: [number, number][] = [
  [1920, 1080],
  [1440, 900],
  [1366, 768],
  [768, 1024],
  [390, 844],
  [360, 800],
]

test('Phase 9: Landing interactive lifecycle, Dashboard map/KPIs/alerts, History 5-stage timeline & evidence comparison, Toast & 6-viewport Light/Dark verification', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('https://tile.openstreetmap.org/**', (route) => route.abort())

  // 1. Landing Page: Headline, CTAs, interactive lifecycle, Road Passport & Recurrence demonstration
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Every Repair Has a History\./i })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Report Road Damage' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Explore Live Map' })).toBeVisible()
  await expect(page.getByText('A permanent public passbook for every road segment')).toBeVisible()

  await page.getByRole('tab', { name: /Durability tracked/i }).click()
  await expect(page.getByRole('tabpanel', { name: 'Durability tracked' })).toBeVisible()

  await page.getByRole('button', { name: 'Clean observation' }).click()
  await expect(page.getByText(/Cycles under clean observation stay out of medians/i)).toBeVisible()
  await page.getByRole('button', { name: '18-day recurrence rule' }).click()
  await expect(page.getByText(/Worked example: 18-day repeat failure detection/i)).toBeVisible()

  // 2. Dashboard: 4 primary KPIs + 3 secondary metrics + Interactive map + Recurrence alerts + Priority queue
  await page.goto('/dashboard')
  await expect(page.getByRole('heading', { name: /Interactive road network map/i })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Recurrence alerts/i })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Priority inspection queue/i })).toBeVisible()
  await expect(page.getByRole('link', { name: /Total reported defects/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Confirmed recurring defects/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Median observed durability/ })).toBeVisible()

  // 3. Road History: 5-stage visual legend, evidence comparison state & Toast copy notification
  await page.goto('/road-history')
  await expect(page.getByText('Original damage').first()).toBeVisible()
  await expect(page.getByText('Repair completion').first()).toBeVisible()
  await expect(page.getByText('Verification').first()).toBeVisible()
  await expect(page.getByText('New damage').first()).toBeVisible()
  await expect(page.getByText('Confirmed recurrence').first()).toBeVisible()
  await expect(page.getByRole('heading', { name: /Evidence comparison & repair verification state/i })).toBeVisible()

  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async () => undefined },
    })
  })
  await page.getByRole('button', { name: 'Copy shareable link' }).click()
  await expect(page.getByText('Shareable road passport link copied')).toBeVisible()

  // 4. Responsive sweep across all 6 viewports & both Light and Dark themes
  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => {
      localStorage.setItem('rw-theme', t)
      document.documentElement.classList.toggle('dark', t === 'dark')
    }, theme)
    for (const route of ['/', '/dashboard', '/road-history', '/live-map']) {
      await page.goto(route)
      for (const [w, h] of viewports) {
        await page.setViewportSize({ width: w, height: h })
        await page.evaluate(() => document.fonts.ready)
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        )
        expect(overflow, `${theme} ${w}x${h} ${route}`).toBe(false)
      }
    }
  }
  expect(errors).toEqual([])
})
