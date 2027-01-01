/** Frame forces from the tables that SAP2000 exports to Excel (.xlsx). The file is read in the browser only. */
import { unzip } from '../../../../standards/asce7-10-seismic-import.mjs'
import { DEFAULT_PREFIXES, classifyFrames } from './roles.js'
import { parsePositions, rowsAt } from './design.js'
import { limitCases } from './fit.js'

export const LIMITS = { file: 80e6, rows: 400_000, part: 400e6, all: 900e6 }
/** A problem with its Vietnamese and English text. */
export class ExcelError extends Error { constructor(vi, en) { super(en); this.text = [vi, en] } }
const fail = (vi, en) => { throw new ExcelError(vi, en) }

// ---- workbook ----
const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decode = s => (s.includes('&') ? s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : ENTITY[name] ?? all)) : s)
const attribute = (tag, name) => { const k = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag); return k ? decode(k[1]) : null }
const texts = xml => decode([...xml.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, '').matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map(k => k[1]).join(''))
const columnOf = ref => { let n = 0; for (const c of ref) { const k = c.charCodeAt(0) - 64; if (k < 1 || k > 26) break; n = n * 26 + k } return n - 1 }
function cellsOf(row, strings) {
  const cells = []; let next = 0
  for (const [, tag, body = ''] of row.matchAll(/<(?:\w+:)?c((?:\s[^>]*?)?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
    const ref = attribute(tag, 'r'); const at = ref ? columnOf(ref) : next; next = at + 1; if (at < 0 || at > 99) continue
    const type = attribute(tag, 't'); const v = /<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(body)?.[1]
    cells[at] = type === 's' ? strings[Number(v)] ?? '' : type === 'inlineStr' ? texts(body) : v === undefined ? '' : decode(v)
  }
  return Array.from(cells, v => v ?? '')
}
async function* sheetRows(zip, target, strings) {
  let rest = ''; let close = null
  for await (const chunk of zip.chunks(target)) {
    rest += chunk; close ??= /<\/(?:\w+:)?row>/.exec(rest)?.[0] ?? null
    const cut = close ? rest.lastIndexOf(close) : -1; if (cut < 0) continue
    const block = rest.slice(0, cut + close.length); rest = rest.slice(cut + close.length)
    for (const k of block.matchAll(/<(?:\w+:)?row(?:\s[^>]*?)?(?<!\/)>([\s\S]*?)<\/(?:\w+:)?row>/g)) { const cells = cellsOf(k[1], strings); if (cells.some(c => c !== '')) yield cells }
  }
}

// ---- tables ----
const key = s => String(s ?? '').replace(/[^a-z0-9]/gi, '').toLowerCase()
const FORCE_KEYS = ['P', 'V2', 'V3', 'T', 'M2', 'M3']
const TABLES = {
  forces: { need: ['frame', 'station', 'outputcase', ...FORCE_KEYS.map(k => k.toLowerCase())], also: ['casetype', 'steptype', 'stepnum', 'frameelem', 'elemstation'] },
  sections: { need: ['frame', 'analsect'], also: ['designsect', 'sectiontype'] },
  connectivity: { need: ['frame', 'jointi', 'jointj'], also: ['length'] },
  joints: { need: ['joint', 'globalx', 'globaly', 'globalz'], also: [] },
}
function tableOf(cells) {
  const names = cells.map(key)
  for (const [id, t] of Object.entries(TABLES)) if (t.need.every(k => names.includes(k))) return { id, at: Object.fromEntries([...t.need, ...t.also].map(k => [k, names.indexOf(k)]).filter(([, i]) => i >= 0)) }
  return null
}
const LENGTH = { m: 1, cm: 0.01, mm: 0.001, in: 0.0254, ft: 0.3048 }
const FORCE = { kn: 1, n: 0.001, kgf: 0.00980665, tonf: 9.80665, kip: 4.4482216152605, lb: 0.0044482216152605 }
const unit = (table, value) => table[String(value ?? '').trim().toLowerCase()] ?? null
const momentUnit = value => { const [f, l, more] = String(value ?? '').trim().toLowerCase().split(/[-·*.]/); const a = unit(FORCE, f); const b = unit(LENGTH, l); return a && b && more === undefined ? a * b : null }
/** A number cell. Text cells of a Vietnamese or European Excel may use a decimal comma. */
const number = v => { const s = String(v ?? '').trim(); return s === '' ? NaN : Number(/^[-+]?\d+,\d+(e[-+]?\d+)?$/i.test(s) ? s.replace(',', '.') : s) }

function unitsOf(table, cells) {
  const at = k => cells[table.at[k]]
  const length = k => unit(LENGTH, at(k)) ?? fail(`Không đọc được đơn vị chiều dài "${at(k) ?? ''}" ở dòng đơn vị của bảng`, `The length unit "${at(k) ?? ''}" in the units row cannot be read`)
  if (table.id === 'forces') return {
    station: length('station'), elem: table.at.elemstation === undefined ? null : length('elemstation'),
    ...Object.fromEntries(FORCE_KEYS.map(k => [k, (k.startsWith('M') || k === 'T' ? momentUnit : v => unit(FORCE, v))(at(k.toLowerCase())) ?? fail(`Không đọc được đơn vị "${at(k.toLowerCase()) ?? ''}" của ${k}. Hãy xuất lại từ SAP2000, giữ nguyên dòng đơn vị`, `The unit "${at(k.toLowerCase()) ?? ''}" of ${k} cannot be read. Export again from SAP2000 and keep the units row`)])),
  }
  if (table.id === 'connectivity') return { length: table.at.length === undefined ? null : length('length') }
  return table.id === 'joints' ? { xyz: length('globalx') } : {}
}

/** Reads every known table of the workbook. */
export async function readForceBook(file, { onProgress = () => {} } = {}) {
  if (file.size > LIMITS.file) fail('Tệp lớn hơn 80 MB. Hãy chọn các thanh cần tính trong SAP2000 rồi xuất lại', 'The file is larger than 80 MB. Select the frames you need in SAP2000 and export again')
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) fail('Đây là tệp .xls cũ hoặc tệp có mật khẩu. Hãy mở bằng Excel và lưu thành .xlsx', 'This is an old .xls file or a protected file. Open it in Excel and save it as .xlsx')
  let zip; try { zip = await unzip(bytes, { part: LIMITS.part, all: LIMITS.all }) } catch { fail('Không đọc được tệp Excel này. Hãy dùng tệp .xlsx xuất từ SAP2000', 'This Excel file cannot be read. Use the .xlsx file exported from SAP2000') }
  const found = { forces: [], sections: new Map(), connectivity: new Map(), joints: new Map() }
  try {
    const strings = zip.has('xl/sharedStrings.xml') ? [...(await zip.text('xl/sharedStrings.xml')).matchAll(/<(?:\w+:)?si(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g)].map(k => texts(k[1] ?? '')) : []
    const links = new Map([...(await zip.text('xl/_rels/workbook.xml.rels')).matchAll(/<(?:\w+:)?Relationship\s([^>]*)>/g)].map(k => [attribute(k[1], 'Id'), attribute(k[1], 'Target') ?? '']))
    for (const [, tag] of (await zip.text('xl/workbook.xml')).matchAll(/<(?:\w+:)?sheet\s([^>]*)>/g)) {
      const link = links.get(attribute(tag, '\\w+:id')); if (!link) continue
      const target = link.startsWith('/') ? link.slice(1) : `xl/${link}`; if (!zip.has(target)) continue
      let table = null; let units = null; let seen = 0
      for await (const cells of sheetRows(zip, target, strings)) {
        if (!table) { table = tableOf(cells); if (!table && ++seen > 10) break; continue }
        if (!units) { units = unitsOf(table, cells); continue }
        const at = k => cells[table.at[k]] ?? ''
        if (table.id === 'forces') {
          if (!at('frame') || !at('outputcase')) continue
          if (found.forces.length >= LIMITS.rows) fail(`Bảng nội lực dài hơn ${LIMITS.rows} dòng. Hãy chọn các thanh cần tính trong SAP2000 rồi xuất lại`, `The force table has more than ${LIMITS.rows} rows. Select the frames you need in SAP2000 and export again`)
          const forces = Object.fromEntries(FORCE_KEYS.map(k => [k, number(at(k.toLowerCase())) * units[k]])); const station = number(at('station')) * units.station
          if (!Number.isFinite(station) || FORCE_KEYS.some(k => !Number.isFinite(forces[k]))) fail(`Có ô không phải là số trong bảng nội lực, thanh ${at('frame')}`, `A cell of the force table is not a number, frame ${at('frame')}`)
          const elem = units.elem ? number(at('elemstation')) * units.elem : NaN
          found.forces.push({ frame: at('frame'), case: at('outputcase'), type: at('casetype'), step: at('steptype'), num: at('stepnum'), element: at('frameelem') || null, station, elem, forces })
          if (found.forces.length % 20000 === 0) { onProgress(found.forces.length); await new Promise(r => setTimeout(r, 0)) }
        } else if (table.id === 'sections') { if (at('frame')) found.sections.set(at('frame'), [at('analsect'), at('designsect')].find(s => s && !/^(n\.?a\.?|none)$/i.test(s)) ?? '') }
        else if (table.id === 'connectivity') found.connectivity.set(at('frame'), { i: at('jointi'), j: at('jointj'), L: units.length ? number(at('length')) * units.length : NaN })
        else found.joints.set(at('joint'), ['globalx', 'globaly', 'globalz'].map(k => number(at(k)) * units.xyz))
      }
    }
  } catch (error) { if (error instanceof ExcelError) throw error; fail(`Tệp Excel không đọc được: ${error.message}`, `The Excel file cannot be read: ${error.message}`) }
  if (!found.forces.length) fail('Không thấy bảng Element Forces - Frames trong tệp. Trong SAP2000, chọn bảng này khi xuất ra Excel', 'The table Element Forces - Frames is not in the file. Choose it in SAP2000 when exporting to Excel')
  return buildBook(file.name, found)
}

const isCombination = r => /^comb/i.test(r.type)
export const isEnvelope = r => /^(max|min)$/i.test(r.step.trim())
/** Member type said by the file name, for a file without the section table: "…_COL_…", "…_RAFTER_…", "…_CANOPY_…". */
export function roleOfFile(name) {
  const words = new Set(String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z]+/))
  const found = Object.entries({ column: ['col', 'cols', 'column', 'columns', 'cot'], rafter: ['rafter', 'rafters', 'keo'], parapet: ['parapet', 'parapets'], canopy: ['canopy', 'canopies'] }).filter(([, list]) => list.some(w => words.has(w)))
  return found.length === 1 ? found[0][0] : null
}
/** Frames with their type, stations and forces; nothing is filtered yet. */
export function buildBook(filename, { forces, sections, connectivity, joints }, prefixes = DEFAULT_PREFIXES) {
  const rows = Map.groupBy(forces, r => r.frame); const origin = [0, 0, 0]
  const points = Object.fromEntries([...joints].map(([id, xyz]) => [id, { xyz }]))
  // Without coordinates the direction stays unknown; the whole model in the tables still helps to find what a canopy is fixed to.
  const names = new Set([...rows.keys(), ...connectivity.keys()])
  const given = sections.size ? null : roleOfFile(filename)
  const listed = classifyFrames({ points, frames: [...names].map(frame => ({ frame, section: sections.get(frame) ?? '', point_i: connectivity.get(frame)?.i, point_j: connectivity.get(frame)?.j })) }, prefixes, given ? Object.fromEntries([...rows.keys()].map(f => [f, given])) : {})
  const frames = listed.filter(f => rows.has(f.frame)).map(f => {
    const own = rows.get(f.frame); let first = Infinity; let last = -Infinity; for (const r of own) { first = Math.min(first, r.station); last = Math.max(last, r.station) }
    const link = connectivity.get(f.frame); const known = link && joints.has(link.i) && joints.has(link.j); const span = known ? Math.hypot(...joints.get(link.i).map((v, k) => v - joints.get(link.j)[k])) : NaN
    const L = [link?.L, span].find(v => v > 0) ?? null
    return { frame: f.frame, section: f.section, role: f.role, direction: known ? f.direction : 'UNKNOWN', a: known ? f.a : origin, L, first, last, offsetJ: L === null ? null : Math.max(0, L - last), rows: own }
  }).sort((a, b) => a.frame.localeCompare(b.frame, 'en', { numeric: true }))
  const combos = [...Map.groupBy(forces, r => r.case)].map(([name, own]) => ({ name, combination: own[0].type === '' ? null : isCombination(own[0]), envelope: own.some(isEnvelope) }))
  return { filename, frames, combos, count: forces.length }
}
/** Several files read as one. A frame that comes again takes its newer forces. */
export function joinBooks(books) {
  const frames = new Map(books.flatMap(b => b.frames.map(f => [f.frame, f]))); const combos = new Map()
  for (const c of books.flatMap(b => b.combos)) { const old = combos.get(c.name); combos.set(c.name, old ? { ...old, envelope: old.envelope || c.envelope } : c) }
  return { filename: books.map(b => b.filename).join(', '), frames: [...frames.values()].sort((a, b) => a.frame.localeCompare(b.frame, 'en', { numeric: true })), combos: [...combos.values()], count: [...frames.values()].reduce((n, f) => n + f.rows.length, 0) }
}

