// Extended end-plate page: catalog entry, live results, suggestion, VI/EN report. Usage: EP_BASE_URL=… TEST_DEMO=1 node tests/end-plate-smoke.cjs
const assert = require('node:assert/strict')
const path = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const { signIn } = require('./browser-auth.cjs')
const base = process.env.EP_BASE_URL || 'http://127.0.0.1:5173/'
const out = process.env.EP_OUTPUT

;(async () => {
  const browser = await chromium.launch({ ...(process.env.CHROMIUM_PATH && { executablePath: process.env.CHROMIUM_PATH }), args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2, reducedMotion: 'reduce' })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.addInitScript(() => localStorage.setItem('geekcalculus-locale', 'vi'))
    await page.goto(base)
    await signIn(page, { demo: process.env.TEST_DEMO === '1' })
    await page.goto(new URL('#/modules/steel', base).href)
    await page.getByRole('tab', { name: /Connection/ }).click()
    await page.locator('[data-group="steel"]').click()
    await page.locator('button[data-connection="extended_end_plate"]').click()
    await page.waitForURL(/#\/modules\/steel\/end-plate$/)
    assert.equal(await page.locator('[data-connection-heading="extended_end_plate"] h2').innerText(), 'Bản đầu dầm mở rộng'); assert.equal(await page.locator('[data-connection-heading] svg').count(), 1)
    const verdict = page.locator('#ep-results .verdict')
    assert.equal(await verdict.innerText(), 'Đạt')
    for (const id of ['beam', 'column', 'plate', 'weld']) { const select = page.locator(`[data-library="${id}"]`); const old = await select.inputValue(); assert.notEqual(old, ''); const code = id === 'weld' ? await select.locator('option').nth(2).getAttribute('value') : 'vn_s275_t16'; await select.selectOption(code); assert.equal(await select.inputValue(), code); await select.selectOption(old); assert.equal(await select.inputValue(), old) }
    await page.locator('#ep-loads tbody input').nth(1).fill('900')
    assert.equal(await verdict.innerText(), 'Không đạt')
    assert.equal(await page.locator('.outline [data-ring="100"]').count(), 1, 'full ring above 1.0'); if (out) await page.locator('#ep-results').screenshot({ path: path.join(out, 'fail.png') })
    await page.locator('#ep-loads tbody input').nth(1).fill('420')
    await page.getByRole('button', { name: 'Đề xuất bu lông và bản mã' }).click()
    await page.locator('#ep-results .results button').first().click()
    for (const type of ['4ES', '8ES', '4E']) {
      await page.locator('#ep-type .choices button', { hasText: `${type} ·` }).click()
      if (out) await page.locator('#ep-plate figure').screenshot({ path: path.join(out, `figure-${type}.png`) })
    }
    if (out) await page.screenshot({ path: path.join(out, 'page.png'), fullPage: true })
    await page.locator('#ep-results .primary').click()
    for (const code of ['VI', 'EN']) {
      await page.locator('.cfs-report-bar').getByRole('button', { name: code, exact: true }).click()
      await page.locator('.cfs-report h2').first().filter({ hasText: code === 'VI' ? 'Kết luận' : 'Summary' }).waitFor()
      if (out) await page.pdf({ path: path.join(out, `end-plate-${code.toLowerCase()}.pdf`), preferCSSPageSize: true })
    }
    await page.keyboard.press('Escape')
    await page.setViewportSize({ width: 390, height: 844 })
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no horizontal scroll on a phone')
    if (out) await page.screenshot({ path: path.join(out, 'phone.png') })
    assert.deepEqual(errors, [])
    console.log('end-plate smoke passed')
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exit(1) })
