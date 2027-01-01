// GitHub Pages build: every module opens and calculates as a guest, with no server.
// Build with VITE_DEMO_MODE=true VITE_BASE_PATH=/GeekCalculus/, serve it, then DEMO_BASE_URL=… node tests/demo-smoke.cjs
// SEISMIC_XLSX: optional synthetic workbook from Tests\Fixtures\Seismic\SapFixture::xlsx
const assert = require('node:assert/strict')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const url = process.env.DEMO_BASE_URL || 'http://127.0.0.1:8765/GeekCalculus/'
const connections = require('../connection-catalog/connection-registry.json').connections
;(async () => {
  const windCalculators = ['envelope-low-rise', 'directional-walls', 'speed-conversion', ...Object.keys((await import('../standards/wind/index.mjs')).CALCULATORS)]
  const browser = await chromium.launch({ ...(process.env.CHROMIUM_PATH && { executablePath: process.env.CHROMIUM_PATH }), args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
    const problems = []
    page.on('pageerror', e => problems.push(`${page.url()} ${e.message}`))
    page.on('request', r => { if (new URL(r.url()).pathname.startsWith('/api/')) problems.push(`server call ${r.url()}`) })
    page.on('response', r => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`) })
    await page.goto(url)
    await page.locator('.structure-card').nth(2).waitFor()
    assert.equal(await page.locator('.login-form').count(), 0, 'Guests must not see the sign-in page')

    const routes = ['steel', 'steel/cfs', 'steel/cfs/beam', 'steel/cfs/lapping-node', 'steel/deckslab', 'steel/end-plate', 'steel/crane-beam', 'steel/section-properties', 'steel/library', 'steel/library/standards',
      'concrete', 'concrete/section-properties', 'concrete/library', 'loads/s2k', 'loads/combo', 'loads/wind', 'loads/dead', 'loads/seismic', 'loads/snow', 'loads/temperature', 'loads/library', 'loads/library/vietnam-location', 'loads/library/notes',
      ...connections.filter(c => c.status === 'calculation_available' && c.id !== 'extended_end_plate').map(c => `steel/connection/${c.id.replaceAll('_', '-')}`),
      ...windCalculators.map(id => `loads/wind/${id}`)]
    for (const route of routes) {
      // A direct link in a new page load, as when a bookmark is opened.
      await page.goto('about:blank')
      await page.goto(`${url}#/modules/${route}`)
      await page.locator('.module-page, .member-main').first().waitFor()
      await page.waitForLoadState('networkidle')
      assert.equal(await page.locator('.login-form').count(), 0, route)
      const alerts = (await page.locator('[role=alert]:visible').allInnerTexts()).filter(Boolean)
      assert.deepEqual(alerts, [], route)
      assert.ok((await page.locator('.module-page, .member-main').first().innerText()).length > 200, `${route} is empty`)
    }

    // Section library from the bundled seed data.
    await page.goto(`${url}#/modules/steel/library`)
    await page.locator('button, a').filter({ hasText: /Vật liệu/ }).first().click()
    await page.locator('tbody tr').first().waitFor()

    // Seismic: browser calculation, and the SAP2000 file import when a workbook is given.
    await page.goto(`${url}#/modules/loads/seismic`)
    await page.getByRole('button', { name: 'EN', exact: true }).click()
    const calculate = async () => { await page.getByRole('button', { name: 'Calculate 01–06', exact: true }).click(); await page.waitForFunction(() => !document.querySelector('.seismic-toolbar button').disabled); assert.equal(await page.locator('.seismic-workspace .error').count(), 0) }
    const step = n => page.locator('.seismic-tabs button').nth(n - 1).click()
    await page.getByLabel('Ss/S1 source (map, report, date)').fill('Synthetic hazard reference')
    await page.getByLabel('TL source', { exact: true }).fill('Synthetic TL reference')
    await page.getByLabel('Geotechnical source / classification confirmation').fill('Synthetic borehole report')
    await calculate(); await step(2)
    assert.match(await page.locator('.seismic-metrics').innerText(), /2\.084/)
    if (process.env.SEISMIC_XLSX) {
      await step(4)
      await page.locator('input[type=file]').setInputFiles(process.env.SEISMIC_XLSX)
      await page.getByRole('button', { name: 'Upload & Preview', exact: true }).click()
      const sheets = page.locator('.import-preview article')
      await sheets.nth(3).waitFor()
      await sheets.nth(1).getByLabel(/^Units/).selectOption('kg')
      await sheets.nth(2).getByLabel(/^Units/).selectOption('kN')
      await page.getByRole('button', { name: 'Confirm mapping & Import', exact: true }).click()
      await page.getByLabel('Weight derivation basis').selectOption('pattern_reactions')
      for (const pattern of ['DEAD', 'LIVE']) {
        const label = page.locator('label').filter({ hasText: `${pattern} ×` })
        await label.locator('select').selectOption(await label.locator('option').filter({ hasText: new RegExp(`^${pattern} ·`) }).getAttribute('value'))
      }
      await page.getByLabel('Each row is complete global +Z model reaction', { exact: false }).check()
      await page.getByLabel('Effective mass scope reviewed under', { exact: false }).check()
      await calculate()
      assert.match(await page.locator('.mass-result').innerText(), /W = 900 kN/)
    }

    // Sign-in stays available and optional; project data stays in the browser.
    await page.goto(url)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await page.locator('.login-form').waitFor()
    await page.getByRole('button', { name: 'Continue without signing in', exact: true }).click()
    await page.getByRole('button', { name: 'New project', exact: true }).click()
    await page.locator('input[name="name"]').fill('Online demo office')
    await page.getByRole('button', { name: /Create project/ }).click()
    await page.getByText('Online demo office', { exact: true }).waitFor()
    await page.reload()
    await page.getByRole('button', { name: 'Projects', exact: true }).click()
    await page.getByText('Online demo office', { exact: true }).waitFor()
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await page.locator('input[name="email"]').fill('admin@demo.geekcalculus.test')
    await page.locator('input[name="password"]').fill('demo')
    await page.locator('.login-form button[type="submit"]').click()
    await page.getByRole('button', { name: 'Sign out', exact: true }).click()
    await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
    await page.setViewportSize({ width: 390, height: 844 })
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Mobile overflow')
    assert.deepEqual(problems, [])
    console.log(`PASS: ${routes.length} pages as a guest, library, seismic${process.env.SEISMIC_XLSX ? ' with SAP2000 workbook' : ''}, projects, optional sign-in, mobile; no server call.`)
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
