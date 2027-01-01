import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import vm from 'node:vm'
import * as report from '../public/sap-steel-report.mjs'
import * as bridge from '../public/sap-component-bridge.mjs'
import * as strengthIH from '../public/aisc360-10-verified-hi.mjs'
import * as sectionIH from '../public/hi-section-properties-core.mjs'
import { designActions } from '../public/hi-design-steps.mjs'
import * as handoff from '../../../engineering/structural_engine/sap2000_v2/design_handoff.mjs'
import { classifyFrames, directionOf, roleOfName } from '../src/sap/roles.js'
import { endContext, kindText } from '../src/sap/joints.js'
import { shiftPicker } from '../src/sap/shift-pick.js'
import { defaultPositions, designMember, parsePositions, positionMarks, prepareMembers, rowsAt, segmentLayout } from '../src/sap/design.js'
import { stationBlock } from '../src/sap/ih-design.js'
import { CONNECTIONS, checkForm, endData, fillForm, judge, refreshForm, sectionAt, sizeForm } from '../src/sap/fit.js'
import { blockedReason, codesOf } from '../src/sap/combos.js'
import { SapClientError, connectClient, readForces, readSelection, sortSelection } from '../src/sap/client.js'

// The synthetic portal: columns 1 and 2, rafters 3 and 4, parapet 5, canopy 6, box column 7, brace 8.
const portal = JSON.parse(fs.readFileSync(new URL('fixtures/sap-portal.json', import.meta.url)))
const root = new URL('../', import.meta.url).pathname
const { outputFiles } = await createRequire(import.meta.url)('esbuild').build({ stdin: { contents: "export {calculateHss} from '../../standards/aisc360-10-hss';export {calculateOpen} from '../../standards/aisc360-10-open'", resolveDir: root, loader: 'ts' }, bundle: true, nodePaths: [`${root}node_modules`], format: 'esm', platform: 'node', write: false })
const strength = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)
const sandbox = { window: {} }; vm.runInNewContext(fs.readFileSync(new URL('../public/aisc360-10-resistance.js', import.meta.url), 'utf8'), sandbox)
vm.runInThisContext(fs.readFileSync(new URL('../public/ih-sap-station.js', import.meta.url), 'utf8')); const block = stationBlock(globalThis.IhSapStation); const layout = job => segmentLayout(job, block)
const engines = { block, layout, ...strength, ih: { ...report, ...bridge, ...strengthIH, ...sectionIH, designActions }, factors: sandbox.window.Aisc36010Resistance ?? sandbox.Aisc36010Resistance }
const all = classifyFrames(portal.inventory)
const contexts = Object.fromEntries(all.flatMap(f => ['I', 'J'].map(e => [f.frame + e, endContext(f, e, all, portal.inventory.points[e === 'I' ? f.point_i : f.point_j].restraint)])))
const itemsFor = (method, extra = {}) => prepareMembers({ snapshot: portal.snapshot, dataset: { ...portal.forces, rows: portal.forces.rows.filter(r => r.output_case.startsWith(method)) }, list: { all, selected: all.map(f => f.frame) }, handoff, method, ...extra })
const design = (item, method, extra = {}) => designMember(item, { engines, method, positions: defaultPositions(), bases: {}, snapshot: portal.snapshot, ...extra })

