// SAP2000 Excel export to load cases of the connection calculators. The workbook is made up here; no project data.
import test from 'node:test'
import assert from 'node:assert/strict'
import { deflateRawSync } from 'node:zlib'
import { CALCULATORS } from '../../../steel-connections/modules/index.mjs'
import { compute, defaults } from '../../../steel-connections/modules/base.mjs'
import { readForceBook } from '../src/sap/excel-forces.js'
import { joinBooks, roleOfFile } from '../src/sap/force-book.js'
import { buildCases, takesOneFrame, usualEnds } from '../src/sap/member-forces.js'

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
const letter = i => String.fromCharCode(65 + i)
function zip(files) { // no checksum: the reader does not use it
  const parts = []; const directory = []; let at = 0
  for (const [name, text] of Object.entries(files)) {
    const body = deflateRawSync(Buffer.from(text)); const n = Buffer.from(name)
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt32LE(body.length, 18); local.writeUInt32LE(Buffer.byteLength(text), 22); local.writeUInt16LE(n.length, 26)
    const entry = Buffer.alloc(46); entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(8, 10); entry.writeUInt32LE(body.length, 20); entry.writeUInt32LE(Buffer.byteLength(text), 24); entry.writeUInt16LE(n.length, 28); entry.writeUInt32LE(at, 42)
    parts.push(local, n, body); directory.push(entry, n); at += 30 + n.length + body.length
  }
  const size = directory.reduce((s, b) => s + b.length, 0); const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(directory.length / 2, 10); end.writeUInt32LE(size, 12); end.writeUInt32LE(at, 16)
  return Buffer.concat([...parts, ...directory, end])
}
function workbook(sheets) {
  const strings = []; const cell = (v, r, c) => { if (v === null) return ''; if (typeof v === 'number') return `<c r="${letter(c)}${r}"><v>${v}</v></c>`; let i = strings.indexOf(v); if (i < 0) i = strings.push(v) - 1; return `<c r="${letter(c)}${r}" t="s"><v>${i}</v></c>` }
  const files = {}
  sheets.forEach(([title, ...rows], k) => { files[`xl/worksheets/sheet${k + 1}.xml`] = `<worksheet><sheetData>${[[`TABLE:  ${title}`], ...rows].map((row, i) => `<row r="${i + 1}">${row.map((v, c) => cell(v, i + 1, c)).join('')}</row>`).join('')}</sheetData></worksheet>` })
  files['xl/sharedStrings.xml'] = `<sst>${strings.map(s => `<si><t>${esc(s)}</t></si>`).join('')}</sst>`
  files['xl/workbook.xml'] = `<workbook><sheets>${sheets.map(([t], k) => `<sheet name="${esc(t).slice(0, 31)}" sheetId="${k + 1}" r:id="rId${k + 1}"/>`).join('')}</sheets></workbook>`
  files['xl/_rels/workbook.xml.rels'] = `<Relationships>${sheets.map((_, k) => `<Relationship Id="rId${k + 1}" Target="worksheets/sheet${k + 1}.xml"/>`).join('')}</Relationships>`
  return new File([zip(files)], 'forces.xlsx')
}
const HEAD = ['Frame', 'Station', 'OutputCase', 'CaseType', 'StepType', 'P', 'V2', 'V3', 'T', 'M2', 'M3', 'FrameElem', 'ElemStation']
const UNITS = ['Text', 'm', 'Text', 'Text', 'Text', 'KN', 'KN', 'KN', 'KN-m', 'KN-m', 'KN-m', 'Text', 'm']
const row = (frame, x, combo, P, V, M, { step = null, type = 'Combination', elem = `${frame}-1`, from = 0, M2 = 0 } = {}) => [frame, x, combo, type, step, P, V, 0, 0, M2, M, elem, x - from]
// Column 1 (offset 0.5 at J), rafter 2 (offset 0.5 at J), canopy 3 (offset 0.25 at I), and column 4 drawn downwards.
const ROWS = [
  row('1', 4.5, 'U1 & wind', -95, -20, 90), row('1', 0, 'U1 & wind', -100, -20, 0), row('1', 3, 'U1 & wind', -97, -20, 60), row('1', 3, 'U1 & wind', -80, -20, 62, { elem: '1-2', from: 3 }),
  row('1', 0, 'ENV', -120, 5, 9, { step: 'Max' }), row('1', 0, 'ENV', -10, -5, -9, { step: 'Min' }), row('1', 0, 'DEAD', -50, -1, 0, { type: 'LinStatic' }),
  row('2', 0, 'U1 & wind', -30, 5, 40), row('2', 5.5, 'U1 & wind', -32, 25, -70, { M2: 3 }),
  row('3', 0.25, 'U1 & wind', 1, -12, -15), row('3', 2, 'U1 & wind', 1, 0, 0),
  row('4', 0, 'U1 & wind', -10, 1, 1), row('4', 5, 'U1 & wind', -11, 1, 2),
]
const TABLES = [
  ['Frame Section Assignments', ['Frame', 'SectionType', 'AutoSelect', 'AnalSect', 'DesignSect'], ['Text', 'Text', 'Text', 'Text', 'Text'], ...[['1', 'C1'], ['2', 'RF1'], ['3', 'CN-1'], ['4', 'C1']].map(([f, s]) => [f, 'I/Wide Flange', 'N.A.', s, s])],
  ['Connectivity - Frame', ['Frame', 'JointI', 'JointJ', 'IsCurved', 'Length'], ['Text', 'Text', 'Text', 'Yes/No', 'm'], ['1', 'a', 'b', 'No', 5], ['2', 'c', 'b', 'No', 6], ['3', 'b', 'd', 'No', 2], ['4', 'f', 'e', 'No', 5]],
  ['Joint Coordinates', ['Joint', 'CoordSys', 'GlobalX', 'GlobalY', 'GlobalZ'], ['Text', 'Text', 'm', 'm', 'm'], ['a', 'GLOBAL', 0, 0, 0], ['b', 'GLOBAL', 0, 0, 5], ['c', 'GLOBAL', 5.95, 0, 5.77], ['d', 'GLOBAL', -2, 0, 5], ['e', 'GLOBAL', 20, 0, 0], ['f', 'GLOBAL', 20, 0, 5]],
]
const forces = (rows = ROWS, units = UNITS) => ['Element Forces - Frames', HEAD, units, ...rows]
const all = { start: false, end: false, custom: '' }

