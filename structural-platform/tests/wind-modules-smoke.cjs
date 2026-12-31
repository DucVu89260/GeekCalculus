// Wind calculators: cards, results, invalid input, projects, VI/EN report, phone. Usage: EP_BASE_URL=… TEST_DEMO=1 node tests/wind-modules-smoke.cjs [id …]
const assert = require('node:assert/strict')
const path = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const { signIn } = require('./browser-auth.cjs')
const base = process.env.EP_BASE_URL || 'http://127.0.0.1:5173/'
const out = process.env.EP_OUTPUT
const wanted = process.argv.slice(2)

;(async () => {
  const { CALCULATORS } = await import('../standards/wind/index.mjs')
  const list = Object.values(CALCULATORS).filter(c => !wanted.length || wanted.includes(c.id))
  const browser = await chromium.launch({ ...(process.env.CHROMIUM_PATH && { executablePath: process.env.CHROMIUM_PATH }), args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
    const url = id => new URL(`#/modules/loads/wind/${id}`, base).href
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.addInitScript(() => localStorage.setItem('geekcalculus-locale', 'vi'))
    await page.goto(base)
    await signIn(page, { demo: process.env.TEST_DEMO === '1' })
    for (const c of list) {
      await page.goto(new URL('#/modules/loads/wind', base).href)
      await page.locator('.wind-standards button').first().click()
      const chapter = { envelope: 28, directional: 27, other: 29, cladding: 30, site: 26 }[c.group]
      await page.locator('.wind-procedures button').filter({ hasText: `CHAPTER ${chapter}` }).click()
      if (out && c === list.find(k => k.group === c.group)) await page.screenshot({ path: path.join(out, `cards-${c.group}.png`), fullPage: true })
      await page.locator(`[data-wind-building="${c.id}"]`).click()
      await page.locator(`[data-wind-module="${c.id}"]`).waitFor()
      const results = page.locator('#wm-results .main > div')
      assert.ok(await results.count() > 0, c.id)
      const speed = page.locator('[data-field=V]'); const main = page.locator('#wm-results .main'); const before = await main.innerText(); const old = await speed.inputValue()
      await speed.fill('')
      await page.locator('#wm-results .alert').waitFor()
      assert.equal(await page.locator('.outline .primary').isDisabled(), true)
      await speed.fill('60')
      assert.notEqual(await main.innerText(), before, c.id)
      await speed.fill(old)
      assert.equal(await main.innerText(), before, c.id)
      const model = page.locator('.figure3d svg'); const drawing = () => model.innerHTML(); const start = await drawing(); assert.ok(!/NaN|undefined/.test(start), c.id)
      await model.focus(); await page.keyboard.press('ArrowLeft'); assert.notEqual(await drawing(), start, `${c.id}: arrow keys turn the figure`)
      await page.locator('[data-view="3d"]').click(); assert.equal(await drawing(), start, c.id)
      const box = await model.boundingBox(); await page.mouse.move(box.x + 200, box.y + 150); await page.mouse.down(); await page.mouse.move(box.x + 260, box.y + 170); await page.mouse.up(); assert.notEqual(await drawing(), start, `${c.id}: dragging turns the figure`); await page.locator('[data-view="3d"]').click()
      if (out) await page.screenshot({ path: path.join(out, `${c.id}.png`), fullPage: true })
      await page.locator('#wm-results .primary').click()
      for (const code of ['VI', 'EN']) {
        await page.locator('.cfs-report-bar').getByRole('button', { name: code, exact: true }).click()
        await page.locator('.cfs-report h2').first().filter({ hasText: code === 'VI' ? 'Kết quả chính' : 'Main results' }).waitFor()
        const text = await page.locator('.cfs-report-page').innerText()
        assert.ok(!/undefined|NaN|\[object|Infinity|_\{/.test(text), `${c.id} ${code}`)
        if (code === 'EN') { const found = text.match(/.{0,40}[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ].{0,40}/i); assert.equal(found, null, `${c.id}: Vietnamese in the English report: ${found}`) }
        if (out) await page.pdf({ path: path.join(out, `${c.id}-${code.toLowerCase()}.pdf`), preferCSSPageSize: true })
      }
      await page.keyboard.press('Escape')
      await page.setViewportSize({ width: 390, height: 844 })
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${c.id}: no horizontal scroll on a phone`)
      if (out) await page.screenshot({ path: path.join(out, `${c.id}-phone.png`) })
      if (out) await page.locator('.figure3d').screenshot({ path: path.join(out, `${c.id}-phone-3d.png`) })
      await page.setViewportSize({ width: 1440, height: 1000 })
    }
    if (list.some(c => c.id === 'low-rise-envelope')) {
      await page.goto(url('low-rise-envelope')); await page.locator('[data-field=slopeBy]').selectOption('ridge'); await page.locator('[data-field=hr]').fill('9'); await page.locator('[data-field=sap]').check()
      await page.locator('[data-copy-sap]').click(); await page.getByText(/^Đã chép/).waitFor(); assert.match(await page.evaluate(() => navigator.clipboard.readText()), /\nA\tWX1\+\tLocal\t3\t/)
      if (out) await page.screenshot({ path: path.join(out, 'low-rise-sap.png'), fullPage: true })
      await page.locator('#wm-results .primary').click(); await page.locator('.cfs-report-page').waitFor()
      if (out) await page.pdf({ path: path.join(out, 'low-rise-sap.pdf'), preferCSSPageSize: true })
      await page.keyboard.press('Escape')
      await page.goto(url('speed-conversion')); await page.locator('[data-share-speed]').click(); const speed = Number((await page.locator('[data-result=speed]').innerText()).split(' ')[0])
      await page.locator('.answer a').click(); await page.goto(url('low-rise-envelope')); await page.locator('[data-field=V]').waitFor()
      assert.ok(Math.abs(Number(await page.locator('[data-field=V]').inputValue()) - speed) < 0.01, 'converted speed'); assert.equal(await page.locator('[data-field=hr]').inputValue(), '9')
    }
    // Optional QCVN 02:2022 step: fills and locks V and the exposure, blocks the result while no place is chosen, prints in the report.
    const vn = key => page.locator(`[data-vn-field=${key}]`); const typedSpeed = await page.locator('[data-field=V]').inputValue()
    await vn('on').check(); await page.locator('#wm-results .alert').waitFor(); await vn('on').uncheck(); assert.equal(await page.locator('[data-field=V]').inputValue(), typedSpeed); await vn('on').check()
    await page.locator('#wind-vn-province').fill('hai duong'); await page.locator('#wind-vn-province-options li').first().click(); await vn('place').selectOption({ index: 1 })
    assert.equal(await page.locator('[data-field=V]').inputValue(), '62.84'); assert.equal(await page.locator('[data-field=V]').isDisabled(), true); assert.equal(await page.locator('[data-field=exposure]').inputValue(), 'C')
    await vn('terrain').selectOption('C'); assert.equal(await page.locator('[data-field=exposure]').inputValue(), 'B'); await vn('method').selectOption('factor'); assert.equal(await page.locator('[data-field=V]').inputValue(), '62.54')
    if (out) await page.locator('#wm-vietnam').screenshot({ path: path.join(out, 'vietnam-basis.png') })
    await page.locator('#wm-results .primary').click(); await page.locator('.cfs-report-page').getByText('Quy đổi vận tốc gió QCVN 02:2022 sang ASCE 7-10').waitFor()
    if (out) await page.pdf({ path: path.join(out, 'vietnam-basis.pdf'), preferCSSPageSize: true })
    await page.keyboard.press('Escape'); await page.setViewportSize({ width: 390, height: 844 }); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'QCVN step on a phone'); if (out) await page.locator('#wm-vietnam').screenshot({ path: path.join(out, 'vietnam-basis-phone.png') }); await page.setViewportSize({ width: 1440, height: 1000 })
    await page.locator('#wm-project input[type=text]').fill('Building A')
    await page.getByRole('button', { name: 'Lưu', exact: true }).click()
    await page.locator('.saved').getByRole('button', { name: 'Building A', exact: true }).waitFor()
    assert.deepEqual(errors, [])
    console.log(`wind modules smoke passed: ${list.map(c => c.id).join(', ')}`)
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exit(1) })
