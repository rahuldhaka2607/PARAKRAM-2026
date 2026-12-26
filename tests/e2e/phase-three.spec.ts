import { test, expect, type Page } from '@playwright/test'
import { randomBytes } from 'node:crypto'

const label = (page: Page, name: string) => page.getByLabel(name, { exact: true })
const click = async (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click()

async function signInDemo(page: Page, alias: string, route: string) {
  await page.goto(route)
  await page.getByLabel(/Use a demo email/).selectOption(alias + '@roadwatch.test')
  await label(page, 'Password').fill(process.env.ROADWATCH_TEST_PASSWORD!)
  await click(page, 'Log in')
  await expect(page).toHaveURL(new RegExp(route + '$'))
}

async function checkWidth(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth), page.url()).toBe(true)
}

test('duplicate detection actions, recurrence alert confirmation and permanent road timeline', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const photo = 'apps/web/public/lifecycle.webp'
  const secondCitizenEmail = 'phase3-' + randomBytes(4).toString('hex') + '@example.org'
  const secondCitizenPassword = randomBytes(16).toString('hex')

  // 1. Register a second citizen and test duplicate detection near Mohan Nagar Link Road (OPEN)
  await page.goto('/register')
  await label(page, 'Full name').fill('Neha Kulkarni')
  await label(page, 'Email address').fill(secondCitizenEmail)
  await label(page, 'Password').fill(secondCitizenPassword)
  await label(page, 'Confirm password').fill(secondCitizenPassword)
  await click(page, 'Create account')
  await expect(page).toHaveURL(/dashboard$/)

  await page.goto('/report-damage')
  await label(page, 'City').fill('Ghaziabad')
  await label(page, 'Road name').fill('Mohan Nagar Link Road')
  await label(page, 'Latitude').fill('28.6792')
  await label(page, 'Longitude').fill('77.3843')
  await expect(
    page.getByText('Similar road damage has already been reported nearby.'),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Support Existing Report' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add Additional Evidence' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Report Different Damage' })).toBeVisible()
  await click(page, 'Add Additional Evidence')
  await expect(page.getByText(/Adding additional evidence to the existing complaint/)).toBeVisible()
  await click(page, 'Switch to new damage')
  await expect(page.getByText(/Reporting separate distinct damage/)).toBeVisible()
  await page.getByLabel('Road segment').selectOption('')
  await label(page, 'Latitude').fill('28.6792')
  await label(page, 'Longitude').fill('77.3843')
  await checkWidth(page)

  // Support existing report and confirm repeated support is disabled on reload
  await click(page, 'Support Existing Report')
  await expect(page.getByText('Support recorded')).toBeVisible()
  await page.getByRole('link', { name: 'Track publicly' }).click()
  await expect(page.getByRole('article').getByRole('heading', { name: /Mohan Nagar Link Road/ })).toBeVisible()

  await page.goto('/report-damage')
  await label(page, 'Latitude').fill('28.6792')
  await label(page, 'Longitude').fill('77.3843')
  await expect(page.getByRole('button', { name: 'Already supported' })).toBeDisabled()

  // 2. Report possible recurrence against previously repaired Indirapuram Main Road (28.6389, 77.3697)
  await label(page, 'City').fill('Ghaziabad')
  await label(page, 'Road name').fill('Indirapuram Main Road')
  await label(page, 'Latitude').fill('28.6389')
  await label(page, 'Longitude').fill('77.3697')
  await expect(page.getByText(/Previous approved repair on .* IST/)).toBeVisible()
  await click(page, 'Use this road segment')
  await label(page, 'Description').fill('Asphalt broke open again on the repaired Indirapuram patch.')
  await page.getByLabel(/Photo of the damage/).setInputFiles(photo)
  await click(page, 'Submit report')
  await expect(page.getByText(/Flagged as possible recurrence/)).toBeVisible()
  await checkWidth(page)

  // Logout and sign in as Inspector to review the Recurrence Alert
  await page.goto('/settings')
  await click(page, 'Log out')
  await signInDemo(page, 'inspector', '/my-reports')

  await page.getByRole('button', { name: /Indirapuram Main Road.*Possible recurrence/ }).click()
  await expect(page.getByText('Possible recurrence detected · Cycle #1')).toBeVisible()
  await expect(page.getByText(/Previous contractor/)).toBeVisible()
  await expect(page.getByText(/Observed duration/)).toBeVisible()
  await label(page, 'Inspection review notes').fill('Verified damage reopened over the Cycle #1 patch.')
  await click(page, 'Submit inspection decision')
  await expect(page.getByText('Confirmed recurring road damage · Cycle #1')).toBeVisible()
  await checkWidth(page)

  // 3. Open Road History for Indirapuram Main Road and inspect identity, cycles, alerts & timeline
  await page.getByRole('link', { name: 'Road history' }).click()
  await expect(page.getByText(/Segment ID:/)).toBeVisible()
  await expect(page.getByText('Confirmed recurring damage', { exact: true })).toBeVisible()
  await expect(page.getByText('Repair history & durability cycles')).toBeVisible()
  await expect(page.getByText('Confirmed recurring road damage · Cycle #1')).toBeVisible()
  await click(page, 'Inspections & Recurrence')
  await expect(page.getByText(/Inspector confirmed recurring damage/)).toBeVisible()
  await checkWidth(page)
})
