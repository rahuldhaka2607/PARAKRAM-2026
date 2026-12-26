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
      const v = (x * 5 + y * 11) % 255
      raw[p] = v
      raw[p + 1] = 100
      raw[p + 2] = 130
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

async function signIn(page: Page, alias: string, nextPath: string) {
  await page.goto(nextPath)
  await page.getByLabel(/Use a demo email/).selectOption(alias + '@roadwatch.test')
  await label(page, 'Password').fill(process.env.ROADWATCH_TEST_PASSWORD!)
  await click(page, 'Log in')
  await expect(page).toHaveURL(new RegExp(nextPath + '$'))
}

async function logout(page: Page) {
  await click(page, 'Profile menu')
  await page.getByRole('menuitem', { name: 'Log out' }).click()
  await expect(page).toHaveURL(/login$/)
}

test('Phase 7: Digital Road Passport & QR, Warranty & Docs, 7/30/90 Follow-ups, Extended Citizen Feedback, and Accountability Dashboard', async ({
  page,
}) => {
  // 1. Road History -> Public Digital Road Passport (/roads/:id) with QR code and redacted PII
  await page.goto('/road-history')
  await expect(page.getByRole('img', { name: /QR code/ })).toBeVisible()
  await page.getByRole('link', { name: 'Open public road passport' }).click()
  await page.waitForURL(/\/roads\//)
  await expect(page).toHaveTitle('Digital Road Passport · RoadWatch AI')
  await expect(page.getByRole('heading', { name: /Digital Road Passport/ })).toBeVisible()
  await expect(page.getByText(/protecting citizen PII and private inspection files/i)).toBeVisible()
  await checkWidth(page)

  // 2. Citizen files complaint on unique road
  const roadName = `Phase7 Corridor ${Date.now()}`
  const photo = { name: 'p7-damage.png', mimeType: 'image/png', buffer: makeTestPng() }
  const pdfDoc = {
    name: 'p7-warranty.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n', 'ascii'),
  }

  await signIn(page, 'citizen', '/report-damage')
  await label(page, 'City').fill('Noida')
  await label(page, 'Road name').fill(roadName)
  await label(page, 'Latitude').fill('28.6105')
  await label(page, 'Longitude').fill('77.3612')
  await label(page, 'Description').fill('Edge breakdown near storm water drain cover.')
  await page.getByLabel(/Photo of the damage/).setInputFiles(photo)
  await click(page, 'Submit report')
  await page.getByRole('link', { name: 'Track complaint' }).click()
  await logout(page)

  // 3. Officer assigns contractor, schedules a 30-day follow-up, submits repair with contract/warranty, updates warranty & uploads PDF
  await signIn(page, 'officer', '/my-reports')
  await page.getByRole('button', { name: new RegExp(roadName) }).click()
  await page
    .getByRole('combobox', { name: 'Contractor', exact: true })
    .selectOption({ index: 1 })
  await click(page, 'Assign contractor')

  await page.getByRole('combobox', { name: 'Inspector', exact: true }).selectOption({ index: 1 })
  await page.getByRole('combobox', { name: 'Follow-up window', exact: true }).selectOption('30')
  await label(page, 'Follow-up note (optional)').fill('30-day post-patch durability check')
  await click(page, 'Schedule inspection')
  await expect(page.getByText('30-day follow-up')).toBeVisible()

  await page.getByLabel(/Repair completion photo/i).setInputFiles(photo)
  await label(page, 'Completion notes').fill('Aggregate compacted and sealed.')
  await page.getByLabel(/Recorded expenditure/i).fill('115000')
  await page.getByLabel(/Contract reference \(optional\)/i).fill('NOD-P7-2026-01')
  await page.getByLabel(/Warranty duration/i).fill('12')
  await click(page, 'Submit repair evidence')
  await expect(page.getByText(/Contract ref: NOD-P7-2026-01/)).toBeVisible()

  await click(page, 'Edit warranty, expenditure & documents')
  await label(page, 'Contract reference').fill('NOD-P7-2026-01-V2')
  await click(page, 'Save warranty details')
  await expect(page.getByText(/NOD-P7-2026-01-V2/)).toBeVisible()

  await page.getByLabel(/Document file/i).setInputFiles(pdfDoc)
  await click(page, 'Upload document')
  await expect(page.getByRole('link', { name: /p7-warranty\.pdf/ })).toBeVisible()

  // Visit Follow-up Inspections page & check Upcoming / Overdue / Completed tabs
  await page.goto('/inspections')
  await expect(page.getByRole('heading', { name: 'Follow-up Inspections', level: 2 })).toBeVisible()
  await page.getByRole('tab', { name: /^Overdue/ }).click()
  await page.getByRole('tab', { name: /^Completed/ }).click()
  await page.getByRole('tab', { name: /^Upcoming/ }).click()
  await expect(page.getByText(roadName)).toBeVisible()
  await checkWidth(page)

  // Visit Accountability Dashboard & verify desktop + 390px mobile widths
  await page.goto('/accountability')
  await expect(page.getByRole('heading', { name: 'Accountability Dashboard', level: 2 })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Early recurrence alerts/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Warranty review cases/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Overdue inspections/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Repeatedly repaired/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Unverified repair claims/ })).toBeVisible()
  await checkWidth(page)

  await page.setViewportSize({ width: 390, height: 844 })
  await checkWidth(page)
  await page.goto('/inspections')
  await checkWidth(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await logout(page)

  // 4. Inspector approves repair so Citizen can verify & submit extended reinspection request
  await signIn(page, 'inspector', '/repair-verification')
  await page.getByRole('button', { name: new RegExp(roadName) }).click()
  await page
    .getByRole('combobox', { name: 'Review repair evidence', exact: true })
    .selectOption('APPROVE')
  await label(page, 'Review notes').fill('Repair work matches completion checklist.')
  await click(page, 'Save decision')
  await logout(page)

  // 5. Citizen submits "Damage returned after repair" + follow-up photo + Request reinspection (official repair stays Approved)
  await signIn(page, 'citizen', '/repair-verification')
  await page.getByRole('button', { name: new RegExp(roadName) }).click()
  await page
    .getByRole('combobox', { name: /Does the repair match/ })
    .selectOption('DAMAGE_RETURNED')
  await label(page, 'Review notes').fill('Edge raveling returned after water tanker movement.')
  await page.getByLabel(/Additional evidence photo/i).setInputFiles(photo)
  await page.getByLabel('Request reinspection').check()
  await click(page, 'Send verification')
  await expect(page.getByText('Damage returned', { exact: true })).toBeVisible()
  await expect(page.getByText('Reinspection requested', { exact: true })).toBeVisible()
  await expect(page.getByText('Repair · approved')).toBeVisible()
  await checkWidth(page)

  // 6. Citizen also submits new complaint report at nearby coordinates on same road so Inspector confirms recurrence inside warranty -> Warranty Review notice appears
  await page.goto('/report-damage')
  await label(page, 'City').fill('Noida')
  await label(page, 'Road name').fill(roadName)
  await label(page, 'Latitude').fill('28.6105')
  await label(page, 'Longitude').fill('77.3612')
  await expect(page.getByText(/Previous approved repair on .* IST/)).toBeVisible()
  await click(page, 'Use this road segment')
  await label(page, 'Description').fill('Same edge section reopened after resurfacing.')
  await page.getByLabel(/Photo of the damage/).setInputFiles(photo)
  await click(page, 'Submit report')
  await expect(page.getByText(/Flagged as possible recurrence/)).toBeVisible()
  await logout(page)

  await signIn(page, 'inspector', '/my-reports')
  await page
    .getByRole('button', { name: new RegExp(roadName) })
    .filter({ hasText: 'Open' })
    .first()
    .click()
  await label(page, 'Inspection review notes').fill('Confirmed edge recurrence within 12-month warranty.')
  await click(page, 'Submit inspection decision')
  await expect(page.getByText(/Potential warranty review required\./).first()).toBeVisible()

  await page.goto('/accountability')
  await expect(page.getByRole('heading', { name: /Warranty review cases/ })).toBeVisible()
  await expect(page.getByText(/Potential warranty review required\./).first()).toBeVisible()
  await checkWidth(page)
})
