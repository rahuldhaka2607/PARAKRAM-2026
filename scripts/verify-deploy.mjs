// Preflight the actual built app on loopback before the platform admits traffic.
import { once } from 'node:events'
import { createHmac, randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import sharp from 'sharp'

export async function verifyDeploy(app, db, config, mode, key) {
  const url = new URL(config.DATABASE_URL)
  const staging = mode === 'staging'
  assert.ok(staging || mode === 'empty' || mode === 'public')
  if (staging) {
    assert.equal(url.pathname, '/roadwatch_staging')
    assert.match(url.username, /^rw_stage_[a-f0-9]{16}$/)
  } else {
    assert.notEqual(url.pathname, '/roadwatch_staging')
    assert.match(url.username, /^rw_live_[a-f0-9]{16}$/)
  }
  const server = app.listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    const base = 'http://127.0.0.1:' + server.address().port
    const gate = key
      ? {
          authorization: 'Basic ' + Buffer.from('review:' + key).toString('base64'),
        }
      : {}
    const health = await (await fetch(base + '/api/health')).json()
    assert.ok(health.database && health.storage && health.dataset === 'live')
    assert.equal((await fetch(base)).status, key ? 401 : 200)
    for (const route of ['/dashboard', '/live-map', '/report-damage', '/api/dashboard']) {
      assert.equal((await fetch(base + route, { headers: gate })).status, 200)
    }
    assert.equal((await fetch(base + '/api/demo/story', { headers: gate })).status, 403)
    if (mode === 'empty') {
      assert.equal(await db.user.count(), 0)
      assert.equal(await db.report.count(), 0)
      assert.equal(await db.roadSegment.count(), 0)
      console.log('Empty production database verified')
    }
    if (staging) await workflow(base, gate, key, config.APP_ORIGIN, db)
    if (mode === 'public') console.log('Public checks passed')
  } finally {
    server.closeAllConnections()
    server.close()
  }
}

async function workflow(base, gate, key, origin, db) {
  function client() {
    let cookie = ''
    return async (path, data, status = 200) => {
      const headers = { ...gate, origin, 'x-roadwatch': '1', cookie }
      const body = data instanceof FormData ? data : JSON.stringify(data)
      if (data && !(data instanceof FormData)) headers['content-type'] = 'application/json'
      const res = await fetch(base + '/api' + path, {
        headers,
        body,
        method: data ? 'POST' : 'GET',
      })
      assert.equal(res.status, status)
      const login = res.headers.get('set-cookie')
      if (login) {
        assert.ok(
          login.startsWith('__Host-roadwatch=') &&
            login.includes('Secure') &&
            login.includes('HttpOnly') &&
            login.includes('SameSite=Lax'),
        )
        cookie = login.split(';')[0]
      }
      if (status === 204 || status === 401) return
      if (res.headers.get('content-type')?.includes('application/json')) return res.json()
      return Buffer.from(await res.arrayBuffer())
    }
  }
  const fresh = (await db.user.count()) === 0
  async function account(name, role) {
    const api = client()
    const data = {
      email: name + '@example.org',
      password: createHmac('sha256', key)
        .update('staging:' + name)
        .digest('hex'),
    }
    if (fresh) {
      const { user } = await api('/auth/register', { ...data, name: 'Test ' + name }, 201)
      await api('/auth/logout', {}, 204)
      if (role) await db.user.update({ where: { id: user.id }, data: { role } })
    }
    await api('/auth/login', data)
    return api
  }
  const citizen = await account('resident')
  const officer = await account('officer', 'MUNICIPAL_OFFICER')
  const inspector = await account('inspector', 'INSPECTOR')
  const document = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n')
  if (fresh) {
    const photo = await sharp({
      create: { width: 80, height: 80, channels: 3, background: '#999999' },
    })
      .png()
      .toBuffer()
    const upload = (api, path, details) => {
      const form = new FormData()
      form.set('photo', new Blob([photo], { type: 'image/png' }), 'test.png')
      form.set('details', JSON.stringify(details))
      return api(path, form, 201)
    }
    const submit = (location) =>
      upload(citizen, '/reports', {
        category: 'Pothole',
        description: 'Synthetic staging road damage',
        location,
        requestId: randomUUID(),
      })
    const firm = await db.contractor.create({
      data: { name: 'Synthetic Roads', city: 'Delhi', dataset: 'live' },
    })
    const report = await submit({
      road: 'Synthetic Road',
      landmark: 'Test crossing',
      city: 'Delhi',
      latitude: 28.6328,
      longitude: 77.2197,
    })
    const action = '/cases/' + report.defectId + '/actions'
    await officer(action, { action: 'contractor', contractorId: firm.id }, 204)
    const repair = await upload(officer, '/cases/' + report.defectId + '/repairs', {
      notes: 'Synthetic repair photo.',
    })
    const form = new FormData()
    form.set('docType', 'WARRANTY_DOC')
    form.set('document', new Blob([document], { type: 'application/pdf' }), 'test.pdf')
    await officer('/repairs/' + repair.id + '/documents', form, 201)
    await inspector(
      action,
      {
        action: 'verify',
        repairId: repair.id,
        decision: 'APPROVE',
        notes: 'Synthetic inspection passed.',
      },
      204,
    )
    const second = await submit({ siteId: report.siteId })
    assert.equal(second.possibleRecurrence, true)
    await inspector('/reports/' + second.id + '/review', {
      outcome: 'CONFIRM_RECURRENCE',
      notes: 'Synthetic recurrence confirmed.',
    })
  }
  const report = await db.report.findFirstOrThrow({
    where: { possibleRecurrence: false },
  })
  const img = await db.image.findFirstOrThrow({
    where: { reportId: report.id },
  })
  const doc = await db.repairDocument.findFirstOrThrow()
  const guest = client()
  const photoPath = '/images/' + img.id,
    docPath = '/documents/' + doc.id
  assert.equal((await sharp(await citizen(photoPath)).metadata()).format, 'jpeg')
  assert.ok((await inspector(docPath)).equals(document))
  for (const path of [photoPath, docPath]) await guest(path, undefined, 401)
  const site = '/sites/' + report.siteId
  assert.equal((await guest(site + '/passport')).summary.confirmedRecurringCount, 1)
  assert.equal((await guest('/analytics/overview')).overview.observedRecurrenceRatePct, 100)
  for (const pdf of [
    await guest(site + '/report.pdf'),
    await officer('/cases/' + report.defectId + '/report.pdf'),
  ]) {
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-')
  }
  for (const api of [citizen, officer, inspector]) await api('/auth/logout', {}, 204)
  console.log(fresh ? 'Staging verification passed' : 'Restart media verified')
}
