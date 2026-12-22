import { test, expect, type Page } from '@playwright/test'
import { randomBytes } from 'node:crypto'

const label = (page: Page, name: string) => page.getByLabel(name, { exact: true })
const click = async (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click()
async function signIn(page: Page, alias: string, route: string) {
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

test('citizen registration, session, profile, access controls and logout', async ({ page }) => {
  const password = randomBytes(20).toString('hex')
  await page.goto('/my-reports')
  await page.getByRole('link', { name: 'Create account' }).click()
  await label(page, 'Full name').fill('Kavya Anand')
  await label(page, 'Email address').fill('Kavya@example.org')
  await label(page, 'Password').fill(password)
  await label(page, 'Confirm password').fill(password + 'x')
  await click(page, 'Create account')
  await expect(page.getByRole('alert')).toHaveText('Passwords do not match.')
  await label(page, 'Confirm password').fill(password)
  await click(page, 'Create account')
  await expect(page).toHaveURL(/my-reports$/)
  await expect(page.getByText('No matching complaints')).toBeVisible()
  await page.goto('/settings')
  await label(page, 'Full name').fill('Kavya R Anand')
  await label(page, 'City').fill('Ghaziabad')
  await click(page, 'Save changes')
  await expect(page.getByText('Profile saved.')).toBeVisible()
  await page.reload()
  await expect(label(page, 'Full name')).toHaveValue('Kavya R Anand')
  await expect(label(page, 'City')).toHaveValue('Ghaziabad')
  await page.goto('/admin')
  await expect(page.getByText('Access restricted')).toBeVisible()
  await click(page, 'Profile menu')
  await page.getByRole('menuitem', { name: 'Log out' }).click()
  await expect(page).toHaveURL(/login$/)
  await page.goto('/my-reports')
  await expect(page).toHaveURL(/login$/)
  await label(page, 'Email address').fill('kavya@example.org')
  await label(page, 'Password').fill(password)
  await click(page, 'Log in')
  await expect(page).toHaveURL(/my-reports$/)
})

test('citizen photo report through officer, inspector and citizen verification on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 880 })
  const photo = 'apps/web/public/lifecycle.webp'
  const name = 'Sector 62 Service Road'
  const expand = async () => {
    await page.getByRole('button', { name: new RegExp(name) }).click()
    await expect(page.getByAltText('Reported road condition')).toBeVisible()
    await checkWidth(page)
  }
  const logout = async () => {
    await page.goto('/settings')
    await click(page, 'Log out')
    await expect(page).toHaveURL(/login$/)
  }
  await signIn(page, 'citizen', '/report-damage')
  await label(page, 'City').fill('Noida')
  await label(page, 'Road name').fill(name)
  await label(page, 'Latitude').fill('28.6792')
  await label(page, 'Longitude').fill('77.3843')
  await expect(page.getByText(/Nearby roads/)).toBeVisible()
  await label(page, 'Latitude').fill('28.6269')
  await label(page, 'Longitude').fill('77.3678')
  await label(page, 'Description').fill('Cracked surface outside the bus stop.')
  await page.getByLabel(/Photo of the damage/).setInputFiles(photo)
  await checkWidth(page)
  await click(page, 'Submit report')
  await page.getByRole('link', { name: 'Track complaint' }).click()
  await expand()
  await logout()
  await signIn(page, 'officer', '/my-reports')
  await expand()
  await page
    .getByRole('combobox', { name: 'Contractor', exact: true })
    .selectOption({ label: 'Yamuna Roadworks (Demo) · Noida' })
  await click(page, 'Assign contractor')
  await page.getByRole('combobox', { name: 'Inspector', exact: true }).selectOption({ index: 1 })
  await label(page, 'Inspection time (IST)').fill(
    new Date(Date.now() + 86400000).toISOString().slice(0, 16),
  )
  await click(page, 'Schedule inspection')
  await expect(page.getByText(/Scheduled for/)).toBeVisible()
  await page.getByLabel(/Repair completion photo/).setInputFiles(photo)
  await label(page, 'Completion notes').fill('Resurfaced and compacted.')
  await click(page, 'Submit repair evidence')
  await expect(page.getByAltText('Repair completion evidence')).toBeVisible()
  await checkWidth(page)
  await logout()
  await signIn(page, 'inspector', '/repair-verification')
  await expand()
  await label(page, 'Follow-up findings').fill('Surface inspected on site.')
  await click(page, 'Record inspection')
  await expect(page.getByText(/Surface inspected on site/)).toBeVisible()
  await page
    .getByRole('combobox', { name: 'Review repair evidence', exact: true })
    .selectOption('APPROVE')
  await label(page, 'Review notes').fill('Surface level looks correct.')
  await click(page, 'Save decision')
  await expect(page.getByRole('button', { name: new RegExp(name) })).toHaveCount(0)
  await logout()
  await signIn(page, 'citizen', '/repair-verification')
  await expand()
  await page.getByRole('combobox', { name: /Does the repair match/ }).selectOption('APPROVE')
  await label(page, 'Review notes').fill('No cracks visible now.')
  await click(page, 'Send verification')
  await expect(page.getByText(/Citizen · Approved/)).toBeVisible()
  await click(page, 'Notifications')
  await page.getByRole('menuitem', { name: 'Mark all as read' }).click()
  await expect(page.getByRole('menuitem', { name: 'Mark all as read' })).toHaveCount(0)
})

test('admin access, contractor creation, complaint monitoring and analytics', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page, 'admin', '/admin')
  await expect(page.getByText(/citizen@roadwatch.test/)).toBeVisible()
  await checkWidth(page)
  await click(page, 'Contractors')
  await label(page, 'Contractor name').fill('Demo Street Works')
  await label(page, 'City').fill('Delhi')
  await click(page, 'Add contractor')
  await expect(page.getByText('Demo Street Works')).toBeVisible()
  await checkWidth(page)
  for (const path of ['/my-reports', '/contractor-analytics', '/recurrence-analytics']) {
    await page.goto(path)
    await expect(page.locator('main .panel').first()).toBeVisible()
    await checkWidth(page)
  }
})
