import { test, expect, type Page } from '@playwright/test'

const label = (page: Page, name: string) => page.getByLabel(name, { exact: true })
const click = async (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click()

async function checkWidth(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth), page.url()).toBe(true)
}

async function signIn(page: Page, alias: string, nextPath: string) {
  await page.goto(nextPath)
  await page.getByLabel(/Use a demo email/).selectOption(alias + '@roadwatch.test')
  await label(page, 'Password').fill(process.env.ROADWATCH_TEST_PASSWORD!)
  await click(page, 'Log in')
  await expect(page).toHaveURL(new RegExp(nextPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'))
}

test('Phase 8: PDF Inspection Reports, Hindi/English i18n persistence, Notification Centre, Advanced Search, Public Tracking & Guided Demo', async ({
  page,
}) => {
  // 1. Hindi & English language switcher + persistence across reload + validation/error translation
  await page.goto('/track')
  await expect(page.getByRole('heading', { name: 'Public Report Tracking', level: 2 })).toBeVisible()
  await page.getByTestId('language-switcher').click()
  await expect(page.getByRole('heading', { name: 'सार्वजनिक रिपोर्ट ट्रैकिंग', level: 2 })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'सार्वजनिक रिपोर्ट ट्रैकिंग', level: 2 })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('hi')

  // Check Hindi forms & validation error message on /register
  await page.goto('/register')
  await label(page, 'पूरा नाम').fill('आरव शर्मा')
  await label(page, 'ईमेल पता').fill('aarav.test@example.org')
  await label(page, 'Password').fill('ValidPassword123')
  await label(page, 'पासवर्ड की पुष्टि करें').fill('DifferentPassword123')
  await click(page, 'खाता बनाएं')
  await expect(page.getByRole('alert')).toHaveText('पासवर्ड मेल नहीं खाते।')

  // Switch back to English and verify persistence
  await page.getByTestId('language-switcher').click()
  await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('en')

  // 2. Development-Only Guided 18-Day Recurrence Demo Mode (/demo)
  await page.goto('/demo')
  await expect(page.getByText(/Development-Only Demonstration/i)).toBeVisible()
  await click(page, 'Run full 18-day demo story')
  await expect(page.getByText(/Observed interval: 18 days/)).toBeVisible()
  await expect(page.getByText(/Potential warranty review required\./).first()).toBeVisible()

  // Verify Public PDF link returns valid application/pdf binary
  const publicPdfHref = await page.getByRole('link', { name: /Download Public PDF Report/ }).getAttribute('href')
  expect(publicPdfHref).toMatch(/^\/api\/sites\/.*\/report\.pdf$/)
  const publicPdfRes = await page.request.get(publicPdfHref!)
  expect(publicPdfRes.status()).toBe(200)
  expect(publicPdfRes.headers()['content-type']).toContain('application/pdf')
  const pdfBytes = await publicPdfRes.body()
  expect(pdfBytes.subarray(0, 5).toString('ascii')).toBe('%PDF-')

  // 3. Public Report Tracking (/track) for Guided Demo complaint without PII
  await page.getByRole('link', { name: 'Track publicly' }).click()
  await expect(page.getByText(/Sahibabad Link Corridor/)).toBeVisible()
  await expect(page.getByText(/Potential warranty review required\./).first()).toBeVisible()
  expect(await page.evaluate(() => document.body.innerText.includes('@roadwatch.test'))).toBe(false)
  await checkWidth(page)

  // 4. Sign in as Inspector -> Notification Centre (/notifications) unread badge & mark read
  await signIn(page, 'inspector', '/notifications')
  await expect(page.getByRole('heading', { name: 'Notification Centre', level: 2 })).toBeVisible()
  await expect(page.getByRole('tab', { name: /Recurrence alert/ })).toBeVisible()
  await expect(page.getByRole('tab', { name: /Warranty review/ })).toBeVisible()
  await expect(page.getByText(/Unread:/i)).toBeVisible()

  const unreadTabText = await page.getByRole('tab', { name: /^Unread/ }).innerText()
  expect(unreadTabText).not.toContain('(0)')
  const markOneBtn = page.getByRole('button', { name: 'Mark as read' }).first()
  if (await markOneBtn.isVisible()) {
    await markOneBtn.click()
  }
  await checkWidth(page)

  // 5. Authorized Advanced Search (/my-reports) + Authorized Case Inspection PDF
  await page.goto('/my-reports')
  await click(page, 'Advanced search')
  await label(page, 'Landmark').fill('Site IV')
  await page.getByRole('combobox', { name: 'Repair claim status' }).selectOption('APPROVED')
  await page.getByRole('button', { name: /Sahibabad Link Corridor/ }).first().click()
  const casePdfHref = await page
    .getByRole('link', { name: /Download Inspection PDF/ })
    .first()
    .getAttribute('href')
  expect(casePdfHref).toMatch(/^\/api\/cases\/.*\/report\.pdf$/)
  const casePdfRes = await page.request.get(casePdfHref!)
  expect(casePdfRes.status()).toBe(200)
  expect(casePdfRes.headers()['content-type']).toContain('application/pdf')

  // 6. Mobile 360px overflow verification on new Phase 8 routes
  await page.setViewportSize({ width: 360, height: 844 })
  for (const route of ['/track', '/notifications', '/demo', '/my-reports']) {
    await page.goto(route)
    await expect(page.locator('main .panel').first()).toBeVisible()
    await checkWidth(page)
  }
})
