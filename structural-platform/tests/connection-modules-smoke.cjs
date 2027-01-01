// Connection module pages: catalogue entry, results, invalid input, projects, VI/EN report. Usage: EP_BASE_URL=… TEST_DEMO=1 node tests/connection-modules-smoke.cjs [id …]
const assert = require('node:assert/strict')
const path = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const { signIn } = require('./browser-auth.cjs')
const registry = require('../connection-catalog/connection-registry.json')
const base = process.env.EP_BASE_URL || 'http://127.0.0.1:5173/'
const out = process.env.EP_OUTPUT
const wanted = process.argv.slice(2)
const entries = registry.connections.filter(c => c.status === 'calculation_available' && c.id !== 'extended_end_plate' && (!wanted.length || wanted.includes(c.id)))

;(async () => {
  const browser = await chromium.launch({ ...(process.env.CHROMIUM_PATH && { executablePath: process.env.CHROMIUM_PATH }), args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.addInitScript(() => localStorage.setItem('geekcalculus-locale', 'vi'))
    await page.goto(base)
    await signIn(page, { demo: process.env.TEST_DEMO === '1' })
    for (const entry of entries) {
      await page.goto(new URL('#/modules/steel', base).href)
      await page.getByRole('tab', { name: /Connection/ }).click()
      await page.locator(`[data-group="${entry.group}"]`).click()
      const card = page.locator(`button[data-connection="${entry.id}"]`); const cardName = (await card.locator('strong').innerText()).trim(); const shapes = svg => svg.evaluate(n => [...n.querySelectorAll('*')].filter(e => e.tagName !== 'title').map(e => `${e.tagName} ${e.getAttribute('d') ?? ''}`).join('|')); const cardIcon = await shapes(card.locator('svg'))
      await card.click()
      await page.locator(`[data-connection-module="${entry.id}"]`).waitFor()
      const head = page.locator('[data-connection-heading]')
      assert.equal((await head.locator('h2').innerText()).trim(), cardName, `${entry.id}: name of the card`); assert.equal((await page.locator('.outline h3').innerText()).trim(), cardName, `${entry.id}: name in the outline`); assert.equal(await shapes(head.locator('svg')), cardIcon, `${entry.id}: icon of the card`)
      await page.getByRole('button', { name: 'EN', exact: true }).click(); assert.equal((await head.locator('h2').innerText()).trim(), entry.name_en, `${entry.id}: English name`); await page.getByRole('button', { name: 'VI', exact: true }).click()
      if (out) await page.screenshot({ path: path.join(out, `${entry.id}-top.png`) })
      if (entry === entries[0]) {
        // Back, by the browser or by the link on the page, returns to the connection list and this group, not to Component.
        const onList = async how => { await page.getByRole('tab', { name: /Connection/ }).waitFor(); assert.equal(await page.getByRole('tab', { name: /Connection/ }).getAttribute('aria-selected'), 'true', `${how}: Connection tab`); assert.equal(await page.locator(`button[data-connection="${entry.id}"]`).isVisible(), true, `${how}: connection group`) }
        await page.goBack(); await onList('browser back'); await page.goForward(); await page.locator(`[data-connection-module="${entry.id}"]`).waitFor()
        await page.getByRole('link', { name: /Danh sách liên kết/ }).click(); await onList('page link'); await page.locator(`button[data-connection="${entry.id}"]`).click(); await page.locator(`[data-connection-module="${entry.id}"]`).waitFor()
      }
      const verdict = page.locator('#cm-results .verdict')
      assert.equal(await verdict.innerText(), 'Đạt', entry.id)
      const input = page.locator('.panel .fields input[type=number]').first()
      const old = await input.inputValue()
      await input.fill('')
      await page.locator('#cm-results .alert').waitFor()
      assert.equal(await page.locator('.outline .primary').isDisabled(), true)
      await input.fill(old)
      if (entry.id === 'expansion_anchor') {
        // A product from the library and a TCVN concrete class fill the fields they govern; the fields stay editable.
        const field = key => page.locator(`[data-field="${key}"]`)
        await field('rod.product').selectOption('HSA-M16-80'); assert.equal(await field('rod.hef').inputValue(), '80'); assert.equal(await field('rod.Nsa').inputValue(), '82.6')
        await page.locator('#cm-results').getByText(/chỉ được đánh giá cho bê tông không nứt/).first().waitFor()
        await field('conc.class').selectOption('B30'); assert.equal(await field('conc.fc').inputValue(), '24')
        await field('conc.cracked').uncheck(); assert.equal(await field('rod.Npun').inputValue(), '35.2')
        await page.locator('#cm-results').getByText(/quy đổi gần đúng từ cấp B30/).first().waitFor()
        if (out) await page.screenshot({ path: path.join(out, 'expansion_anchor-hsa-b30.png'), fullPage: true })
        await field('conc.cracked').check(); await field('conc.class').selectOption(''); await field('conc.fc').fill('25'); await field('rod.product').selectOption('HSL3-M16'); assert.equal(await field('rod.hef').inputValue(), '100')
        assert.equal(await verdict.innerText(), 'Đạt', 'expansion anchor back to its defaults')
      }
      assert.equal(await verdict.innerText(), 'Đạt', entry.id)
      await page.locator('#cm-results .results button').first().click()
      assert.ok(await page.locator('.steps .step').count() > 0)
      if (out) await page.screenshot({ path: path.join(out, `${entry.id}.png`), fullPage: true })
      const mode3d = page.locator('[data-figure="3d"]')
      assert.equal(await mode3d.count(), 1, `${entry.id}: 3D mode`)
      {
        await mode3d.click(); const drawing = page.locator('.drawing svg'); await drawing.waitFor()
        const before = await drawing.innerHTML(); await drawing.focus(); await page.keyboard.press('ArrowLeft'); assert.notEqual(await drawing.innerHTML(), before, `${entry.id}: the 3D model turns`)
        assert.ok(!/NaN|Infinity/.test(await drawing.innerHTML()), `${entry.id}: 3D drawing`)
        if (out) await page.locator('.drawing').screenshot({ path: path.join(out, `${entry.id}-3d.png`) })
        if (entry === entries[0]) {
          // A change of language redraws the 3D legend even while a field is empty.
          const marks = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i; const legend = () => drawing.evaluate(svg => [...svg.querySelectorAll('text')].map(n => n.textContent).join(' '))
          assert.match(await legend(), marks); await input.fill(''); await page.locator('#cm-results .alert').waitFor()
          await page.getByRole('button', { name: 'EN', exact: true }).click(); await assert.doesNotReject(page.waitForFunction(m => !new RegExp(m, 'i').test([...document.querySelectorAll('.drawing svg text')].map(n => n.textContent).join(' ')), marks.source, { timeout: 5000 }), `${entry.id}: 3D legend follows the language`)
          await page.getByRole('button', { name: 'VI', exact: true }).click(); await input.fill(old); assert.match(await legend(), marks)
        }
        await page.locator('[data-figure="2d"]').click(); await page.locator('.drawing figure svg').waitFor()
        await mode3d.click()
      }
      const ringsOnPage = await page.locator('#cm-results [data-ring]').count(); assert.ok(ringsOnPage > 0, `${entry.id}: ratio rings`)
      await page.locator('#cm-results .primary').click()
      for (const code of ['VI', 'EN']) {
        await page.locator('.cfs-report-bar').getByRole('button', { name: code, exact: true }).click()
        await page.locator('.cfs-report h2').first().filter({ hasText: code === 'VI' ? 'Kết luận' : 'Summary' }).waitFor()
        const text = await page.locator('.cfs-report-page').innerText() // the symbols N_{a}N_{ba} of adhesive anchors read "NaNba"
        assert.ok(!/undefined|NaN(?![a-z])|\[object|Infinity/.test(text), `${entry.id} ${code}`)
        if (code === 'EN') { const found = text.match(/.{0,40}[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ].{0,40}/i); assert.equal(found, null, `${entry.id}: Vietnamese in the English report: ${found}`) }
        assert.ok(await page.locator('.cfs-report-page table [data-ring]').count() >= ringsOnPage, `${entry.id} ${code}: ratio rings in the report`)
        if (out) await page.pdf({ path: path.join(out, `${entry.id}-${code.toLowerCase()}.pdf`), preferCSSPageSize: true })
      }
      await page.keyboard.press('Escape')
      const sizing = page.locator('[data-action=autosize]')
      if (await sizing.count()) {
        await sizing.click(); await page.locator('.proposal').waitFor()
        if (out) await page.locator('.sizing').screenshot({ path: path.join(out, `${entry.id}-size.png`) })
        const apply = page.locator('[data-action=apply-size]')
        if (await apply.count()) { await apply.click(); await page.locator('.proposal').waitFor({ state: 'detached' }); assert.equal(await verdict.innerText(), 'Đạt', `${entry.id}: sized`) }
      }
      // Every choice keeps showing its item, fills the fields beside it, and reads "own input" once a value is edited.
      const choices = page.locator('[data-library]'); const kept = new Map()
      for (let i = 0; i < await choices.count(); i++) {
        const select = choices.nth(i); const id = await select.getAttribute('data-library'); const values = await select.locator('option').evaluateAll(list => list.map(o => o.value)); assert.ok(values.length > 1, `${entry.id} ${id}: empty library`)
        const value = values[Math.min(values.length - 1, 4)]; await select.selectOption(value); assert.equal(await select.inputValue(), value, `${entry.id} ${id}: the choice is shown`); kept.set(id, value)
        const warning = page.locator(`[data-band="${id}"]`); if (await warning.count()) { await warning.click(); await warning.waitFor({ state: 'detached' }); assert.notEqual(await select.inputValue(), '', `${entry.id} ${id}: band`); kept.set(id, await select.inputValue()) }
      }
      for (const [id, value] of kept) assert.equal(await page.locator(`[data-library="${id}"]`).inputValue(), value, `${entry.id} ${id}: kept`)
      if (out) await page.locator('.inputs').screenshot({ path: path.join(out, `${entry.id}-inputs.png`) })
      await page.setViewportSize({ width: 390, height: 844 })
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${entry.id}: no horizontal scroll on a phone`)
      await page.setViewportSize({ width: 1440, height: 1000 })
    }
    const library = page.locator('[data-library$=".shape"]').first()
    if (await library.count()) { await library.selectOption('H400x200x8x13'); assert.equal(await library.inputValue(), 'H400x200x8x13'); assert.equal(await page.locator(`[data-field="${(await library.getAttribute('data-library')).replace('.shape', '.d')}"]`).inputValue(), '400') }
    await page.locator('#cm-project input[type=text]').fill('Joint A')
    await page.getByRole('button', { name: 'Lưu', exact: true }).click()
    await page.locator('.saved').getByRole('button', { name: 'Joint A', exact: true }).waitFor()
    const steel = page.locator('[data-library$=".steel"]').first()
    if (await steel.count()) {
      const saved = await steel.inputValue(); await steel.selectOption('vn_s275_t16'); const field = page.locator(`[data-field="${(await steel.getAttribute('data-library')).replace('.steel', '.Fy')}"]`)
      if (await field.count()) { assert.equal(await field.inputValue(), '275'); await field.fill('270'); assert.equal(await steel.inputValue(), '', 'an edited value is own input') }
      await page.locator('.saved').getByRole('button', { name: 'Joint A', exact: true }).click(); assert.equal(await steel.inputValue(), saved, 'the saved project keeps the choice')
    }
    assert.deepEqual(errors, [])
    console.log(`connection modules smoke passed: ${entries.map(e => e.id).join(', ')}`)
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exit(1) })
