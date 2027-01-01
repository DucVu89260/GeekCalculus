// Loads SAP2000 Excel exports in two connection calculators. Usage: EP_BASE_URL=… EXCEL_FILES=a.xlsx,b.xlsx node tests/sap-excel-forces-smoke.cjs
// The files are the user's own and stay outside the repository. Names with COL and CANOPY are expected.
const assert = require('node:assert/strict')
const path = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const { signIn } = require('./browser-auth.cjs')
const base = process.env.EP_BASE_URL || 'http://127.0.0.1:5173/'
const files = (process.env.EXCEL_FILES || '').split(',').filter(Boolean); const out = process.env.EP_OUTPUT
;(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 }); const errors = []; page.on('pageerror', e => errors.push(e.message))
    await page.addInitScript(() => localStorage.setItem('geekcalculus-locale', 'vi')); await page.goto(base); await signIn(page, { demo: true })
    const registry = require('../connection-catalog/connection-registry.json').connections
    const go = async id => { await page.evaluate(() => { location.hash = '#/modules/steel' }); await page.getByRole('tab', { name: /Connection/ }).click(); await page.locator(`[data-group="${registry.find(c => c.id === id).group}"]`).click(); await page.locator(`button[data-connection="${id}"]`).click(); await page.locator(`[data-connection-module="${id}"]`).waitFor() }
    await go('moment_base'); await page.locator('[data-excel-open]').click(); await page.locator('[data-excel-file]').setInputFiles(files)
    await page.locator('[data-excel-summary] li').nth(files.length - 1).waitFor()
    assert.equal(await page.locator('[data-excel-role]').inputValue(), 'column'); assert.equal(await page.locator('[data-excel-start]').isChecked(), true)
    await page.locator('[data-excel-all-combos]').click(); await page.locator('[data-excel-use]').click()
    assert.ok(await page.locator('[data-load="N"]').count() > 1); await page.locator('#cm-results .verdict').waitFor()
    if (out) await page.locator('#cm-loads').screenshot({ path: path.join(out, 'chan-cot.png') })
    // The files and the ticked combinations are kept for the next calculator.
    await go('embedded_plate'); await page.locator('[data-excel-open]').click(); assert.equal(await page.locator('[data-excel-role]').inputValue(), 'canopy'); await page.locator('[data-excel-use]').click()
    await page.locator('#cm-results .verdict').waitFor(); if (out) await page.locator('#cm-loads').screenshot({ path: path.join(out, 'canopy.png') })
    await go('bolted_flange_plate'); assert.equal(await page.locator('[data-sap-excel]').count(), 0)
    assert.deepEqual(errors, []); console.log('SAP2000 Excel forces: OK')
  } finally { await browser.close() }
})().catch(error => { console.error(error); process.exit(1) })
