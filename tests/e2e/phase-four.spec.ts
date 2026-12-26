import { test, expect, type Page } from '@playwright/test'

const label = (page: Page, name: string) => page.getByLabel(name, { exact: true })
const click = async (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click()

async function checkWidth(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth), page.url()).toBe(true)
}

test('dashboard cards, distribution, recurrence trends, filters and cache invalidation after write', async ({
  page,
}) => {
  await page.goto('/dashboard')
  await expect(page.getByRole('link', { name: /Total reported defects/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Open complaints/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Repairs awaiting verification/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Verified repairs/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Confirmed recurring defects/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Median observed durability/ })).toBeVisible()
  const pendingInspections = page.getByRole('link', { name: /Pending inspections/ })
  await expect(pendingInspections).toBeVisible()
  await expect(pendingInspections).toHaveAttribute('href', /live-map.*inspection=PENDING/)
  await expect(page.getByRole('heading', { name: 'Priority inspection queue' })).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Location-wise complaint distribution' }),
  ).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Recurrence trends' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Recent activity' })).toBeVisible()

  // Read baseline total reports count dynamically (shared E2E DB may include earlier specs)
  const totalText = await page.getByText(/^Total reports: /).innerText()
  const initialTotal = Number(totalText.replace(/[^0-9]/g, ''))

  // Filter Dashboard by city -> click Open complaints card -> carries filters to Live Map
  await page.getByLabel('Filter by city').selectOption('Ghaziabad')
  await expect(page.getByText(/^Total reports: /)).not.toHaveText(totalText)
  await page.getByRole('link', { name: /Open complaints/ }).click()
  await expect(page).toHaveURL(/live-map.*city=Ghaziabad.*status=ACTIVE/)
  await expect(page.getByRole('button', { name: /Mohan Nagar Link Road, Ghaziabad/ })).toBeVisible()
  await checkWidth(page)

  // Sign in as citizen, submit a CRITICAL report, verify Dashboard updates after write and reload
  await page.goto('/login')
  await page.getByLabel(/Use a demo email/).selectOption('citizen@roadwatch.test')
  await label(page, 'Password').fill(process.env.ROADWATCH_TEST_PASSWORD!)
  await click(page, 'Log in')
  await expect(page).toHaveURL(/dashboard$/)

  await page.goto('/report-damage')
  await label(page, 'City').fill('Noida')
  await label(page, 'Road name').fill('Sector 18 Market Road')
  await label(page, 'Latitude').fill('28.5715')
  await label(page, 'Longitude').fill('77.3215')
  await page.getByLabel('Estimated severity').selectOption('CRITICAL')
  await label(page, 'Description').fill('Deep collapse next to market parking.')
  await page.getByLabel(/Photo of the damage/).setInputFiles('apps/web/public/lifecycle.webp')
  await click(page, 'Submit report')
  await expect(page.getByText('Report submitted')).toBeVisible()

  await page.goto('/dashboard')
  const expectedTotal = `Total reports: ${(initialTotal + 1).toLocaleString('en-IN')}`
  await expect(page.getByText(expectedTotal)).toBeVisible()
  await page.reload()
  await expect(page.getByText(expectedTotal)).toBeVisible()
  await page.getByLabel('Filter by severity').selectOption('CRITICAL')
  await expect(page.getByRole('link', { name: /Sector 18 Market Road/ }).first()).toBeVisible()
})