test('reads the tables, member types, direction and offsets', async () => {
  const book = await readForceBook(workbook([forces(), ...TABLES])); const f = Object.fromEntries(book.frames.map(k => [k.frame, k]))
  assert.deepEqual(book.frames.map(k => [k.role, k.direction]), [['column', 'OK'], ['rafter', 'OK'], ['canopy', 'OK'], ['column', 'REVERSED']])
  assert.deepEqual([f[1].first, f[1].last, f[1].offsetJ, f[3].first], [0, 4.5, 0.5, 0.25])
  assert.deepEqual(book.combos.map(c => [c.name, c.combination, c.envelope]), [['U1 & wind', true, false], ['ENV', true, true], ['DEAD', false, false]])
})
test('takes the position of the drawing convention and keeps the SAP2000 signs', async () => {
  const book = await readForceBook(workbook([forces(), ...TABLES])); const frame = n => book.frames.filter(k => k.frame === n); const take = (id, n, ends) => buildCases(CALCULATORS[id], frame(n), { ...all, ...ends }, ['U1 & wind'])
  const values = r => r.cases.map(({ N, V, M }) => [N, V, M])
  assert.deepEqual(values(take('moment_base', '1', usualEnds('column', 'moment_base'))), [[-100, -20, 0]])
  assert.deepEqual(values(take('bolted_column_splice', '1', usualEnds('column', 'bolted_column_splice'))), [[-95, -20, 90]])
  assert.deepEqual(values(take('bolted_beam_splice', '2', { start: true, end: true })), [[-30, 5, 40], [-32, 25, -70]])
  assert.deepEqual(take('bolted_beam_splice', '2', { end: true }).left, [{ key: 'M2', value: 3, unit: 'kN·m' }])
  // At a tie both sides are kept; between stations the vector is interpolated inside one element; outside the exported range nothing is invented.
  assert.deepEqual(values(take('bolted_column_splice', '1', { custom: '3' })), [[-97, -20, 60], [-80, -20, 62]])
  assert.deepEqual(values(take('bolted_column_splice', '1', { custom: '1.5' })), [[-98.5, -20, 30]])
  const outside = take('bolted_column_splice', '1', { custom: '4.8' }); assert.equal(outside.cases.length, 0); assert.deepEqual(outside.missing, ['1 (4.8 m)'])
  assert.equal(take('bolted_column_splice', '1', { custom: '9' }).error, 'CUSTOM')
})
test('an envelope becomes the corners of its ranges', async () => {
  const book = await readForceBook(workbook([forces()])); const column = book.frames.filter(k => k.frame === '1'); const r = buildCases(CALCULATORS.moment_base, column, { ...all, start: true }, ['ENV'])
  assert.deepEqual(r.cases.map(c => [c.name, c.N, Math.abs(c.V), Math.abs(c.M)]), [['1 I · ENV [Env Nmin]', -120, 5, 9], ['1 I · ENV [Env Nmax]', -10, 5, 9]])
  const plate = buildCases(CALCULATORS.embedded_plate, column, { ...all, start: true }, ['ENV']); assert.equal(plate.cases.length, 8)
  assert.deepEqual([...new Set(plate.cases.map(c => `${c.V}/${c.M}`))].sort(), ['-5/-9', '-5/9', '5/-9', '5/9'])
  // Between stations an envelope has no value.
  assert.deepEqual(buildCases(CALCULATORS.moment_base, column, { ...all, custom: '1' }, ['ENV']).missing, ['1 (1 m)'])
})
test('file names give the member type and several files are read as one', async () => {
  assert.deepEqual(['SAP2000_IF_COL_EXAMPLE.xlsx', 'Nội lực kèo.xlsx', 'CANOPY-1.xlsx', 'col and rafter.xlsx', 'color.xlsx'].map(roleOfFile), ['column', 'rafter', 'canopy', null, null])
  const one = async (name, rows) => readForceBook(new File([await workbook([forces(rows)]).arrayBuffer()], name)); const old = await one('IF_COL.xlsx', [row('1', 0, 'U', -1, 0, 0)])
  const book = joinBooks([old, await one('IF_RAFTER.xlsx', [row('2', 0, 'U', -2, 0, 0), row('2', 0, 'E', 1, 0, 0, { step: 'Max' })]), await one('IF_COL 2.xlsx', [row('1', 0, 'U', -3, 0, 0)])])
  assert.deepEqual(book.frames.map(f => [f.frame, f.role, f.rows[0].forces.P]), [['1', 'column', -3], ['2', 'rafter', -2]]); assert.deepEqual(book.combos.map(c => c.name), ['U', 'E'])
})
test('embedded plate: shear and moment of a downward load act in one sense at both ends', async () => {
  const book = await readForceBook(workbook([forces([row('3', 0.25, 'U', 0, -12, -15), row('3', 2, 'U', 0, 12, -15)])]))
  const at = ends => buildCases(CALCULATORS.embedded_plate, book.frames, { ...all, ...ends }, ['U']).cases[0]
  assert.deepEqual([at({ start: true }), at({ end: true })].map(c => [c.V, c.M]), [[-12, -15], [-12, -15]])
  assert.equal(book.frames[0].direction, 'UNKNOWN')
})
test('converts units and decimal commas, refuses unreadable files', async () => {
  const units = ['Text', 'mm', 'Text', 'Text', 'Text', 'Tonf', 'Tonf', 'Tonf', 'Tonf-m', 'Tonf-m', 'Tonf-m', 'Text', 'mm']
  const book = await readForceBook(workbook([forces([row('1', 0, 'U', '-1,5', 2, 3)], units)])); const c = buildCases(CALCULATORS.moment_base, book.frames, { ...all, start: true }, ['U']).cases[0]
  assert.deepEqual([c.N, c.V, c.M], [-14.71, 19.6133, 29.42])
  const bad = UNITS.with(5, 'stone')
  for (const [file, text] of [[workbook([forces(ROWS, bad)]), /unit "stone" of P/], [workbook(TABLES), /Element Forces - Frames is not/], [new File([Buffer.from([0xd0, 0xcf, 0x11, 0xe0])], 'a.xls'), /old \.xls/], [new File(['x'], 'a.xlsx'), /cannot be read/], [workbook([forces([row('1', 0, 'U', 'abc', 0, 0)])]), /not a number/]]) await assert.rejects(readForceBook(file), text)
})
test('offered by the 25 calculators of one member end, each of which accepts the cases', async () => {
  const book = await readForceBook(workbook([forces()])); const list = Object.values(CALCULATORS).filter(takesOneFrame); assert.equal(list.length, 25)
  for (const c of list) { const form = defaults(c); form.cases = buildCases(c, book.frames, { ...all, end: true }, ['U1 & wind']).cases; assert.equal(compute(c, form).status, 'COMPUTED', c.id) }
})
test('many frames and combinations stay within 200 cases and keep the extremes', async () => {
  const rows = []; for (let f = 1; f <= 30; f++) for (let c = 1; c <= 20; c++) rows.push(row(String(f), 0, `U${c}`, -f * c, f, c))
  const book = await readForceBook(workbook([forces(rows)])); const r = buildCases(CALCULATORS.moment_base, book.frames, { ...all, start: true }, book.combos.map(c => c.name))
  assert.deepEqual([r.total, r.cases.length, Math.min(...r.cases.map(c => c.N))], [600, 200, -600])
})
