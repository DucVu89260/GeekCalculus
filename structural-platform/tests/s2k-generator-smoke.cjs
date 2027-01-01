// s2k generator in the static build: choices, combinations, sections, export, and reopening. STRUCTURE_BASE_URL: a demo build.
const assert = require('node:assert/strict'); const fs = require('node:fs')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = process.env.STRUCTURE_BASE_URL || 'http://127.0.0.1:8768/GeekCalculus/'; const shots = process.env.SCREENSHOT_DIR

;(async () => {
  const browser = await chromium.launch(); const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: shots ? 2 : 1, acceptDownloads: true }); const page = await context.newPage(); const errors = []
  page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()) }); page.on('dialog', d => d.accept())
  const shot = async name => { if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true }) }
  const tab = key => page.locator(`[data-s2k-tab="${key}"]`).click(); const count = async key => Number(await page.locator(`[data-s2k-tab="${key}"] .count`).first().innerText())
  const download = async selector => { const [d] = await Promise.all([page.waitForEvent('download'), page.locator(selector).click()]); return { name: d.suggestedFilename(), text: fs.readFileSync(await d.path(), 'utf8') } }
  await page.goto(`${base}#/modules/loads/combo`); await page.locator('[data-s2k]').waitFor(); assert.equal(await page.locator('.module-heading h1').innerText(), 's2k generator')
  await page.locator('[data-setup="COL"]').selectOption('2'); await page.locator('[data-setup="COLS"]').check(); await page.locator('[data-setup="cranes"]').selectOption('1'); await page.locator('[data-setup="quake"]').check()
  const names = await page.locator('[data-pattern-table] .name').evaluateAll(list => list.map(i => i.value)); for (const n of ['D', 'RDL', 'COL-1', 'COL-2', 'COL-S', 'LR', 'WX1+', 'WY2-', 'EQX+', 'CRV-A-L', 'CRH-A-R', 'CRLG-A-L']) assert.ok(names.includes(n), n)
  await page.locator('[data-s2k-stale]').waitFor(); await shot('1-patterns')
  await tab('combos'); await page.locator('[data-combo-problem="SDS"]').waitFor(); await page.locator('[data-set="SDS"]').fill('0.3'); await page.locator('[data-set="SDS"]').press('Tab')
  const expected = Number((await page.locator('[data-combo-expected]').innerText()).match(/\d+/)[0]); await page.locator('[data-combo-make]').click(); assert.equal(await count('combos'), expected); assert.equal(await page.locator('[data-s2k-stale]').count(), 0); await shot('2-combos')
  // One edited factor: the combination keeps its change when the others are made again.
  const first = page.locator('[data-combo-table] tbody tr').first(); await first.locator('.col input').nth(1).fill('1,25'); await first.locator('.col input').nth(1).press('Tab'); const edited = await first.locator('.first input').inputValue(); assert.match(edited, /1\.25RDL/)
  await page.locator('[data-combo-make]').click(); await page.locator('[data-combo-search]').fill('1.25RDL'); assert.equal(await page.locator('[data-combo-table] tbody tr').count(), 1); assert.equal(await count('combos'), expected + 1); await page.locator('[data-combo-search]').fill('')
  await tab('materials'); await page.locator('[data-material-steel]').selectOption({ index: 3 }); await page.locator('[data-material-concrete]').selectOption({ index: 5 }); assert.equal(await count('materials'), 3); await shot('3-materials')
  await tab('sections'); await page.locator('[data-section-add]').click(); await page.locator('[data-section-text]').fill('SC1\tH400x200x8x13\nRHS200x100x6\nCHS168,3x6\nD20\nL75x75x6\n2L75x75x6x10\nabc'); await page.locator('[data-section-paste]').click(); assert.equal(await count('sections'), 7); assert.equal(await page.locator('[data-section-text]').inputValue(), 'abc')
  await page.locator('[data-section-library]').selectOption({ index: 2 }); assert.equal(await count('sections'), 8); await page.waitForFunction(() => [...document.querySelectorAll('[data-section-table] tbody tr')].every(r => r.querySelectorAll('.num')[3].textContent.trim())); assert.match(await page.locator('[data-section-table] tbody tr').first().innerText(), /78[.,]08/); await shot('4-sections')
  await tab('export'); assert.equal(await page.locator('[data-s2k-problems]').count(), 0); await page.locator('[data-s2k-preview]').click(); await shot('5-export')
  const file = await download('[data-s2k-download]'); assert.equal(file.name, 'GeekCalculus.s2k'); assert.ok(file.text.endsWith('END TABLE DATA\r\n')); assert.equal(file.text.match(/ComboType=/g).length, expected + 1); assert.equal(file.text.match(/SectionName=/g).length, 8); assert.match(file.text, /Provision=LRFD/)
  await page.reload(); await page.locator('[data-s2k]').waitFor(); assert.equal(await count('combos'), expected + 1); assert.equal(await count('sections'), 8)
  const saved = await download('[data-s2k-file]'); await page.evaluate(() => localStorage.clear()); await tab('sections'); await page.locator('[data-s2k] input[type=file]').setInputFiles({ name: 'a.json', mimeType: 'application/json', buffer: Buffer.from(saved.text) }); await page.locator('.note').waitFor(); assert.equal(await count('sections'), 8)
  // A file of the earlier page.
  const html = fs.readFileSync(`${__dirname}/../frontend/vue/public/combo-generator-v5.html`, 'utf8'); const line = html.split('\n').find(l => l.startsWith('const INITIAL')); await page.locator('[data-s2k] input[type=file]').setInputFiles({ name: 'old.json', mimeType: 'application/json', buffer: Buffer.from(line.slice(line.indexOf('{'), line.lastIndexOf('}') + 1)) }); await page.waitForFunction(() => document.querySelector('[data-s2k-tab="combos"] .count').textContent === '1646')
  await tab('export'); assert.equal(await page.locator('[data-s2k-problems]').count(), 0)
  await page.setViewportSize({ width: 390, height: 844 }); for (const key of ['patterns', 'combos', 'materials', 'sections', 'export']) { await tab(key); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${key} fits a phone`) } await tab('combos'); await shot('6-phone')
  assert.deepEqual(errors, []); await browser.close(); console.log('s2k generator smoke passed', { expected })
})().catch(e => { console.error(e); process.exit(1) })
