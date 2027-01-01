// Browser check of the SAP2000 design workspace against the synthetic portal (engineering/tests/sap_portal_server.py on port 8010).
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = process.env.SAP_WEB_BASE || 'http://127.0.0.1:5173/'; const token = process.env.SAP_V2_TOKEN || 'portal-browser-test-token-0000000000000000'; const shots = process.env.SAP_SHOTS
const VIETNAMESE = /.{0,30}[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ].{0,30}/i
;(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] } : {})
  try {
    const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2, acceptDownloads: true }); const page = await context.newPage(); page.setDefaultTimeout(15000); const errors = []; page.on('pageerror', e => errors.push(e.message))
    page.on('dialog', d => d.accept())
    const shot = async (name, target = page) => { if (shots) await target.screenshot({ path: path.join(shots, `${name}.png`), ...(target === page ? { fullPage: true } : {}) }) }
    // The launcher opens the hosted panel with the private code after '#'; the panel hands it to the workspace.
    // The page that asked for the launch stays and takes the connection: first from the tab an older connector opens, then with its own code.
    const asking = await context.newPage(); await asking.goto(base + '#/modules/steel/sap2000-design'); const go = asking.locator('[data-action=launch]')
    assert.ok(!(await go.getAttribute('href')).includes('pair=')); await go.click(); await asking.locator('[data-waiting]').waitFor()
    const url = new URL(`sap2000-api/26.2.0/index.html?design=vi#token=${token}`, base).href // opened fresh, as Windows does: a tab with one history entry may close itself
    const [tab] = await Promise.all([context.waitForEvent('page'), asking.evaluate(u => { window.open(u, '_blank', 'noopener') }, url)]); if (!tab.isClosed()) await tab.waitForEvent('close')
    await asking.locator('[data-model]').waitFor(); assert.equal(await asking.locator('[data-waiting]').count(), 0); await asking.close()
    const paired = await context.newPage(); await paired.goto(base + '#/modules/steel/sap2000-design'); const link = paired.locator('[data-action=launch]'); const code = /&pair=([0-9a-f]{32})$/.exec(await link.getAttribute('href'))[1]; await link.click(); await paired.locator('[data-waiting]').waitFor()
    if (shots) await paired.screenshot({ path: `${shots}/waiting.png` })
    const tabs = context.pages().length; const sent = await fetch('http://127.0.0.1:8010/API_IF_SAP26.2.0_V2/pair', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) }); assert.equal(sent.status, 200)
    await paired.locator('[data-model]').waitFor(); assert.equal(context.pages().length, tabs, 'no tab opens'); await paired.close()
    await page.goto(new URL(`sap2000-api/26.2.0/index.html?design=vi#token=${token}`, base).href); await page.waitForURL(/#\/modules\/steel\/sap2000-design/)
    await page.locator('[data-model]').waitFor(); assert.match(await page.locator('[data-model]').innerText(), /Portal\.sdb · 8 /); assert.ok(!page.url().includes(token))
    assert.deepEqual(await page.locator('[data-role]').allInnerTexts(), ['Cột thép 3', 'Kèo thép 2', 'Tường chắn mái 1', 'Canopy 1', 'Khác 1']); // Frames 1 and 3 are selected in the synthetic SAP2000: they are taken on reading, and again on request.
    const names = () => page.locator('.panel .tall').first().locator('tbody tr td:nth-child(2)').allInnerTexts()
    assert.match(await page.locator('[data-chosen]').innerText(), /2$/); assert.deepEqual(await names(), ['1', '3'])
    await page.locator('[data-action=pick-recognised]').click(); assert.match(await page.locator('[data-chosen]').innerText(), /7$/); assert.equal((await names()).length, 8)
    await page.locator('[data-action=pick-sap]').click(); await page.locator('.notice').filter({ hasText: 'Đã lấy 2 thanh' }).waitFor(); assert.deepEqual(await names(), ['1', '3']); await shot('0-chon-tu-sap')
    await page.locator('[data-only-chosen]').uncheck(); await page.locator('[aria-label="Chọn 5"]').check(); await page.locator('[data-action=add-sap]').click(); await page.waitForFunction(() => document.querySelectorAll('.panel .tall')[0].querySelectorAll('tbody tr').length === 3); assert.deepEqual(await names(), ['1', '3', '5'])
    // Shift sets every row between two clicks, off and on.
    const tick = k => page.locator(`[aria-label="Chọn ${k}"]`); const count = async k => assert.match(await page.locator('[data-chosen]').innerText(), new RegExp(` ${k}$`))
    await page.locator('[data-only-chosen]').uncheck(); await tick(1).uncheck(); await tick(5).click({ modifiers: ['Shift'] }); await count(0); await tick(2).check(); await tick(6).click({ modifiers: ['Shift'] }); await count(5); assert.ok(await tick(4).isChecked())
    await page.locator('[data-action=pick-recognised]').click(); assert.match(await page.locator('[data-chosen]').innerText(), /7$/)
    const point = (r, k) => page.locator(`[data-set=${r}] [data-point=${k}]`); await point('column', 'offsetJ').click(); await point('canopy', 'offsetJ').click({ modifiers: ['Shift'] }); for (const r of ['column', 'rafter', 'parapet', 'canopy']) assert.ok(await point(r, 'offsetJ').isChecked(), r)
    await page.locator('[data-method=LRFD]').click(); assert.match(await page.locator('[data-picked]').innerText(), /2\/6/); await page.locator('[data-wind]').selectOption('700'); assert.match(await page.locator('[data-picked]').innerText(), /3\/6/)
    await page.locator('[data-set=column] [data-custom]').fill('0.25L; 3.2'); await shot('1-chon-cau-kien'); await page.locator('[data-action=run]').click(); await page.locator('#sap-results').waitFor()
    assert.equal(await page.locator('[data-result]').count(), 7); assert.equal(await page.locator('[data-stale]').count(), 0)
    await page.locator('[data-result="1"] .open').click(); const I = page.locator('[data-end=I]'), J = page.locator('[data-end=J]'); assert.equal(await page.locator('.forces tbody tr').count(), 5, 'start, middle, end and two custom positions')
    // An unsuitable calculator is refused with a reason and nothing is set.
    await J.locator('select').selectOption('moment_base'); await J.locator('[data-refused]').waitFor(); assert.equal(await J.locator('select').inputValue(), ''); assert.equal(await J.locator('.badge').count(), 0)
    await J.locator('select').selectOption('direct_welded_moment'); await J.locator('.badge.pass').waitFor(); await I.locator('select').selectOption('moment_base'); await I.locator('.badge').waitFor(); await shot('2-lien-ket', page.locator('[data-member-detail]'))
    await J.locator('[data-action=copy-link]').click(); assert.notEqual(await page.locator('[data-result="2"] td').last().innerText(), '—')
    // Change a size in the calculator, save, come back.
    const before = await J.locator('.badge').innerText(); await J.locator('[data-action=open-link]').click(); await page.waitForURL(/connection\/direct-welded-moment/); await page.locator('[data-back-sap]').waitFor()
    const method = page.locator('select').filter({ has: page.locator('option', { hasText: /^ASD$/ }) }).first(); await method.selectOption('ASD'); await page.getByRole('button', { name: 'Lưu', exact: true }).click(); await page.locator('[data-back-sap]').click()
    await page.locator('[data-result="1"] .open').click(); assert.notEqual(await J.locator('.badge').innerText(), before, 'the saved form comes back')
    // I/H report, and the calculator of another section type.
    await page.locator('[data-action=report]').click(); await page.locator('dialog[open] iframe').contentFrame().getByText('THUYẾT MINH TÍNH TOÁN').first().waitFor(); await page.locator('dialog[open] iframe').contentFrame().getByRole('button', { name: /Đóng/ }).click()
    // From the results table: one member, all members in one document, and a section type with its own calculator.
    const paper = () => page.locator('dialog[open] iframe').contentFrame(); const pages = async () => Number(await paper().locator('nav output').textContent()); const shut = () => paper().locator('#close').click()
    await page.locator('[data-report="3"]').click(); await paper().getByText('THUYẾT MINH TÍNH TOÁN').first().waitFor(); assert.equal(await paper().locator('#member').count(), 0); await shut()
    await page.locator('[data-action=report-all]').click(); await paper().locator('#member').waitFor(); const one = await pages(); assert.equal(await paper().locator('#member option').count(), 6); await shot('6-thuyet-minh-nhieu-thanh')
    await paper().locator('#member').selectOption('all'); await page.waitForFunction(k => Number(document.querySelector('dialog[open] iframe').contentDocument.querySelector('nav output').value) > 3 * k, one); assert.equal(await paper().getByText('THUYẾT MINH TÍNH TOÁN').count(), 5)
    await paper().locator('[data-lang=en]').click(); await paper().getByText('CALCULATION REPORT').nth(4).waitFor({ state: 'attached' }); assert.equal(await paper().locator('#member').inputValue(), 'all'); await shut()
    await page.locator('[data-report="7"]').click(); await page.locator('.sap-sheet .hss').waitFor(); await page.locator('.sap-sheet .bar button').click(); await page.locator('[data-result="7"] .open').click()
    await page.locator('[data-result="7"] .open').click(); await page.locator('[data-action=report]').click(); await page.locator('.sap-sheet .hss').waitFor(); await shot('3-module-hop'); await page.locator('.sap-sheet .bar button').click()
    // Working file: everything again without SAP2000.
    const [saved] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action=save]').click()]); const file = await saved.path(); const table = await page.locator('[data-result]').allInnerTexts(); assert.ok(!fs.readFileSync(file, 'utf8').includes(token))
    // The same station through the SAP2000 panel of the I/H Symmetric page gives the same input and the same D/C.
    const work = JSON.parse(fs.readFileSync(file, 'utf8')); const ih = await context.newPage(); ih.on('dialog', d => d.accept()); await ih.goto(base + 'hi-doubly-symmetric-aisc360-10.html')
    for (const frame of ['1', '3', '5']) {
      if (!(await page.locator(`[data-result="${frame}"].opened`).count())) await page.locator(`[data-result="${frame}"] .open`).click()
      const cells = await page.locator(`[data-result="${frame}"] td`).allInnerTexts(); const lengths = await page.locator('[data-member-detail] .fields label').allInnerTexts(); const number = t => Number(t.replace(/\s/g, '').replace(',', '.'))
      const old = await ih.evaluate(async ({ work, frame, combo, station, own }) => {
        /* global readSapData, showSapData, find, sapReview, writeForceDisplay, resetSapReview, verifiedResult:writable, run */
        const review = await readSapData({ model: work.model.model, pid: work.model.pid, snapshot: work.snapshot, dataset: work.dataset, positions: { model: work.model.model, data: [] } }); showSapData(review)
        const list = sapReview.job.cases.map((r, i) => [r, i]).filter(([r]) => r.frame === frame && r.output_case === combo && Math.abs(r.station_m - station) < 0.006 && r.concurrency === 'concurrent'); const out = []
        for (const [, i] of list) {
          find('sap-row').selectedIndex = i; find('sap-row').onchange(); find('sap-method').value = 'LRFD'; for (const [k, v] of Object.entries(own)) writeForceDisplay(find('sap-' + k), v)
          resetSapReview(); if (find('sap-apply').disabled) { out.push(find('sap-feedback').textContent); continue }
          // Exactly what the user does: confirm, apply, calculate.
          find('sap-reviewed').checked = true; verifiedResult = null; await find('sap-apply').onclick(); run(); for (let k = 0; k < 100 && !verifiedResult; k++) await new Promise(r => setTimeout(r, 50))
          out.push(verifiedResult?.member_compliance.utilization ?? document.getElementById('aisc-review-status').textContent)
        }
        return out
      }, { work, frame, combo: cells[6], station: number(cells[7].split('\n')[0]), own: frame === '3' ? {} : { major: number(lengths[0].match(/: ([\d,.]+)/)[1]), minor: number(lengths[1].match(/: ([\d,.]+)/)[1]), ltb: number(lengths[2].match(/: ([\d,.]+)/)[1]) } })
      console.log('I/H Symmetric page', frame, cells[6], cells[7], cells[3], old.map(v => typeof v === 'number' ? v.toFixed(3) : v)); assert.ok(old.some(v => typeof v === 'number' && Math.abs(v - number(cells[3])) < 0.0015), `frame ${frame}`)
    }
    await ih.close()
    const [sheet] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action=csv]').click()]); assert.equal(fs.readFileSync(await sheet.path(), 'utf8').split('\r\n').length, 8)
    const other = await context.newPage(); other.on('pageerror', e => errors.push(e.message)); await other.goto(base + '#/modules/steel/sap2000-design'); await other.locator('[data-open-file]').setInputFiles(file); await other.locator('[data-result]').first().waitFor(); await other.locator('[data-result="2"] .tag.pass').last().waitFor()
    assert.deepEqual((await other.locator('[data-result]').allInnerTexts()).map(t => t.split('\t').slice(0, 8)), table.map(t => t.split('\t').slice(0, 8)))
    await other.locator('[data-set=column] [data-length=Lb]').fill('2'); await other.locator('[data-stale]').waitFor()
    // English, and a phone.
    await other.getByRole('button', { name: 'EN', exact: true }).click(); await other.locator('[data-result="1"] .open').click(); await other.locator('[data-end=J] details summary').click(); assert.equal((await other.locator('[data-sap-design]').innerText()).match(VIETNAMESE)?.[0], undefined); await shot('4-english', other)
    await other.setViewportSize({ width: 390, height: 844 }); await other.waitForTimeout(300); assert.ok(await other.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scrolling on a phone'); await shot('5-mobile', other.locator('[data-sap-design]'))
    // A stopped connector gives a clear message.
    await context.route('http://127.0.0.1:8010/**', r => r.abort()); await page.locator('[data-action=read]').click(); await page.locator('[data-error]').waitFor(); assert.match(await page.locator('[data-error]').innerText(), /Không kết nối được/)
    assert.deepEqual(errors, []); console.log('SAP2000 design workspace: PASS')
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exit(1) })
