/** The explanation of the bars around the anchors agrees with the checks it explains. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { evaluate } from '../engine/core.mjs'
import { compute, defaults, toInput, write } from '../modules/base.mjs'
import { rodGrid, simpleBase } from '../modules/bases.mjs'
import { barGroups, legGroups } from '../modules/cage-details.mjs'
import { anchorBars, cageLayout, tieAnchors } from '../modules/pedestal.mjs'

const words = vi => ({ vi, n: (v, d = 0) => v.toFixed(d) })
const make = (changes = {}) => { const f = defaults(simpleBase); for (const [k, v] of Object.entries(changes)) write(f, k, v); return f }
const explain = (f, vi = false) => { const r = compute(simpleBase, f); assert.equal(r.status, 'COMPUTED', JSON.stringify(r.missing)); return { r, lines: simpleBase.details(toInput(simpleBase, f), r, words(vi)) } }
const LEGS = { 'column.d': 350, 'column.bf': 250, 'plate.N': 400, 'plate.B': 250, 'plate.bolts': 6, 'plate.p': 105, 'rod.hef': 450, 'rod.welded': true, 'conc.N': 800, 'conc.B': 500, 'conc.h': 1000, 'conc.fc': 20, 'cage.db': 14, 'cage.fy': 300, 'tie.fy': 300, 'cage.dt': 8, 'cage.n': 14, cases: [{ name: '1', N: 205, V: 180 }] }
const SETS = {
  default: {}, straight: { 'cage.end': 'STRAIGHT' }, short: { 'rod.hef': 350 }, eight: { 'plate.bolts': 8, 'column.d': 500, 'plate.N': 620, 'conc.N': 800 },
  long: { 'plate.bolts': 6, 'conc.N': 800, 'conc.B': 500 }, asd: { method: 'ASD' }, oneRow: { shearRows: '1' }, welded: { 'rod.welded': true }, noCross: { 'cage.cross': false }, friction: { shear: 'FRICTION' }, stub: { 'conc.h': 700, 'cage.down': 0 },
  deepCover: { 'cage.cover': 125 }, far: { 'rod.hef': 200, 'conc.N': 1200, 'conc.B': 1200 }, mixed: { 'rod.hef': 500, 'plate.bolts': 6 }, pitch: { 'cage.dt': 16, 'cage.st0': 100, 'cage.n': 20, 'conc.N': 800, 'conc.B': 500 }, noLeg: { 'plate.bolts': 6, 'conc.B': 1000, 'rod.hef': 250, 'cage.cross': false },
  hook: { 'cage.end': 'HOOK' }, legsN: { 'cage.legs': 'N' }, legsB: { 'cage.legs': 'B' }, gap: { 'cage.legGap': 20 }, lap: { 'cage.join': 'LAP', 'cage.lap': 360 }, lapWorks: { ...LEGS, 'cage.join': 'LAP', 'cage.legs': 'N', 'cage.lap': 400 }, tack: { 'cage.join': 'TACK', 'plate.bolts': 6, 'conc.N': 800 }, legsWork: { ...LEGS }, legsTack: { ...LEGS, 'conc.N': 1100, 'cage.join': 'TACK', 'cage.lap': 280 },
  heavy: { 'cage.db': 32, 'cage.n': 8 }, strong: { 'cage.fy': 600 },
}
const numbers = (r, id, label) => r.checks.find(k => k.id === id)?.steps.find(s => s.label === label)?.value

test('every bar and every leg is in one group, and the counted ones are those of the checks', () => {
  for (const [name, set] of Object.entries(SETS)) {
    const i = toInput(simpleBase, make(set)); const grid = rodGrid(i); const b = anchorBars(i, grid.rods); const groups = barGroups(b)
    assert.equal(groups.reduce((a, g) => a + g.bars.length, 0), cageLayout(i).n, name); assert.equal(groups.filter(g => g.counted).reduce((a, g) => a + g.bars.length, 0), b.usable.length, name)
    for (const side of [false, true]) { const t = tieAnchors(i, grid, side ? i.conc.B / 2 - grid.ys.at(-1) : i.conc.N / 2 - grid.xs.at(-1), side); const legs = legGroups(t); assert.equal(legs.reduce((a, g) => a + g.legs.length, 0), t.pairs.length, name); if (!t.none) assert.equal(legs.filter(g => g.counted).reduce((a, g) => a + g.legs.length, 0), t.legs, name) }
  }
})
test('the explanation states the strengths of the checks, and its formulas give its values', () => {
  for (const [name, set] of Object.entries(SETS)) {
    const { r, lines } = explain(make(set)); const steps = lines.filter(k => k.kind === 'step').map(k => k.step)
    for (const s of steps) assert.ok(Math.abs(evaluate(s) - s.value) <= 1e-6 * Math.max(1, Math.abs(s.value)), `${name} ${s.label}`)
    assert.doesNotMatch(JSON.stringify(lines), /undefined|NaN|null|Infinity/, name)
    const rebar = r.checks.find(k => k.id === 'rebar'); if (rebar) { assert.ok(steps.some(s => s.label === 'φN_{n}' && Math.abs(s.value - rebar.capacity) < 1e-6), name); assert.ok(lines.some(k => k.kind === 'text' && /the check uses the bars/.test(k.value)), name) }
    else if (r.checks.some(k => k.id === 'breakout')) assert.ok(steps.some(s => s.label === 'φN_{cbg}'), name)
    for (const k of r.checks.filter(q => /^shearTies/.test(q.id))) { assert.ok(steps.some(s => s.label === 'φV_{n}' && Math.abs(s.value - k.capacity) < 1e-6), `${name} ${k.id}`); assert.ok(steps.some(s => s.label === 'T_{r}' && Math.abs(s.value - k.demand) < 1e-6), `${name} ${k.id}`); assert.ok(steps.some(s => s.label === 'φV_{cbg}' && Math.abs(s.value - numbers(r, k.id, 'φV_{cbg}')) < 1e-6)) }
    const used = lines.filter(k => k.kind === 'text' && /uses the ties( and top legs)?,/.test(k.value)).length; assert.equal(used, r.checks.filter(k => /^shearTies/.test(k.id)).length, name)
  }
})
test('no explanation without bars; English has no Vietnamese', () => {
  assert.equal(explain(make({ 'cage.on': false })).lines, null)
  const english = lines => JSON.stringify(lines, (_, v) => (Array.isArray(v) && v.length === 2 && v.every(t => typeof t === 'string') ? v[1] : v)) // [vi, en]
  for (const set of Object.values(SETS)) assert.doesNotMatch(english(explain(make(set)).lines), /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i)
})
test('the advice works when it is followed: the bar then counts for the anchor', () => {
  let tried = 0
  for (const [name, set] of Object.entries({ ...SETS, wide: { 'conc.N': 1000, 'conc.B': 1000 }, low: { 'conc.N': 1000, 'conc.B': 1000, 'conc.h': 600 }, thick: { 'cage.db': 25, 'plate.bolts': 8, 'column.d': 500, 'plate.N': 620, 'conc.N': 800 } })) {
    const { lines } = explain(make(set)); const tip = lines.find(k => k.hef); if (!tip) continue
    const served = f => { const i = toInput(simpleBase, f); const b = anchorBars(i, rodGrid(i).rods); return b.pairs[0].filter((_, k) => b.usable.some(p => p[k].ok)).length }
    const before = make(set); const after = make({ ...set, 'rod.hef': tip.hef, 'conc.h': tip.h }); assert.ok(tip.h >= tip.hef + 50, name); assert.ok(served(after) > served(before), name); tried++
  }
  assert.ok(tried >= 3, `${tried}`)
})
