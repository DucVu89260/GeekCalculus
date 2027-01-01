// The SAP2000 read kept with a project item: cut down, opened again, used by the connection calculators and printed.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import * as report from '../public/sap-steel-report.mjs'
import * as bridge from '../public/sap-component-bridge.mjs'
import * as strengthIH from '../public/aisc360-10-verified-hi.mjs'
import * as sectionIH from '../public/hi-section-properties-core.mjs'
import { designActions } from '../public/hi-design-steps.mjs'
import { buildAiscReport } from '../public/hi-aisc-report.mjs'
import * as handoff from '../../../engineering/structural_engine/sap2000_v2/design_handoff.mjs'
import { CALCULATORS } from '../../../steel-connections/modules/index.mjs'
import { defaults } from '../../../steel-connections/modules/base.mjs'
import { classifyFrames } from '../src/sap/roles.js'
import { stationBlock } from '../src/sap/ih-design.js'
import { defaultPositions, designMember, prepareMembers, segmentLayout } from '../src/sap/design.js'
import { buildCases } from '../src/sap/member-forces.js'
import { bookOfRead, compactRead, expandRead, pack, unpack } from '../src/sap/item-read.js'
import { buildSapReport, workedMembers } from '../src/sap/item-report.js'
import { linear } from '../src/sap/linear-math.js'
import { documentsOf, safeDocument } from '../src/projects/documents.js'
import { modelBasis } from '../src/projects/item-basis.js'
import { differences } from '../src/projects/wind-input.js'

const portal = JSON.parse(fs.readFileSync(new URL('fixtures/sap-portal.json', import.meta.url)))
const sandbox = { window: {} }; vm.runInNewContext(fs.readFileSync(new URL('../public/aisc360-10-resistance.js', import.meta.url), 'utf8'), sandbox)
vm.runInThisContext(fs.readFileSync(new URL('../public/ih-sap-station.js', import.meta.url), 'utf8')); const block = stationBlock(globalThis.IhSapStation)
const engines = { block, layout: job => segmentLayout(job, block), ih: { ...report, ...bridge, ...strengthIH, ...sectionIH, designActions }, factors: sandbox.window.Aisc36010Resistance ?? sandbox.Aisc36010Resistance }

const wanted = ['1', '3']; const snapshot = { ...portal.snapshot, members: portal.snapshot.members.filter(m => wanted.includes(m.frame)) }
const working = { format: 'geekcalculus-sap2000-workspace', version: 1, model: { ...portal.model, filename: 'Portal.sdb' }, inventory: portal.inventory, combinations: portal.combinations, snapshot, dataset: { ...portal.forces, rows: portal.forces.rows.filter(r => wanted.includes(r.frame)) }, combos: ['LRFD1', 'LRFD2', 'ASD1'],
  settings: { prefixes: { column: 'SC, C', rafter: 'R, RF', parapet: 'PA', canopy: 'CN, CAN' }, manual: { 1: 'column', 8: 'other' }, chosen: { 1: true, 8: true }, picked: { LRFD1: true, LRFD2: true }, own: {}, confirmed: {}, method: 'LRFD' }, links: [] }
const stored = JSON.parse(JSON.stringify(compactRead(working)))

