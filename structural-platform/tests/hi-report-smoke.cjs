const assert = require('node:assert/strict')
const fs = require('node:fs')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')

// Set HI_REPORT_PDF to a folder to keep the printed Vietnamese and English reports.
async function main() {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.setDefaultTimeout(8000)
    await page.goto(process.env.HI_BASE_URL || 'http://127.0.0.1:5173/hi-doubly-symmetric-aisc360-10.html')
    const set = (key, value) => page.locator(`[data-key="${key}"]`).first().evaluate((node, v) => {
      node.value = v
      for (const type of ['input', 'change']) node.dispatchEvent(new Event(type, { bubbles: true }))
    }, String(value))

    // F5 sample, then F2/F3/F4, tension, ASD, and a blocked torsion case.
    const cases = [
      {}, { h_mm: 600, bf_mm: 200, tw_mm: 14, tf_mm: 16, frame_length_mm: 30000 }, { h_mm: 500, bf_mm: 300, tw_mm: 14, tf_mm: 14, frame_length_mm: 8000 },
      { h_mm: 900, bf_mm: 300, tw_mm: 9, tf_mm: 14, axial_kN: 500, asd: true }, { torsion_kNm: 5 },
    ]
    for (const [index, { asd, ...values }] of cases.entries()) {
      for (const [key, value] of Object.entries(values)) await set(key, value)
      if (asd) await page.check('input[name="design-method"][value="ASD"]')
      await page.click('#report-top')
      const report = page.frameLocator('dialog.calculation-report iframe')
      const shown = []
      for (const lang of ['vi', 'en']) {
        await report.locator(`[data-lang="${lang}"]`).click()
        await report.locator(`[data-lang="${lang}"][aria-pressed="true"]`).waitFor()
        await report.locator('article:visible').waitFor()
        const handle = await page.locator('dialog.calculation-report iframe').elementHandle()
        const frame = await handle.contentFrame()
        const facts = await frame.evaluate(() => {
          const main = document.querySelector('main')
          main.style.zoom = 1
          const articles = [...document.querySelectorAll('article')]
          const hidden = articles.map(a => [a.hidden, a.style.display])
          articles.forEach(a => { a.hidden = false; a.style.display = '' })
          const overflow = articles.map(a => a.lastChild.scrollHeight - a.lastChild.clientHeight)
          const wide = [...document.querySelectorAll('td')].filter(td => td.scrollWidth > td.clientWidth + 1).map(td => td.textContent)
          const text = main.innerText
          const numbers = [...document.querySelectorAll('.calc math')].map(m => m.textContent)
          articles.forEach((a, i) => { [a.hidden, a.style.display] = hidden[i] })
          return { pages: articles.length, overflow, wide, text, numbers, font: document.fonts.check('14px "GeekCalculus Math"', '√'), lang: document.documentElement.lang, title: document.title }
        })
        assert.equal(facts.lang, lang)
        assert.ok(facts.title.endsWith(lang.toUpperCase()), facts.title)
        assert.ok(facts.font)
        assert.ok(facts.overflow.every(v => v <= 1), 'sheet overflow ' + facts.overflow)
        assert.deepEqual(facts.wide, [], 'cell overflow')
        assert.equal(facts.pages, Number(await report.locator('output').innerText()))
        assert.match(facts.text, lang === 'vi' ? /THUYẾT MINH TÍNH TOÁN/ : /CALCULATION REPORT/)
        assert.doesNotMatch(facts.text, lang === 'vi' ? /Satisfactory|Section properties|_REQUIRED|_FLEXURE|undefined|NaN/ : /Đạt|Trang |Điều khoản|undefined|NaN/i)
        if (index === cases.length - 1) assert.match(facts.text, lang === 'vi' ? /CẦN RÀ SOÁT/ : /REVIEW REQUIRED/)
        shown.push(facts.numbers)

        // Printing must give exactly the sheets shown.
        const print = await browser.newPage()
        await print.goto(page.url())
        await print.setContent(await frame.evaluate(() => '<!--quirks--><html lang="' + document.documentElement.lang + '">' + document.documentElement.innerHTML + '</html>'))
        await print.evaluate(() => document.fonts.ready)
        const pdf = await print.pdf({ preferCSSPageSize: true, printBackground: true })
        assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length, facts.pages, 'printed pages')
        if (process.env.HI_REPORT_PDF && !index) fs.writeFileSync(`${process.env.HI_REPORT_PDF}/${facts.title}.pdf`, pdf)
        await print.close()
      }
      assert.deepEqual(shown[0], shown[1], 'both languages print the same formulas and numbers')
      if (!index) {
        await report.locator('article:visible input').first().fill('Project 123')
        await report.locator('#symbols').click()
        assert.equal(await report.locator('article:visible input').first().inputValue(), 'Project 123')
        await report.locator('[data-lang="vi"]').click()
        await report.locator('[data-lang="vi"][aria-pressed="true"]').waitFor()
        assert.equal(await report.locator('article:visible input').first().inputValue(), 'Project 123')
      }
      await report.locator('#close').click()
    }

    await page.selectOption('#calculation-mode', 'LEGACY')
    await page.click('#report-top')
    assert.match(await page.frameLocator('iframe[title="Thuyết minh tính toán"]').locator('article:visible').innerText(), /360-05/)
    assert.deepEqual(errors, [])
    console.log('I/H report passed')
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
