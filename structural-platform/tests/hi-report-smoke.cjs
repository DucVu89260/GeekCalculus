const assert = require('node:assert/strict')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium' })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(8000)
    await page.goto(process.env.HI_BASE_URL || 'http://127.0.0.1:5173/hi-doubly-symmetric-aisc360-10.html')
    for (const legacy of [false, true]) {
      if (legacy) {
        await page.click('[data-locale="vi"]')
        await page.selectOption('#calculation-mode', 'LEGACY')
        await page.setViewportSize({ width: 390, height: 800 })
      }
      await page.click(legacy ? '#report-view' : '#report-top')
      const report = page.frameLocator('dialog iframe')
      const sheet = report.locator('article:visible')
      await sheet.waitFor()
      assert.match(await sheet.innerText(), legacy ? /360-05/ : /360-10/)
      assert.ok((await sheet.innerText()).includes(await page.locator('#status').innerText()))
      await sheet.locator('input').first().fill('Project 123')
      await report.locator('#load').click()
      assert.equal(await report.locator('nav input').inputValue(), '2')
      assert.equal(await sheet.locator('input').first().inputValue(), 'Project 123')
      assert.ok((await sheet.innerText()).includes(await page.locator('[data-key="axial_kN"]').inputValue()))
      for (const tag of ['mfrac','msqrt','msub','msup']) assert.ok(await report.locator('.formula math '+tag).count() > 0)
      await report.locator('#symbols').click()
      assert.match(await sheet.innerText(), legacy ? /Bảng tổng hợp ký hiệu/ : /Symbols and units/)
      assert.ok(await sheet.locator('.glossary tbody tr').count() > 10)
      await report.locator('select').selectOption('150')
      await page.emulateMedia({ media: 'print' })
      const heights = await sheet.evaluateAll(nodes => nodes.map(n => n.offsetHeight))
      assert.equal(heights.length, Number(await report.locator('output').innerText()))
      assert.ok(heights.every(h => h <= 1122), String(heights))
      await page.emulateMedia({ media: 'screen' })
      await report.locator('#close').click()
    }
    console.log('I/H report passed')
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
