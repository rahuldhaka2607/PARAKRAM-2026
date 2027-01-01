import { once } from 'node:events'
import assert from 'node:assert/strict'
import { accounts, passwordKey } from './seed.mjs'

// One-time release check against the gated instance, before allowing public traffic.
export async function verifyHackathon(app, config, env, staging) {
  assert.equal(config.HACKATHON, 'isolated')
  const server = app.listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    const base = 'http://127.0.0.1:' + server.address().port
    const gate = staging
      ? { authorization: 'Basic ' + Buffer.from('review:' + env.STAGING_KEY).toString('base64') }
      : {}
    let cookie = ''
    async function request(path, status = 200, body) {
      const res = await fetch(base + path, {
        headers: { ...gate, origin: config.APP_ORIGIN, cookie, 'content-type': 'application/json' },
        method: body ? 'POST' : 'GET',
        body: JSON.stringify(body),
      })
      assert.equal(res.status, status, path)
      if (path === '/api/auth/login') {
        const set = res.headers.get('set-cookie')
        assert.ok(
          set.includes('Secure') && set.includes('HttpOnly') && set.includes('SameSite=Lax'),
        )
        cookie = set.split(';')[0]
      }
      if (status !== 200) return
      return res.headers.get('content-type').includes('json')
        ? res.json()
        : Buffer.from(await res.arrayBuffer())
    }
    assert.equal((await fetch(base)).status, staging ? 401 : 200)
    assert.ok((await request('/')).includes('roadwatch-mode'))
    const health = await request('/api/health')
    assert.ok(health.database && health.storage && health.dataset === 'demo')
    const dash = await request('/api/dashboard')
    const summary = await request('/api/hackathon/summary')
    assert.equal(summary.label, 'Hackathon Demo Data')
    assert.ok((await request('/illustrations/0.jpg')).length > 1000)
    assert.ok((await request('/api/analytics/export.csv')).includes('Hackathon Demo Data'))
    if (!staging && env.CHECK_HACKATHON !== 'yes') {
      // Public restarts must keep working as the presenter changes data.
      console.log('Hackathon public checks passed')
      return
    }
    const analytics = await request('/api/analytics/overview')
    assert.deepEqual(
      [
        dash.reports,
        dash.totalDefects,
        dash.roads,
        dash.confirmedRecurrences,
        dash.verifiedRepairs,
        dash.openComplaints,
        dash.awaitingVerification,
      ],
      [100, 100, 40, 20, 45, 55, 5],
    )
    assert.deepEqual(
      [
        summary.inspectors,
        summary.contractors,
        summary.departments.length,
        summary.warranties,
        summary.escalated,
        summary.violations,
        summary.repairs,
        summary.returns.length,
      ],
      [10, 15, 5, 15, 10, 6, 50, 20],
    )
    assert.equal(summary.estimate, analytics.overview.totalRecordedExpenditureInr)
    assert.equal((await request('/api/sites')).sites.length, 40)
    const site = '/api/sites/' + summary.returns[0].id
    assert.equal((await request(site + '/passport')).summary.confirmedRecurringCount, 1)
    assert.ok((await request(site + '/report.pdf')).subarray(0, 5).equals(Buffer.from('%PDF-')))
    await request('/api/auth/register', 403, {})
    await request('/api/admin/users', 401)
    let outside
    for (const [i, name] of accounts.entries()) {
      const { user } = await request('/api/auth/login', 200, {
        email: name + '@roadwatch.test',
        password: env[passwordKey(name)],
      })
      assert.equal(user.role, ['CITIZEN', 'ADMINISTRATOR', 'CONTRACTOR', 'INSPECTOR'][i])
      const { cases } = await request('/api/cases')
      assert.ok(cases.length)
      if (name === 'admin') {
        assert.equal(cases.length, 100)
        assert.equal((await request('/api/accountability/queue')).warrantyReviewCases.length, 15)
        assert.equal((await request('/api/analytics/overview')).contractors.length, 15)
        outside = cases.find((c) => !c.contractor).id
      } else await request('/api/admin/users', 403)
      if (name === 'contractor') {
        assert.ok(cases.every((c) => c.contractor?.name.startsWith('Amber Span')))
        await request('/api/cases/' + outside + '/report.pdf', 404)
      }
      if (name === 'inspector') await request('/api/inspections')
      const path = '/api/images/' + cases[0].reports[0].images[0].id
      assert.ok((await request(path)).length > 1000)
      await request('/api/auth/logout', 204, {})
      cookie = ''
      await request(path, 401)
    }
    console.log('Hackathon release checks passed')
  } finally {
    server.closeAllConnections()
    server.close()
  }
}
