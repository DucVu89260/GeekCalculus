// Loads SAP2000 Excel exports in two calculators of one member and in the joint of several members. Usage: EP_BASE_URL=… EXCEL_FILES=a.xlsx,b.xlsx node tests/sap-excel-forces-smoke.cjs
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
    // Single combinations stand first and have their own button; an envelope is named in the table and in the results.
    assert.equal(await page.locator('[data-excel-group]').first().getAttribute('data-excel-group'), 'single')
    await page.locator('[data-excel-all-combos="single"]').click(); await page.locator('[data-excel-use]').click(); assert.equal(await page.locator('[data-envelope-note]').count(), 0)
    await page.locator('[data-excel-all-combos="envelope"]').click(); await page.locator('[data-excel-use]').click(); await page.locator('[data-envelope-note]').waitFor()
    assert.ok(await page.locator('[data-load="N"]').count() > 1); await page.locator('#cm-results .verdict').waitFor()
    if (out) await page.locator('#cm-loads').screenshot({ path: path.join(out, 'chan-cot.png') })
    // The files and the ticked combinations are kept for the next calculator.
    await go('embedded_plate'); await page.locator('[data-excel-open]').click(); assert.equal(await page.locator('[data-excel-role]').inputValue(), 'canopy'); await page.locator('[data-excel-use]').click()
    await page.locator('#cm-results .verdict').waitFor(); if (out) await page.locator('#cm-loads').screenshot({ path: path.join(out, 'canopy.png') })
    await go('beam_column_joint'); await page.locator('[data-excel-open]').click(); if (out) await page.locator('#cm-loads').screenshot({ path: path.join(out, 'nut-1.png') })
    const pick = async id => { const row = page.locator(`[data-joint-member="${id}"]`); if (!(await row.locator('select').first().inputValue())) await row.locator('select').first().selectOption({ index: 1 }); assert.ok(await row.locator('.station').textContent()) }
    for (const id of ['right', 'left', 'front', 'column']) await pick(id)
    await page.locator('[data-excel-use]').click(); await page.locator('[data-envelope-note]').waitFor(); assert.ok(await page.locator('[data-load="MR"]').count() > 20)
    await page.locator('[data-excel-no-combos]').click(); await page.locator('[data-excel-all-combos="single"]').click(); await page.locator('[data-excel-use]').click(); assert.equal(await page.locator('[data-envelope-note]').count(), 0)
    if (out) await page.locator('#cm-loads').screenshot({ path: path.join(out, 'nut-2.png') })
    await go('bolted_flange_plate'); assert.equal(await page.locator('[data-excel-open]').count(), 0)
    assert.deepEqual(errors, []); console.log('SAP2000 Excel forces: OK')
  } finally { await browser.close() }
})().catch(error => { console.error(error); process.exit(1) })