// ---- positions and cases ----
/** Calculators whose forces all come from one member end. */
export const takesOneFrame = calculator => calculator.loads.every(([k]) => ['N', 'V', 'M'].includes(k))
const AT_BASE = new Set(['simple_base', 'moment_base', 'stiffened_base', 'shear_lug', 'headed_anchor', 'hooked_anchor', 'expansion_anchor', 'undercut_anchor', 'screw_anchor', 'adhesive_anchor'])
/** Ends by the project's drawing convention: column and parapet upward, rafter from the ridge down, canopy from the column outward. */
export function usualEnds(role, id) { const upright = role === 'column' || role === 'parapet'; return upright && !AT_BASE.has(id) ? { start: false, end: true } : { start: true, end: false } }
export const usualRole = id => (AT_BASE.has(id) || ['bolted_column_splice', 'welded_column_splice'].includes(id) ? 'column' : id === 'embedded_plate' ? 'canopy' : ['brace_gusset', 'hss_slotted_gusset', 'clevis_pin', 'hss_splice'].includes(id) ? 'other' : 'rafter')

const SOURCE = { N: 'P', V: 'V2', M: 'M3' }
const itemOf = f => {
  const cases = f.rows.map((r, i) => ({ record_id: `${f.frame}:${i}`, frame: f.frame, case_kind: 'combination', output_case: r.case, step_type: r.step, step_num: r.num, element: r.element, station: r.station, element_station: r.elem, station_m: r.station, concurrency: isEnvelope(r) ? 'envelope' : 'concurrent', forces: r.forces }))
  return { frame: f.frame, length_m: f.L ?? f.last, ends: { faces: null }, cases, rows: cases }
}
/** Positions of one frame: [name, station]. The first and last stations of SAP2000 are the faces of the end offsets. */
export function marksOf(frame, ends) {
  const custom = parsePositions(ends.custom, frame.L ?? frame.last); if (custom === null) return null
  return [...(ends.start ? [['start', frame.first]] : []), ...(ends.end ? [['end', frame.last]] : []), ...custom.map(x => ['custom', x])]
}
/**
 * Max and Min rows of an envelope give a range for each component, not simultaneous values. Every real vector lies inside the
 * box of these ranges, so its corners are taken: N at both ends with the larger |V| and |M|. The embedded plate adds V·e to M
 * with their signs, so all corners are kept there.
 */