test('only the read members and the chosen combinations are kept, and the force rows come back unchanged', () => {
  const before = JSON.stringify(working); const back = expandRead(stored)
  assert.deepEqual(back.dataset.rows, working.dataset.rows.filter(r => ['LRFD1', 'LRFD2'].includes(r.output_case))); assert.ok(back.dataset.rows.length > 0)
  assert.deepEqual(back.inventory.frames.map(f => f.frame), wanted); assert.deepEqual(back.combinations.data.map(c => c.name), ['LRFD1', 'LRFD2']); assert.deepEqual([back.settings.manual, back.settings.chosen], [{ 1: 'column' }, { 1: true }])
  assert.equal(JSON.stringify(working), before, 'the page data are not touched'); assert.ok(!JSON.stringify(stored).includes('Fixtures'), 'the folder of the model is not stored'); assert.equal(back.model.model, 'Portal.sdb'); assert.equal(back.snapshot.model, 'Portal.sdb')
  assert.ok(JSON.stringify(stored.rows).length < JSON.stringify(back.dataset.rows).length / 3); assert.equal(expandRead({ working: {} }), null)
  const odd = [{ a: 1, b: { c: null } }, { a: 2, b: { c: null } }]; assert.deepEqual(unpack(pack(odd)), odd); assert.deepEqual(unpack(pack([])), [])
})
test('the stored read gives the same member result as the live one', async () => {
  const run = async f => { const all = classifyFrames(f.inventory); const items = prepareMembers({ snapshot: f.snapshot, dataset: { ...f.dataset, rows: f.dataset.rows.filter(r => r.output_case.startsWith('LRFD') && r.output_case !== 'LRFD3') }, list: { all, selected: wanted }, handoff, method: 'LRFD' }); return Promise.all(items.map(i => designMember(i, { engines, method: 'LRFD', positions: defaultPositions(), bases: {}, snapshot: f.snapshot }))) }
  const live = await run(working); const again = await run(expandRead(stored)); assert.deepEqual(again.map(r => [r.frame, r.status, r.governing.ratio, r.governing.row.output_case]), live.map(r => [r.frame, r.status, r.governing.ratio, r.governing.row.output_case]))
})
test('a connection calculator takes its forces from the stored read', () => {
  const book = bookOfRead(stored, 'Portal.sdb (1)'); assert.deepEqual(book.frames.map(f => [f.frame, f.role, f.direction]), [['1', 'column', 'OK'], ['3', 'rafter', 'OK']])
  const r = buildCases(CALCULATORS.moment_base, [book.frames[0]], { start: true, end: false, custom: '' }, ['LRFD1']); const raw = working.dataset.rows.find(k => k.frame === '1' && k.output_case === 'LRFD1' && k.station === 0)
  assert.deepEqual([r.cases[0].N, r.cases[0].V, r.cases[0].M], [raw.P, raw.V2, raw.M3]); assert.equal(r.missing.length, 0)
})
test('formulas of the I/H report as text', () => {
  assert.equal(linear('\\frac{b_f*d^3-(b_f-t_w)*h^3}{12}'.replaceAll('*', '\\,')), '(b_{f} d^{3} − (b_{f} − t_{w}) h^{3}) / 12'); assert.equal(linear('\\sqrt{\\frac{E}{F_y}}'), '√(E / F_{y})'); assert.equal(linear('\\phi\\,M_{nx,LTB} \\le 1'), 'φ M_{nx,LTB} ≤ 1'); assert.equal(linear('(−3.5)\\times 10^{-4}'), '(−3.5) × 10^{−4}')
})
test('the report lists every member and works out the governing one of each section, in both languages', async () => {
  const all = classifyFrames(portal.inventory); const items = prepareMembers({ snapshot: portal.snapshot, dataset: { ...portal.forces, rows: portal.forces.rows.filter(r => r.output_case.startsWith('LRFD')) }, list: { all, selected: ['1', '2', '3'] }, handoff, method: 'LRFD' })
  const members = []; for (const i of items) members.push({ frame: i.frame, role: i.role, section: i.section, length_m: i.length_m, result: await designMember(i, { engines, method: 'LRFD', positions: defaultPositions(), bases: {}, snapshot: portal.snapshot }) })
  const worked = workedMembers(members); assert.equal(worked.length, 2); const geometry = new Map(); for (const k of worked) geometry.set(k.frame, (await sectionIH.calculateHISectionProperties(k.result.detail.packet.input.section, {})).canonical)
  const source = { model: 'Portal.sdb', readAt: '2026-12-31T17:34:17Z', method: 'LRFD', code: '7-10', wind: '700', combos: portal.combinations.data.filter(c => c.name.startsWith('LRFD')), members, links: [{ id: 'moment_base', frame: '1', end: 'I', form: defaults(CALCULATORS.moment_base), result: { status: 'COMPUTED', ratio: 0.5, verdict: 'PASS', check: ['Uốn', 'Bending'], clause: 'J8' } }], geometry }
  const d = documentsOf(buildSapReport, source); for (const k of ['vi', 'en']) { const safe = safeDocument(d[k]); assert.equal(safe.blocks.length, d[k].blocks.length); assert.ok(!/undefined|NaN|\\[a-z]|⟦/.test(JSON.stringify(safe).replaceAll('\\"', ''))) }
  assert.ok(!/[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(JSON.stringify(d.en)))
  if (process.env.SHOW) for (const l of d.vi.blocks.find(b => b.heading.startsWith('Thanh ')).lines) console.log(l.kind === 'calc' ? [l.label, l.formula, l.numbers, l.value, l.clause].join(' | ') : l.kind === 'table' ? JSON.stringify(l.rows) : l.value)
  const joint = d.en.blocks.find(b => b.heading.startsWith('Connection 1-I')); assert.ok(joint.lines.filter(l => l.kind === 'calc').length > 10)
  // Every value and ratio of the I/H report is in the stored one.
  const one = worked[0]; const own = buildAiscReport({ input: { ...one.result.detail.packet.input, method: 'LRFD' }, result: one.result.detail.result, section: geometry.get(one.frame), lang: 'en' }); const rows = own.sections.flatMap(s => s.rows ?? []).filter(r => ['calc', 'dc'].includes(r.kind)); const printed = d.en.blocks.find(b => b.heading.startsWith(`Frame ${one.frame} `)).lines.filter(l => l.kind === 'calc')
  assert.deepEqual(printed.map(l => [l.label, l.clause]), rows.map(r => [r.name, r.clause === '—' ? '' : r.clause ?? ''])); assert.ok(rows.length > 20); assert.equal(Math.max(...printed.map(l => l.ratio ?? 0)).toFixed(6), one.result.governing.ratio.toFixed(6))
})
test('a change of sizes, loads or wind asks for a new read; a name does not', () => {
  const item = { D: 60, W: 30, D_lines: [{ name: 'Tôn', by: 'q', q: 0.1 }], note: 'a' }; const wind = n => [{ kind: 'wind', slot: 'mwfrs', revision: n }]; const now = modelBasis({}, item, wind(1)); const changed = (i, r = wind(1)) => differences(JSON.parse(JSON.stringify(now)), modelBasis({}, i, r)).map(k => k.key)
  assert.deepEqual(changed({ ...item, note: 'b' }), []); assert.deepEqual(changed({ ...item, W: 31 }), ['W']); assert.deepEqual(changed({ ...item, D_lines: [{ name: 'Tôn', by: 'q', q: 0.12 }] }), ['D_lines']); assert.deepEqual(changed(item, wind(2)), ['wind']); assert.deepEqual(changed(item, []), ['wind'])
})