test('live map visualization modes, clustering, draggable pin, denied GPS, tile failure and mobile layout', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (_ok: PositionCallback, err?: PositionErrorCallback) => {
          err?.({
            code: 1,
            message: 'User denied Geolocation',
            PERMISSION_DENIED: 1,
            POSITION_UNAVAILABLE: 2,
            TIMEOUT: 3,
          } as GeolocationPositionError)
        },
      },
    })
  })
  await page.route('https://tile.openstreetmap.org/**', (route) => route.abort())
  await page.goto('/live-map')

  // Tile fallback + accessible list + denied GPS handled gracefully
  await expect(page.getByText('Map tiles unavailable')).toBeVisible()
  await click(page, 'Use GPS location')
  await expect(page.getByText(/Location permission denied or unavailable/)).toBeVisible()
  await checkWidth(page)

  // All 5 visualization modes + legend updates
  for (const mode of [
    'Damage severity',
    'Recurrence hotspots',
    'Inspection priority',
    'Road health',
    'Standard road map',
  ]) {
    await click(page, mode)
    await expect(page.getByText(new RegExp(`Legend \\(${mode}\\)`))).toBeVisible()
  }

  // Clustering toggle & draggable pin selection -> report coordination
  await click(page, 'Clustering: On')
  await expect(page.getByRole('button', { name: 'Clustering: Off' })).toBeVisible()
  await click(page, 'Pick location on map')
  await expect(page.getByText(/Selected coordinates:/)).toBeVisible()
  await click(page, 'Clear pin')

  // Full screen toggle & empty filter reset
  await page.getByRole('button', { name: 'Full screen map' }).click()
  await expect(page.getByRole('button', { name: 'Exit full screen' })).toBeVisible()
  await page.getByRole('button', { name: 'Exit full screen' }).click()

  await page.getByLabel('Search by road, landmark or city').fill('NoMatchingRoadXYZ')
  await expect(page.getByText('No matching road sites')).toBeVisible()
  await page
    .getByRole('region', { name: 'Filters' })
    .getByRole('button', { name: 'Reset filters' })
    .click()
  await expect(page.getByText('Mohan Nagar Link Road, Ghaziabad')).toBeVisible()
  await checkWidth(page)

  // Non-staff does not see contractor filter; staff officer sees contractor filter after opening mobile filters
  await expect(page.getByLabel('Filter by contractor')).toHaveCount(0)
  await page.goto('/login')
  await page.getByLabel(/Use a demo email/).selectOption('officer@roadwatch.test')
  await label(page, 'Password').fill(process.env.ROADWATCH_TEST_PASSWORD!)
  await click(page, 'Log in')
  await expect(page).toHaveURL(/dashboard$/)
  await page.goto('/live-map')
  await click(page, 'Filters')
  await expect(page.getByLabel('Filter by contractor')).toBeVisible()
  await checkWidth(page)
})

test('guest pin survives login and failed dashboard analytics can be retried', async ({ page }) => {
  await page.route('**/*tile.openstreetmap.org/**', (route) => route.abort())
  await page.goto('/report-damage?lat=28.61000&lon=77.30500')
  await page.getByLabel(/Use a demo email/).selectOption('citizen@roadwatch.test')
  await label(page, 'Password').fill(process.env.ROADWATCH_TEST_PASSWORD!)
  await click(page, 'Log in')
  await expect(label(page, 'Latitude')).toHaveValue('28.61000')
  await expect(label(page, 'Longitude')).toHaveValue('77.30500')
  await page.getByTestId('language-switcher').click()
  await expect(page.getByRole('combobox', { name: 'सड़क खंड', exact: true })).toBeVisible()
  await expect(page.getByRole('option', { name: 'नया स्थान दर्ज करें' })).toHaveCount(1)
  await page.getByTestId('language-switcher').click()

  const pattern = '**/api/analytics/overview*'
  await page.route(pattern, (route) =>
    route.fulfill({ status: 503, json: { error: 'unavailable' } }),
  )
  await page.goto('/dashboard')
  const alert = page.getByRole('alert').filter({ hasText: 'load road records' })
  await expect(alert).toBeVisible({ timeout: 10000 })
  await expect(page.getByRole('link', { name: /Open complaints/ })).toBeVisible()
  await page.unroute(pattern)
  await alert.getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByRole('heading', { name: 'Road health distribution' })).toBeVisible()
  await expect(alert).toHaveCount(0)
})
