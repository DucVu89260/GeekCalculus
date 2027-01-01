/** One source of frame forces: the tables that SAP2000 exports to Excel (.xlsx). It only reads the file, in the browser, and hands plain rows to buildBook. */
import { unzip } from '../../../../standards/asce7-10-seismic-import.mjs'
import { FORCE_KEYS, buildBook } from './force-book.js'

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