test('names give the member type and the axis direction is checked', () => {
  for (const [name, role] of [['SC1', 'column'], ['C-2', 'column'], ['R1', 'rafter'], ['RF 300', 'rafter'], ['PA1', 'parapet'], ['CN2', 'canopy'], ['CAN1', 'canopy'], ['CANOPY1', 'canopy'], ['CHS114', null], ['RHS200', null], ['BR1', null], ['12', null]]) assert.equal(roleOfName(name), role, name)
  assert.equal(roleOfName('KC1', { column: 'KC', rafter: '', parapet: '', canopy: '' }), 'column')
  assert.deepEqual(all.map(f => f.role), ['column', 'column', 'rafter', 'rafter', 'parapet', 'canopy', 'column', 'other']); assert.ok(all.every(f => f.direction === 'OK'))
  assert.equal(directionOf('column', [0, 0, 8], [0, 0, 0]), 'REVERSED'); assert.equal(directionOf('rafter', [0, 0, 8], [12, 0, 9]), 'REVERSED'); assert.equal(directionOf('rafter', [0, 0, 8], [12, 0, 8]), 'LEVEL'); assert.equal(directionOf('column', [0, 0, 8], [12, 0, 8]), 'SHAPE')
})
test('positions: fractions, metres and unreadable text', () => {
  assert.deepEqual(parsePositions('0.25L; 3,2', 8), [2, 3.2]); assert.deepEqual(parsePositions('', 8), []); assert.equal(parsePositions('9', 8), null); assert.equal(parsePositions('abc', 8), null)
})
test('positions: end offsets', () => {
  const faces = { i: 0.3, j: 0.5, end: 7.5, clear: 7.2 }; const all = { start: true, offsetI: true, offsetJ: true, end: true }
  assert.deepEqual(positionMarks(all, 8, faces, { I: true }), [['start', 0], ['offsetI', 0.3], ['offsetJ', 7.5]], 'a base keeps its joint and its face')
  assert.deepEqual(positionMarks({ offsetJ: true }, 8, faces), [['offsetJ', 7.5]]); assert.deepEqual(positionMarks({ offsetI: true }, 8, null), [['offsetI', 0]])
  assert.deepEqual(positionMarks(all, 8, null), [['start', 0], ['end', 8]], 'without offsets each end is listed once')
  const item = itemsFor('LRFD').find(i => i.frame === '3'); const f = item.ends.faces; const rows = rowsAt(item, positionMarks({ offsetI: true, offsetJ: true }, item.length_m, f))
  assert.deepEqual([...new Set(rows.map(r => r.mark))], ['offsetI', 'offsetJ']); assert.ok(rows.every(r => r.concurrency !== 'missing' && (Math.abs(r.station_m - f.i) < 1e-6 || Math.abs(r.station_m - f.end) < 1e-6)))
})
test('Shift ticks the rows between two clicks', () => {
  const pick = shiftPicker(); const keys = ['a', 'b', 'c', 'd', 'e']
  assert.deepEqual(pick(keys, 'b', true), ['b'], 'nothing clicked before'); assert.deepEqual(pick(keys, 'd', true), ['b', 'c', 'd']); assert.deepEqual(pick(keys, 'a', true), ['a', 'b', 'c', 'd']); assert.deepEqual(pick(keys, 'e', false), ['e'])
  assert.deepEqual(pick(['a', 'b'], 'a', true), ['a'], 'the last row is filtered out')
  pick(keys, 'b', false); assert.deepEqual(pick(['a', 'c', 'd', 'e'], 'd', true), ['c', 'd'], 'the last row left the list by its own click')
  pick(keys, 'd', false); assert.deepEqual(pick(['a', 'b', 'c', 'e'], 'b', true), ['b', 'c'])
})
test('every member calls the calculator of its own section', () => {
  assert.deepEqual(Object.fromEntries(itemsFor('LRFD').map(i => [i.frame, i.shape.family])), { 1: 'i', 2: 'i', 3: 'i', 4: 'i', 5: 'i', 6: 'tee', 7: 'shs_rhs', 8: 'chs' })
})
test('the governing case is the worst of the chosen combinations', async () => {
  for (const method of ['LRFD', 'ASD']) for (const item of itemsFor(method)) {
    const r = await design(item, method); assert.ok(r.governing.ratio > 0, item.frame); assert.equal(r.governing.ratio, Math.max(...r.combos.map(c => c.ratio)), item.frame); assert.ok(r.combos.every(c => c.name.startsWith(method)))
    for (const c of r.combos) { const one = await design({ ...item, rows: item.rows.filter(x => x.output_case === c.name), cases: item.cases.filter(x => x.output_case === c.name) }, method); assert.ok(Math.abs(one.governing.ratio - c.ratio) < 1e-9, `${item.frame} ${c.name}`) }
    if (r.reference) assert.notEqual(r.status, 'PASS', 'a tapered member is never reported as fully checked')
  }
})
test('box column in compression: hand calculation to AISC 360-10 E3', async () => {
  const item = itemsFor('ASD').find(i => i.frame === '7'); const r = await design(item, 'ASD'); assert.equal(r.governing.check, 'Pc')
  const d = r.detail.input; const t = 0.93 * d.tn; const { height: h, width: b } = d
  // Rounded corners: outer radius 2t, inner radius t.
  const A = h * b - (h - 2 * t) * (b - 2 * t) - (4 - Math.PI) * ((2 * t) ** 2 - t ** 2)
  const I = (h ** 3 * b - (h - 2 * t) ** 3 * (b - 2 * t)) / 12; const r0 = Math.sqrt(I / A); const Fe = Math.PI ** 2 * 200000 / (item.lengths.Lx.value * 1000 / r0) ** 2
  const F = d.fy / Fe <= 2.25 ? 0.658 ** (d.fy / Fe) * d.fy : 0.877 * Fe
  const hand = Math.abs(r.governing.row.forces.P) * 1000 / (F * A / 1.67); assert.ok(Math.abs(hand - r.governing.ratio) / hand < 0.03, `${hand} against ${r.governing.ratio}`)
})
test('own and member type lengths replace the automatic ones', () => {
  const [a] = itemsFor('LRFD'); const [b] = itemsFor('LRFD', { lengths: { column: { Lb: 2 } }, own: { 1: { Ly: 3 } } })
  assert.equal(a.lengths.Lb.value, 8); assert.equal(b.lengths.Lb.value, 2); assert.equal(b.lengths.Ly.value, 3); assert.equal(b.lengths.Lz.value, 3)
})
const items = itemsFor('LRFD')
const end = (frame, e) => endData(items.find(i => i.frame === frame), e, contexts[frame + e], portal.snapshot, layout)
const at = o => { const item = items.find(i => i.frame === o.frame); return o.at === 'span' ? { item, end: 'span', station: o.x, rows: rowsAt(item, [['end', o.x]]).filter(r => Number.isFinite(r.forces?.P)), section: sectionAt(item, o.x, portal.snapshot, layout) } : end(o.frame, o.at) }
const suits = (frame, e) => CONNECTIONS.filter(c => judge(c.id, end(frame, e), contexts[frame + e], at).ok).map(c => c.id)
test('only suitable connection calculators are accepted at each end', () => {
  assert.deepEqual(suits('1', 'I'), ['headed_anchor', 'hooked_anchor', 'expansion_anchor', 'moment_base', 'shear_lug'])
  const knee = suits('1', 'J'); for (const id of ['extended_end_plate', 'bolted_flange_plate', 'welded_flange_plate', 'direct_welded_moment']) assert.ok(knee.includes(id), id); assert.ok(!knee.some(id => /base|anchor|lug|tab/.test(id)))
  assert.ok(suits('3', 'I').some(id => /splice/.test(id))); assert.ok(suits('8', 'J').concat(suits('8', 'I')).includes('hss_slotted_gusset')); assert.deepEqual(suits('6', 'I'), [])
  for (const f of all) for (const e of ['I', 'J']) for (const c of CONNECTIONS) { const v = judge(c.id, end(f.frame, e), contexts[f.frame + e], at); if (!v.ok) assert.ok(v.reason[0] && v.reason[1], `${f.frame}${e} ${c.id}`) }
  assert.ok(Object.values(contexts).every(c => c.kinds.every(k => kindText[k.kind]?.length === 2)))
})
test('a connection takes the end forces, keeps the user sizes and passes after sizing', () => {
  const data = end('1', 'J'); const fit = judge('direct_welded_moment', data, contexts['1J'], at); const first = fillForm('direct_welded_moment', data, fit, 'LRFD'); const sized = sizeForm('direct_welded_moment', first); const done = checkForm('direct_welded_moment', sized)
  assert.equal(done.status, 'COMPUTED'); assert.ok(done.ratio > 0 && done.ratio <= 1); assert.equal(first.method, 'LRFD'); assert.equal(first.cases.length, 3)
  const again = refreshForm(sized, first); assert.deepEqual(again.cases, first.cases); assert.deepEqual(checkForm('direct_welded_moment', again), done)
})
test('combinations: envelope, method, code pair and wind period', () => {
  const list = portal.combinations.data; const of = name => list.find(c => c.name === name); const ask = (name, extra = {}) => blockedReason(of(name), { confirmed: {}, method: 'LRFD', wind: '', code: '7-10', ...extra })
  assert.equal(ask('LRFD1'), null); assert.ok(ask('ENV')); assert.ok(ask('ASD1')); assert.ok(ask('LRFD3')); assert.equal(ask('LRFD3', { wind: '700' }), null); assert.ok(codesOf(list, {}, 'LRFD').includes('7-10'))
  assert.equal(ask('ASD1', { confirmed: { ASD1: { method: 'LRFD', fingerprint: of('ASD1').fingerprint } } }), null); assert.ok(ask('ASD1', { confirmed: { ASD1: { method: 'LRFD', fingerprint: 'old' } } }), 'a changed definition cancels the confirmation')
})
test('selection from the SAP2000 window', async () => {
  const model = { model: 'a.sdb' }; const fail = message => async () => { throw new SapClientError('SAP', message) }
  assert.deepEqual(await readSelection(async () => ({ model: 'a.sdb', frames: ['3', '1'] }), model), ['3', '1'])
  assert.deepEqual(await readSelection(fail('SAP2000_API_CALL: Select.GetSelected() failed (return code 1)'), model), [])
  await assert.rejects(readSelection(async () => ({ model: 'b.sdb', frames: [] }), model), e => e.code === 'MODEL_CHANGED'); await assert.rejects(readSelection(fail('SAP2000_MODEL_CHANGED: x'), model), e => e.code === 'MODEL_CHANGED'); await assert.rejects(readSelection(fail('SAP2000_ATTACH'), model), e => e.code === 'SAP')
  assert.deepEqual(sortSelection(['1', '9', 'new'], all, [{ frame: '9' }]), { found: ['1'], left: ['9'], unknown: ['new'] })
})
test('connector client: clear error kinds and unique force records', async () => {
  const answer = (status, body) => connectClient('t', { fetcher: async () => ({ ok: status < 400, status, json: async () => body }) })
  for (const [api, code] of [[answer(401, { detail: 'x' }), 'TOKEN'], [answer(404, { detail: 'Not Found' }), 'OLD_KIT'], [connectClient('t', { fetcher: async () => { throw TypeError('failed') } }), 'OFFLINE']]) await assert.rejects(api('/frames'), e => e instanceof SapClientError && e.code === code)
  const api = async (path, { frames }) => ({ ...portal.forces, frames, rows: portal.forces.rows.filter(r => frames.includes(r.frame)) })
  const all30 = Array.from({ length: 3 }, (_, i) => String(i + 1)); const got = await readForces(api, portal.model, all30, ['LRFD1'], () => {}); assert.equal(new Set(got.rows.map(r => r.record_id)).size, got.rows.length)
})
