import { test, expect } from '@playwright/test'

const routes = [
  '/',
  '/login',
  '/register',
  '/dashboard',
  '/live-map',
  '/report-damage',
  '/my-reports',
  '/road-history',
  '/repair-verification',
  '/recurrence-analytics',
  '/contractor-analytics',
  '/admin',
  '/settings',
]
for (const width of [360, 1440]) {
  test('direct routing and layout at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 880 })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('https://tile.openstreetmap.org/**', (route) => route.abort())
    for (const path of routes) {
      await page.goto(path)
      await expect(page.locator('main h1').first()).toBeAttached()
      await expect(page).not.toHaveTitle(/Page not found/)
      await page.evaluate(() => document.fonts.ready)
      if (path === '/dashboard') await expect(page.getByText('Total reports')).toBeVisible()
      if (path === '/live-map') await expect(page.getByText('Map tiles unavailable')).toBeVisible()
      expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth), path).toBe(true)
    }
    expect(errors).toEqual([])
  })
}
test('navigation, search, menus and persisted appearance', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Features', exact: true }).click()
  await expect(page).toHaveURL(/#features$/)
  await page.getByRole('link', { name: 'How it works' }).click()
  await page.getByText('How is repair durability measured?').click()
  await expect(page.getByText(/For a repair with confirmed/)).toBeVisible()
  await page.getByRole('link', { name: 'Report Road Damage' }).click()
  await expect(page).toHaveURL(/login$/)
  await page.getByRole('link', { name: 'Continue as guest' }).click()
  await page.getByRole('button', { name: 'Collapse sidebar' }).click()
  await page.getByRole('button', { name: 'Expand sidebar' }).click()
  await page.getByRole('button', { name: 'Notifications' }).click()
  await expect(page.getByText(/No notifications/)).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+k')
  await page.getByRole('textbox', { name: 'Search pages' }).fill('history')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/road-history$/)
  await page.getByRole('button', { name: 'Profile menu' }).click()
  await page.getByRole('menuitem', { name: /Settings/ }).click()
  await page.getByRole('button', { name: 'Dark', exact: true }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveClass('dark')
  await page.getByRole('button', { name: 'Use light mode' }).click()
  await expect(page.locator('html')).not.toHaveClass('dark')
  await page.getByRole('link', { name: 'View sign-in options' }).click()
  await expect(page.getByRole('button', { name: 'Log in' })).toBeEnabled()
  await page.getByRole('link', { name: 'Create account' }).click()
  await expect(page.getByRole('button', { name: 'Create account' })).toBeEnabled()
  await page.getByRole('link', { name: 'Continue as guest' }).click()
  await expect(page).toHaveURL(/dashboard$/)
})
test('mobile menu and map retry after tile failure', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('https://tile.openstreetmap.org/**', (route) => route.abort())
  await page.goto('/')
  await page.getByRole('button', { name: 'Navigation menu' }).click()
  await page.getByRole('navigation', { name: 'Main' }).getByText('Live Map').click()
  await page.getByRole('button', { name: 'Retry map' }).click()
  await expect(page.getByText('Map tiles unavailable')).toBeVisible()
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await page.getByRole('dialog').getByRole('link', { name: 'My Reports' }).click()
  await expect(page).toHaveURL(/login$/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
test('dashboard failure and retry', async ({ page }) => {
  await page.route('**/api/dashboard', (route) =>
    route.fulfill({ status: 503, json: { error: 'unavailable' } }),
  )
  await page.goto('/dashboard')
  await expect(page.getByText('Couldn’t load road records')).toBeVisible()
  await page.unroute('**/api/dashboard')
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByText('Total reports')).toBeVisible()
})

// This UI fixture never writes to a RoadWatch dataset. The API's demo/live
// separation is exercised against real PostgreSQL in foundation.test.ts.
test('labelled demo reports render the database-driven chart', async ({ page }) => {
  await page.route('**/api/health', (route) =>
    route.fulfill({ json: { database: true, storage: true, vision: false, dataset: 'demo' } }),
  )
  await page.route('**/api/dashboard', (route) =>
    route.fulfill({
      json: {
        dataset: 'demo',
        reports: 1,
        roads: 1,
        repairs: 0,
        pending: 1,
        recent: [
          {
            id: 'fa482aaa-5c9c-4225-80f1-749b538041b1',
            origin: 'seeded',
            observedAt: '2025-06-22T04:30:00.000Z',
            status: 'PENDING',
            site: { road: '100 Feet Road', city: 'Bengaluru' },
          },
        ],
      },
    }),
  )
  await page.goto('/dashboard')
  await expect(page.getByText(/Demonstration dataset/)).toBeVisible()
  await expect(page.getByText(/Demo seed/).first()).toBeVisible()
  await expect(page.getByText('100 Feet Road')).toBeVisible()
  await expect(page.getByText('Reviewed', { exact: true })).toBeVisible({ timeout: 15000 })
})
