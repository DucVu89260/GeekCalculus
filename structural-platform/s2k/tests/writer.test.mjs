import assert from 'node:assert/strict'
import test from 'node:test'
import { buildPatterns } from '../patterns.mjs'
import { generate } from '../combos.mjs'
import { checkMaterial, checkSection, fromLibrary, parseDesignation, parseSections, section, steelMaterial, concreteMaterial } from '../properties.mjs'
import { checkModel, writeS2k } from '../writer.mjs'

const read = text => { const out = {}; let now; for (const l of text.split('\r\n')) { const t = /^TABLE:  "(.*)"$/.exec(l); if (t) { now = out[t[1]] = [] } else if (l.startsWith('   ')) now.push(Object.fromEntries([...l.matchAll(/(\w+)=("([^"]*)"|\S+)/g)].map(m => [m[1], m[3] ?? m[2]]))) } return out }
const materials = [steelMaterial('Q355B-t16', 355, 470), concreteMaterial('C25', 25)]
const sections = [section('I', [400, 200, 8, 12], 'Q355B-t16'), section('RHS', [200, 100, 6], 'Q355B-t16'), section('CHS', [168.3, 6], 'Q355B-t16'), section('ROD', [20], 'Q355B-t16'), section('L', [75, 75, 6], 'Q355B-t16'), section('2L', [75, 75, 6, 10], 'Q355B-t16')]
const patterns = buildPatterns({ wind: 1, windY: false, cranes: 1 }); const { combos } = generate(patterns, { methods: ['LRFD', 'ASD'] }); const model = { patterns, combos, materials, sections }

test('values against the file SAP2000 26.2.0 wrote for the same sections and materials', () => {
  assert.deepEqual(checkModel(model), []); const t = read(writeS2k(model)); const S = Object.fromEntries(t['FRAME SECTION PROPERTIES 01 - GENERAL'].map(r => [r.SectionName, r]))
  const has = (name, want) => { for (const [k, v] of Object.entries(want)) assert.equal(S[name][k], v, `${name} ${k}`) }
  has('I400x200x8x12', { Shape: 'I/Wide Flange', t3: '0.4', t2: '0.2', tf: '0.012', tw: '0.008', t2b: '0.2', tfb: '0.012' }); has('RHS200x100x6', { Shape: 'Box/Tube', t3: '0.2', t2: '0.1', tf: '0.006', tw: '0.006' })
  has('CHS168.3x6', { Shape: 'Pipe', t3: '0.1683', tw: '0.006' }); has('D20', { Shape: 'Circle', t3: '0.02' }); has('L75x75x6', { Shape: 'Angle', t3: '0.075', t2: '0.075' }); has('2L75x75x6x10', { Shape: 'Double Angle', t3: '0.075', t2: '0.16', SngAngWid: '0.075', dis: '0.01' })
  assert.equal(t['MATERIAL PROPERTIES 03A - STEEL DATA'][0].Fy, '355000'); assert.equal(t['MATERIAL PROPERTIES 03A - STEEL DATA'][0].EffFy, '390500'); assert.equal(t['MATERIAL PROPERTIES 02 - BASIC MECHANICAL PROPERTIES'][0].UnitMass, '7.85'); assert.equal(t['MATERIAL PROPERTIES 02 - BASIC MECHANICAL PROPERTIES'][0].E1, '200000000')
  assert.equal(t['PROGRAM CONTROL'][0].SteelCode, 'AISC 360-10'); assert.equal(read(writeS2k(model, { edition: '7-22' }))['PROGRAM CONTROL'][0].SteelCode, 'AISC 360-22')
  const provision = (edition, design) => read(writeS2k(model, { edition, design }))[`PREFERENCES - STEEL DESIGN - AISC 360-${edition.slice(2)}`]; assert.equal(provision('7-10', 'LRFD')[0].Provision, 'LRFD'); assert.equal(provision('7-22', 'ASD')[0].Provision, 'ASD'); assert.equal(provision('7-16', ''), undefined)
  assert.deepEqual(t['LOAD PATTERN DEFINITIONS'].filter(r => r.SelfWtMult !== '0').map(r => r.LoadPat), ['D']); assert.equal(t['LOAD PATTERN DEFINITIONS'].find(r => r.LoadPat === 'WX1+').AutoLoad, 'None')
})
test('combinations: every term refers to a case, only one method goes to the steel design', () => {
  const t = read(writeS2k(model, { envelope: true })); const rows = t['COMBINATION DEFINITIONS']; const cases = new Set(t['LOAD CASE DEFINITIONS'].map(r => r.Case)); const names = new Set(combos.map(c => c.name))
  assert.ok(rows.every(r => cases.has(r.CaseName) || (r.ComboName.startsWith('ENV-') && names.has(r.CaseName)))); const design = rows.filter(r => r.SteelDesign === 'Strength').map(r => r.ComboName)
  assert.deepEqual(design, combos.filter(c => c.method === 'LRFD').map(c => c.name)); assert.equal(rows.filter(r => r.ComboName === '1.2D+1.2RDL+1.2COL+0.5LR+1WX1+').map(r => r.ScaleFactor).join(), '1.2,1.2,1.2,0.5,1'); assert.ok(rows.some(r => r.ComboName === 'ENV-ASD' && r.ComboType === 'Envelope'))
})
test('problems are found before writing', () => {
  const bad = checkModel({ patterns: [...patterns, { ...patterns[0], name: 'd' }], combos: [{ name: 'D', type: 'LinearAdditive', terms: [{ loadCaseName: 'X', factor: 1 }] }, { name: 'Tổ hợp', type: 'LinearAdditive', terms: [] }], materials, sections: [{ ...sections[0], material: 'none' }] }).map(p => `${p.where}:${p.code}`)
  for (const k of ['pattern:DUPLICATE', 'combo:CLASH', 'combo:TERM', 'combo:NAME', 'combo:EMPTY', 'section:material']) assert.ok(bad.includes(k), k)
  assert.deepEqual(checkSection(section('I', [20, 200, 8, 12])), ['tf']); assert.deepEqual(checkSection(section('CHS', [10, 6])), ['t']); assert.deepEqual(checkMaterial(steelMaterial('A', 355, 300)), ['Fu'])
})
test('sections from Excel', () => {
  const pairs = { 'H400x200x8x13': ['I', [400, 200, 8, 13]], 'I 400×200×8×12': ['I', [400, 200, 8, 12]], 'SHS100x4': ['RHS', [100, 100, 4]], 'CHS168,3x6': ['CHS', [168.3, 6]], 'L75x6': ['L', [75, 75, 6]], '2L75x75x6x10': ['2L', [75, 75, 6, 10]], '2L75x6/10': ['2L', [75, 75, 6, 10]], D20: ['ROD', [20]] }
  for (const [text, [shape, values]] of Object.entries(pairs)) assert.deepEqual(parseDesignation(text), { shape, values }, text)
  for (const text of ['', 'SC1', 'H400x200', 'Q355', 'D', 'L75']) assert.equal(parseDesignation(text), null, text)
  const r = parseSections('SC1\tH400x200x8x13\tq355b-t16\nRHS200x100x6\n\nkhông rõ\tabc', materials, 'C25'); assert.deepEqual(r.sections.map(s => [s.name, s.material]), [['SC1', 'Q355B-t16'], ['RHS200x100x6', 'C25']]); assert.deepEqual(r.rejected, [{ line: 4, text: 'không rõ\tabc' }])
})
test('library rows', () => {
  const m = fromLibrary({ category: 'steel', code: 'jis_ss400_t16', grade: 'JIS SS400', name_en: 'x', properties: { elastic_modulus: 200000, poisson_ratio: 0.3, density: 7850, thermal_expansion: 1.2e-5, yield_strength: 245, ultimate_strength: 400, thickness_max: 16 } }); assert.equal(m.name, 'SS400-t16'); assert.equal(m.Fy, 245); assert.deepEqual(checkMaterial(m), [])
})