function envelopeCorners(rows, loads, signed) {
  const range = Object.fromEntries(FORCE_KEYS.map(k => [k, [Math.min(...rows.map(r => r.forces[k])), Math.max(...rows.map(r => r.forces[k]))]]))
  const larger = ([a, b]) => (Math.abs(a) > Math.abs(b) ? a : b); const worst = Object.fromEntries(FORCE_KEYS.map(k => [k, larger(range[k])]))
  const free = loads.filter(k => k === 'N' || signed); let out = [{ forces: worst, label: '' }]
  for (const k of free) { const [a, b] = range[SOURCE[k]]; if (a !== b) out = out.flatMap(o => [[a, 'min'], [b, 'max']].map(([v, t]) => ({ forces: { ...o.forces, [SOURCE[k]]: v }, label: `${o.label}${o.label ? ' ' : ''}${k}${t}` }))) }
  return out.map(o => ({ ...o, label: o.label || 'max' }))
}
const round = v => Number(v.toFixed(4)) || 0
/**
 * Load cases for one calculator. Forces keep the signs of SAP2000. At End J a positive V2 pushes the member downwards on its
 * support, at End I a negative one does; the embedded plate adds V·e to M, so its V is turned at End J.
 */
export function buildCases(calculator, frames, ends, names) {
  const loads = calculator.loads.map(l => l[0]); const signed = calculator.id === 'embedded_plate'; const picked = new Set(names); const out = []; const missing = []; const peak = Object.fromEntries(FORCE_KEYS.map(k => [k, 0]))
  for (const f of frames) {
    const marks = marksOf(f, ends); if (marks === null) return { error: 'CUSTOM', cases: [], rows: [], missing: [], left: [] }
    const unique = marks.filter((k, i) => marks.findIndex(o => Math.abs(o[1] - k[1]) <= 1e-6) === i)
    const item = itemOf({ ...f, rows: f.rows.filter(r => picked.has(r.case)) }); if (!item.rows.length) continue
    const add = (r, combo, forces, more = {}) => {
      for (const k of FORCE_KEYS) peak[k] = Math.max(peak[k], Math.abs(forces[k]))
      const turned = signed && (r.mark === 'end' || (r.mark === 'custom' && r.station_m > (f.L ?? f.last) / 2))
      const where = { start: 'I', end: 'J' }[r.mark] ?? `${Number(r.station_m.toFixed(2))}m`; const tail = more.envelope ? ` [${more.envelope}]` : ''
      out.push({ frame: f.frame, where, station: r.station_m, combo, forces, interpolated: String(r.record_id).startsWith('approx-'), envelope: null, ...more,
        name: `${f.frame} ${where} · ${combo}`.slice(0, 60 - tail.length) + tail, ...Object.fromEntries(loads.map(k => [k, round(forces[SOURCE[k]] * (k === 'V' && turned ? -1 : 1))])) })
    }
    const envelopes = new Map(); const have = new Set(); const combos = [...new Set(item.rows.map(r => r.output_case))]; const spot = (x, name) => `${x.toFixed(6)}|${name}`
    for (const r of rowsAt(item, unique)) {
      if (r.concurrency === 'missing') continue
      const mark = unique.find(k => Math.abs(k[1] - r.station_m) <= 1e-6); if (mark) have.add(spot(mark[1], r.output_case))
      if (r.concurrency === 'concurrent') { add(r, [r.output_case, r.step_type, r.step_num].filter(Boolean).join(' '), r.forces); continue }
      const id = `${r.mark}|${r.station_m.toFixed(6)}|${r.output_case}`; if (!envelopes.has(id)) envelopes.set(id, []); envelopes.get(id).push(r)
    }
    // Nothing is left out in silence: every combination without forces at a position is named.
    for (const [, x] of unique) { const none = combos.filter(name => !have.has(spot(x, name))); if (none.length) missing.push(`${f.frame} (${Number(x.toFixed(3))} m)${none.length < combos.length ? `: ${none.slice(0, 3).join(', ')}${none.length > 3 ? ` +${none.length - 3}` : ''}` : ''}`) }
    for (const rows of envelopes.values()) for (const c of envelopeCorners(rows, loads, signed)) add(rows[0], rows[0].output_case, c.forces, { envelope: c.label })
  }
  const kept = out.length ? limitCases(out, loads) : []
  const used = new Set(loads.map(k => SOURCE[k])); const left = FORCE_KEYS.filter(k => !used.has(k) && peak[k] > 0.5).map(k => ({ key: k, value: peak[k], unit: k === 'T' || k.startsWith('M') ? 'kN·m' : 'kN' }))
  return { error: null, rows: kept, total: out.length, cases: kept.map(r => ({ name: r.name, ...Object.fromEntries(loads.map(k => [k, r[k]])) })), missing, left }
}
