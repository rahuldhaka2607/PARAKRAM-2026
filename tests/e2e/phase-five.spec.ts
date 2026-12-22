import { test, expect, type Page } from '@playwright/test'
import { deflateSync } from 'node:zlib'

const label = (page: Page, name: string) => page.getByLabel(name, { exact: true })
const click = async (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click()

async function checkWidth(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth), page.url()).toBe(true)
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const tag = Buffer.from(type, 'ascii')
  const body = Buffer.concat([tag, data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body), 0)
  return Buffer.concat([len, body, crc])
}

function makePng(
  width: number,
  height: number,
  painter: (x: number, y: number) => [number, number, number],
): Buffer {
  const raw = Buffer.alloc(height * (1 + width * 3))
  for (let y = 0; y < height; y++) {
    const row = y * (1 + width * 3)
    raw[row] = 0
    for (let x = 0; x < width; x++) {
      const [r, g, b] = painter(x, y)
      const p = row + 1 + x * 3
      raw[p] = r
      raw[p + 1] = g
      raw[p + 2] = b
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // RGB
  const idat = deflateSync(raw)
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

function createRoadFixtures() {
  let s = 2026
  const noiseGrid = new Int16Array(480 * 360)
  for (let i = 0; i < noiseGrid.length; i++) {
    s = (s * 1664525 + 1013904223) >>> 0
    noiseGrid[i] = ((s >>> 16) % 66) - 33
  }
  const sharpBefore = makePng(480, 360, (x, y) => {
    let v = Math.max(25, Math.min(220, 114 + noiseGrid[y * 480 + x]))
    let r = v,
      g = v,
      b = v
    if (x >= 36 && x <= 44) {
      r = 235
      g = 235
      b = 225
    } else if (x >= 430 && x <= 438) {
      r = 235
      g = 210
      b = 65
    } else if (x % 80 >= 16 && x % 80 <= 38 && y % 80 >= 16 && y % 80 <= 38) {
      r = g = b = ((Math.floor(x / 80) + Math.floor(y / 80)) % 2 === 0 ? 185 : 62)
    }
    const dx = x - 240
    const dy = y - 180
    if (dx * dx + dy * dy * 1.4 < 54 * 54) {
      r = 215
      g = 200
      b = 185
    }
    return [r, g, b]
  })

  const sharpAfter = makePng(480, 360, (x, y) => {
    let v = Math.max(25, Math.min(220, 114 + noiseGrid[y * 480 + x]))
    let r = v,
      g = v,
      b = v
    if (x >= 36 && x <= 44) {
      r = 235
      g = 235
      b = 225
    } else if (x >= 430 && x <= 438) {
      r = 235
      g = 210
      b = 65
    } else if (x % 80 >= 16 && x % 80 <= 38 && y % 80 >= 16 && y % 80 <= 38) {
      r = g = b = ((Math.floor(x / 80) + Math.floor(y / 80)) % 2 === 0 ? 185 : 62)
    }
    const dx = x - 240
    const dy = y - 180
    if (dx * dx + dy * dy * 1.4 < 58 * 58) {
      r = 38
      g = 40
      b = 44
    }
    return [r, g, b]
  })

  // Flat uniform gradient -> zero sharp edge variance -> Laplacian blurry recommendation
  const blurry = makePng(480, 360, (x, _y) => {
    const c = 115 + Math.round((x / 480) * 18)
    return [c, c, c]
  })

  // Very dark scene -> underexposed recommendation
  const dark = makePng(480, 360, (x, y) => {
    const c = (x + y) % 2 === 0 ? 10 : 12
    return [c, c, c]
  })

  return { sharpBefore, sharpAfter, blurry, dark }
}

test('Phase 5 image quality preview, Vision offline fallback, reuse review and before/after comparison UI', async ({
  page,
}) => {
  const { sharpBefore, sharpAfter, blurry, dark } = createRoadFixtures()

  // 1. Settings page accurately reports OpenCV Vision active & Detector status
  await page.goto('/settings')
  await expect(page.getByText(/Image quality, visual alignment/i)).toBeVisible()
  await expect(page.getByText(/Automated road-damage detector/i)).toBeVisible()

  // 2. Citizen logs in -> test blurry, dark, genuine photo preview + offline fallback + reuse upload
  await page.goto('/login')
  await page.getByLabel(/Use a demo email/).selectOption('citizen@roadwatch.test')
  await label(page, 'Password').fill(process.env.ROADWATCH_TEST_PASSWORD!)
  await click(page, 'Log in')
  await expect(page).toHaveURL(/dashboard$/)

  await page.goto('/report-damage')
  await label(page, 'City').fill('Jaipur')
  await label(page, 'Road name').fill('Tonk Road Flyover Ramp')
  await label(page, 'Latitude').fill('26.8672')
  await label(page, 'Longitude').fill('75.7955')
  await label(page, 'Description').fill('Testing Phase 5 OpenCV image quality and comparison pipeline.')

  const fileInput = page.getByLabel(/Photo of the damage/)
  await fileInput.setInputFiles({ name: 'blurry.png', mimeType: 'image/png', buffer: blurry })
  await expect(page.getByText('Image is too blurry. Please capture another photograph.')).toBeVisible()

  await fileInput.setInputFiles({ name: 'dark.png', mimeType: 'image/png', buffer: dark })
  await expect(page.getByText(/too dark \(underexposed\)/i)).toBeVisible()

  await fileInput.setInputFiles({ name: 'road-before.png', mimeType: 'image/png', buffer: sharpBefore })
  await expect(page.getByText('Quality: usable')).toBeVisible()
  await expect(page.getByText(/Resolution: 480/)).toBeVisible()
  await expect(page.getByText(/Detection unavailable/i)).toBeVisible()
  await checkWidth(page)

  // Verify complaint still submits cleanly even if preview route errors
  await page.route('**/api/images/preview', (route) => route.abort())
  await fileInput.setInputFiles({ name: 'road-before.png', mimeType: 'image/png', buffer: sharpBefore })
  await expect(page.getByText(/You can still submit your complaint manually/i)).toBeVisible()
  await click(page, 'Retry analysis')
  await page.unroute('**/api/images/preview')

  await click(page, 'Submit report')
  await expect(page.getByText('Report submitted')).toBeVisible()

  // Second report intentionally re-uploading exact same image triggers reuse flag notice on preview
  await page.goto('/report-damage')
  await label(page, 'City').fill('Jaipur')
  await label(page, 'Road name').fill('JLN Marg Approach')
  await label(page, 'Latitude').fill('26.8744')
  await label(page, 'Longitude').fill('75.8122')
  await label(page, 'Description').fill('Second submission testing photograph reuse detection flag.')
  await page.getByLabel(/Photo of the damage/).setInputFiles({
    name: 'reused.png',
    mimeType: 'image/png',
    buffer: sharpBefore,
  })
  await expect(page.getByText(/Potential matching photo already exists/i)).toBeVisible()
  await click(page, 'Submit report')
  await expect(page.getByText('Report submitted')).toBeVisible()

  const logout = async () => {
    await page.goto('/settings')
    await click(page, 'Log out')
    await expect(page).toHaveURL(/login$/)
  }

  // 3. Officer submits repair completion photo on Tonk Road Flyover Ramp
  await logout()
  await page.getByLabel(/Use a demo email/).selectOption('officer@roadwatch.test')
  await label(page, 'Password').fill(process.env.ROADWATCH_TEST_PASSWORD!)
  await click(page, 'Log in')
  await expect(page).toHaveURL(/dashboard$/)

  await page.goto('/my-reports')
  await page.getByRole('button', { name: /Tonk Road Flyover Ramp/i }).first().click()
  await page.getByRole('combobox', { name: 'Contractor', exact: true }).selectOption({ index: 1 })
  await click(page, 'Assign contractor')
  await expect(page.getByLabel(/Repair completion photo/i)).toBeVisible()
  await page.getByLabel(/Repair completion photo/i).setInputFiles({
    name: 'road-after.png',
    mimeType: 'image/png',
    buffer: sharpAfter,
  })
  await label(page, 'Completion notes').fill('Fresh asphalt patch applied and rolled.')
  await click(page, 'Submit repair evidence')
  await expect(page.getByAltText('Repair completion evidence').first()).toBeVisible()

  // 4. Inspector reviews reuse flag + uses interactive Before/After comparison (slider, side-by-side, diff, fullscreen, mobile)
  await logout()
  await page.getByLabel(/Use a demo email/).selectOption('inspector@roadwatch.test')
  await label(page, 'Password').fill(process.env.ROADWATCH_TEST_PASSWORD!)
  await click(page, 'Log in')
  await expect(page).toHaveURL(/dashboard$/)

  await page.goto('/my-reports')
  await page.getByRole('button', { name: /JLN Marg Approach/i }).first().click()
  await expect(page.getByText(/Potential photograph reuse flagged/i)).toBeVisible()
  await label(page, 'Reuse review notes').fill('Verified identical photo hash matches Tonk Road report.')
  await click(page, 'Record reuse review')
  await expect(page.getByText('Reuse confirmed by staff')).toBeVisible()

  await page.getByRole('button', { name: /Tonk Road Flyover Ramp/i }).first().click()
  await expect(page.getByText(/OpenCV checked/i).first()).toBeVisible()
  await click(page, 'Compare photos')
  await expect(page.getByRole('heading', { name: /Before & after photo comparison/i })).toBeVisible()
  await expect(page.getByText('Geometric alignment ready')).toBeVisible()
  await click(page, 'Side by side')
  await click(page, 'Aligned change highlight')
  await click(page, 'Slider')
  await page.getByLabel('Zoom in').click()
  await click(page, 'Full screen')
  await checkWidth(page)

  // Mobile layout check inside full-screen comparison
  await page.setViewportSize({ width: 390, height: 844 })
  await checkWidth(page)
  await click(page, 'Exit full screen')
})
