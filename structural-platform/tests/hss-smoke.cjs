const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const { signIn } = require('./browser-auth.cjs')
const base = process.env.HSS_BASE_URL || 'http://127.0.0.1:5190/'
;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium' })
  try {
    const page = await browser.newPage(),
      errors = []
    page.setDefaultTimeout(7000)
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(base)
    await signIn(page, { demo: true })
    await page.goto(base + '#/modules/steel')
    for (const id of ['chs', 'shs_rhs']) {
      if (id === 'shs_rhs') {
        await page
          .locator('.module-topbar .language-switch')
          .getByRole('button', { name: 'EN', exact: true })
          .click()
        await page.setViewportSize({ width: 390, height: 844 })
      }
      await page.click('[data-component="' + id + '"]')
      await page.click('.steel-standards-dialog button.ready')
      const panel = page.locator('.hss')
      await panel.locator('[data-hss-ratio]').waitFor()
      assert.equal(await panel.locator('[data-hss-ratio]').innerText(), id === 'chs' ? '33.33%' : '18.42%')
      await panel.locator('[name=method]').selectOption('ASD')
      assert.equal(await panel.locator('[data-hss-ratio]').count(), 0)
      await panel.locator('[name=n]').fill('50')
      await panel.locator('button[type=submit]').click()
      assert.equal(await panel.locator('[data-hss-ratio]').innerText(), '—')
      await panel.locator('[name=ae]').fill('4000')
      await panel.locator('[name=torque]').fill('40')
      await panel.locator('[name=my]').fill('0')
      await panel.locator('[name=vx]').fill('0')
      await panel.locator('button[type=submit]').click()
      await panel.locator('nav button').last().click()
      assert.match(await panel.innerText(), /H3-1/)
      assert.notEqual(await panel.locator('[data-hss-ratio]').innerText(), '—')
      assert.ok((await panel.locator('.katex').count()) > 8)
      assert.equal(await panel.locator('.katex-error').count(), 0)
      assert.ok(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
      await page.pdf({
        path: '/tmp/' + id + '-hss.pdf',
        format: 'A4',
        margin: { top: '12mm', bottom: '12mm', left: '12mm', right: '12mm' },
      })
    }
    assert.deepEqual(errors, [])
    console.log('HSS browser passed')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
