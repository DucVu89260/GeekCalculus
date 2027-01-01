import test from 'node:test'
import assert from 'node:assert/strict'
import { ringOf } from '../src/connections/ratio-ring.js'
import { CALCULATORS } from '../../../steel-connections/modules/index.mjs'
import { compute, defaults } from '../../../steel-connections/modules/base.mjs'
import { buildModuleReport } from '../src/connections/module-report.js'
import { defaultForm as endPlateForm } from '../src/connections/end-plate-form.js'
import { buildReport } from '../src/connections/end-plate-report.js'

test('the ring fills in proportion and is full and red above 1.0', () => {
  assert.deepEqual([0, 0.001, 0.409, 1, 1.029, Infinity].map(ringOf), [[false, 0], [false, 0.1], [false, 40.9], [false, 100], [true, 100], [true, 100]].map(([over, percent]) => ({ over, percent })))
})
test('every calculated check of every report carries its ratio for the ring', () => {
  const check = (report, ratios, name) => {
    const lines = report.blocks.flatMap(b => b.lines); const cells = report.blocks[0].lines.find(l => l.kind === 'table').rows.flat().filter(c => c?.ratio != null)
    assert.deepEqual(cells.map(c => c.ratio).sort(), [...ratios].sort(), name); assert.deepEqual(lines.filter(l => l.kind === 'calc' && l.ratio != null).map(l => l.ratio).sort(), [...ratios].sort(), name); assert.equal(report.blocks[0].lines[0].ratio, Math.max(...ratios), name)
  }
  for (const c of Object.values(CALCULATORS)) { const form = defaults(c); for (const locale of ['vi', 'en']) check(buildModuleReport({ calculator: c, form, locale }), compute(c, form).checks.filter(k => k.ratio !== null).map(k => k.ratio), c.id) }
  const r = buildReport({ form: endPlateForm(), locale: 'vi' }); check(r, r.blocks[0].lines[1].rows.flat().filter(c => c?.ratio != null).map(c => c.ratio), 'end plate')
})
