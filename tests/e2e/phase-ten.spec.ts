import { test, expect, type Page } from '@playwright/test'
import { deflateSync } from 'node:zlib'

const label = (page: Page, name: string) => page.getByLabel(name, { exact: true })
const click = async (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click()

function makePng(): Buffer {
  const w = 160,
    h = 120
  const raw = Buffer.alloc(h * (1 + w * 3))
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0
    for (let x = 0; x < w; x++) {
      const p = y * (1 + w * 3) + 1 + x * 3
      raw[p] = (x * 7 + y * 5) % 255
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

async function signIn(page: Page, alias: string, nextPath: string) {
  await page.goto(nextPath)
  await page.getByLabel(/Use a demo email/).selectOption(alias + '@roadwatch.test')
  await label(page, 'Password').fill(process.env.ROADWATCH_TEST_PASSWORD!)
  await click(page, 'Log in')
  await expect(page).toHaveURL(new RegExp(nextPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'))
}

async function logout(page: Page) {
  await click(page, 'Profile menu')
  await page.getByRole('menuitem', { name: 'Log out' }).click()
  await expect(page).toHaveURL(/login$/)
}

test('Phase 10 QA regression: Granted GPS, invalid/missing photo validation, Repair Rejection -> Rework -> Re-submission, Officer reassignment & Hindi+Dark persistence', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  const roadName = `Phase10 Inner Circle ${Date.now()}`
  const photo = { name: 'p10-road.png', mimeType: 'image/png', buffer: makePng() }

  // 1. Mock granted browser GPS coordinates & test invalid / missing photo guard
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (ok: PositionCallback) => {
          ok({
            coords: {
              latitude: 28.6328,
              longitude: 77.2197,
              accuracy: 12,
              altitude: null,
              altitudeAccuracy: null,
              heading: null,
              speed: null,
              toJSON: () => ({}),
            },
            timestamp: Date.now(),
          } as GeolocationPosition)
        },
      },
    })
  })

  await signIn(page, 'citizen', '/report-damage')
  await click(page, 'Use current location')
  await expect(label(page, 'Latitude')).toHaveValue('28.632800')
  await expect(label(page, 'Longitude')).toHaveValue('77.219700')
  await expect(label(page, 'GPS accuracy (m)')).toHaveValue('12')

  // Missing photo and invalid latitude should block form submission cleanly
  await label(page, 'City').fill('Delhi')
  await label(page, 'Road name').fill(roadName)
  await label(page, 'Latitude').fill('999')
  await label(page, 'Description').fill('Edge raveling along inner rotary kerb.')
  await click(page, 'Submit report')
  await expect(page).toHaveURL(/report-damage$/)

  // Valid submission succeeds and persists across reload
  await label(page, 'Latitude').fill('28.6328')
  await page.getByLabel(/Photo of the damage/).setInputFiles(photo)
  await click(page, 'Submit report')
  await expect(page.getByText('Report submitted')).toBeVisible()
  await page.getByRole('link', { name: 'Track complaint' }).click()
  await page.reload()
  await expect(page.getByRole('button', { name: new RegExp(roadName) })).toBeVisible()
  await logout(page)

  // 2. Officer assigns contractor & submits first repair completion -> Inspector rejects (REJECT) -> Officer sees rejected record and submits corrected claim
  await signIn(page, 'officer', '/my-reports')
  await page.getByRole('button', { name: new RegExp(roadName) }).click()
  await page.getByRole('combobox', { name: 'Contractor', exact: true }).selectOption({ index: 1 })
  await click(page, 'Assign contractor')
  await page.getByLabel(/Repair completion photo/i).setInputFiles(photo)
  await label(page, 'Completion notes').fill('First patch layer applied.')
  await click(page, 'Submit repair evidence')
  await expect(page.getByText('Repair · submitted')).toBeVisible()
  await logout(page)

  await signIn(page, 'inspector', '/repair-verification')
  await page.getByRole('button', { name: new RegExp(roadName) }).click()
  await page
    .getByRole('combobox', { name: 'Review repair evidence', exact: true })
    .selectOption('REJECT')
  await label(page, 'Review notes').fill('Edges remain unsealed; rework needed.')
  await click(page, 'Save decision')
  await expect(page.getByRole('button', { name: new RegExp(roadName) })).toHaveCount(0)
  await logout(page)

  await signIn(page, 'officer', '/my-reports')
  await page.getByRole('button', { name: new RegExp(roadName) }).click()
  await expect(page.getByText('Repair · rejected')).toBeVisible()
  await expect(page.getByText('Edges remain unsealed; rework needed.')).toBeVisible()
  await page.getByLabel(/Repair completion photo/i).setInputFiles(photo)
  await label(page, 'Completion notes').fill('Re-laid and sealed road edge cleanly.')
  await click(page, 'Submit repair evidence')
  await expect(page.getByText('Repair · submitted')).toBeVisible()
  await logout(page)

  // 3. Admin verifies complaint officer assignment + Hindi + Dark Theme persistence across reload
  await signIn(page, 'admin', '/my-reports')
  await page.getByRole('button', { name: new RegExp(roadName) }).click()
  await page.getByRole('combobox', { name: 'Municipal officer', exact: true }).selectOption({ index: 1 })
  const [assignRes] = await Promise.all([
    page.waitForResponse((res) => res.url().includes('/actions') && res.request().method() === 'POST'),
    click(page, 'Assign officer'),
  ])
  expect(assignRes.status()).toBe(204)

  await page.getByRole('button', { name: 'Use dark mode' }).click()
  await page.getByTestId('language-switcher').click()
  await page.reload()
  await expect(page.locator('html')).toHaveClass(/dark/)
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('hi')
  await expect(page.getByRole('heading', { name: 'सभी शिकायतें', level: 2 })).toBeVisible()

  // Reset theme & language cleanly
  await page.getByTestId('language-switcher').click()
  await page.getByRole('button', { name: 'Use light mode' }).click()
  expect(errors).toEqual([])
})
