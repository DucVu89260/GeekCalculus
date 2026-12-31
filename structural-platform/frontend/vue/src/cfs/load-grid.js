/**
 * The load table of the CFS beam page: one row per load, positions in m from the first support and angles as CFS users know them, 0 to the
 * right, 90 up, 180 to the left, 270 down. The form keeps mm and degrees from the downward direction of the web.
 */
import { beamRange, newLoad } from './beam-form.js'

export const COLUMNS = ['type', 'angle', 'x1', 'x2', 'w1', 'w2', 'units', 'width']
const turn = a => ((a % 360) + 360) % 360
const tidy = v => Math.round(v * 1e6) / 1e6
const blank = v => v === null || v === undefined || v === '' || Number.isNaN(v)
export const gridAngle = angle => (blank(angle) ? null : tidy(turn(angle - 90)))
export const formAngle = angle => (blank(angle) ? null : tidy(turn(angle + 90)))
const metres = mm => (blank(mm) ? null : tidy(mm / 1000))

/** What a cell shows; null is an empty cell. range: beamRange of the form. */
export function cellValue(load, column, range) {
  const point = load.type === 'POINT'
  switch (column) {
    case 'type': return point ? 'POINT' : 'LINE'
    case 'angle': return gridAngle(load.angle)
    case 'x1': return blank(load.x1) ? (point ? null : metres(range.start)) : metres(load.x1)
    case 'x2': return point ? null : metres(blank(load.x2) ? range.end : load.x2)
    case 'w1': return blank(load.w) ? null : load.w
    case 'w2': return point ? null : load.type === 'LINEAR' ? (blank(load.w2) ? null : load.w2) : blank(load.w) ? null : load.w
    case 'units': return point ? 'kN' : 'kN/m'
    case 'width': return point && !blank(load.bearing) ? load.bearing : null
    default: return null
  }
}
/** Whether a cell can be edited. */
export const cellOpen = (load, column) => (column === 'width' ? load?.type === 'POINT' : ['x2', 'w2'].includes(column) ? load?.type !== 'POINT' : column !== 'units')

/** Writes one cell. An emptied position, or one at the end of the beam, follows the beam when the spans change. */
export function setCell(load, column, value, form) {
  const { start, end } = beamRange(form)
  const point = load.type === 'POINT'
  const at = blank(value) ? null : tidy(value * 1000)
  if (!cellOpen(load, column)) return
  if (column === 'type') {
    if (value === 'POINT') { load.type = 'POINT'; if (blank(load.x1)) load.x1 = Number(form.spans[0]) / 2; load.x2 = null; load.w2 = load.w } else if (point) load.type = 'UNIFORM'
  } else if (column === 'angle') load.angle = formAngle(value)
  else if (column === 'x1') load.x1 = !point && at !== null && Math.abs(at - start) < 0.5 ? null : at
  else if (column === 'x2') load.x2 = at !== null && Math.abs(at - end) < 0.5 ? null : at
  else if (column === 'width') load.bearing = blank(value) ? null : value
  else {
    const v = blank(value) ? null : value
    const even = load.type !== 'LINEAR'
    // A new start value carries the end value along while both are equal.
    if (column === 'w1') { load.w = v; if (even) load.w2 = v } else load.w2 = v
    if (!point) load.type = load.w === load.w2 ? 'UNIFORM' : 'LINEAR'
  }
}
/** A load without a value yet: whole beam, acting down. */
export const blankLoad = id => newLoad(id, null)

const HEADINGS = /^(type|dạng|loại|#)$/i
const POINT_NAME = /^(point|concentrated|conc|tập trung)/i
const LINE_NAME = /^(distributed|uniform|linear|phân bố)/i
const UNITS = { 'kn/m': false, 'n/mm': false, kn: true }
function numeral(text) {
  const t = text.replace(/[\s\u00a0]/g, '').replace('−', '-')
  if (t === '') return null
  // The last separator is the decimal one when both appear.
  const plain = t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replaceAll('.', '').replace(',', '.') : t.replaceAll(',', '')
  return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(plain) ? Number(plain) : NaN
}
/**
 * Cells copied from CFS or a spreadsheet, tab separated, starting at `column`: {rows: [{column: value}]}, or
 * {error: 'units' | 'value', row, text} when something cannot be read, in which case nothing should change.
 */
export function readCells(text, column) {
  const rows = []
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n').map(l => l.split('\t').map(c => c.trim()))
  for (const [i, all] of lines.entries()) {
    if (all.every(c => c === '')) continue
    if (all.some(c => HEADINGS.test(c))) continue
    // A copied row may start with its number.
    const named = all.findIndex(c => POINT_NAME.test(c) || LINE_NAME.test(c))
    const cells = named > 0 ? all.slice(named) : all
    const first = named >= 0 ? 0 : COLUMNS.indexOf(column)
    const out = {}
    for (const [k, cell] of cells.entries()) {
      const id = COLUMNS[first + k]
      if (!id) break
      if (id === 'units') { if (cell === '') continue; if (!(cell.toLowerCase() in UNITS)) return { error: 'units', row: i + 1, text: cell }; out.units = cell.toLowerCase(); continue }
      if (id === 'type') { if (cell === '') continue; if (named < 0) return { error: 'value', row: i + 1, text: cell }; out.type = POINT_NAME.test(cell) ? 'POINT' : 'LINE'; continue }
      const v = numeral(cell)
      if (Number.isNaN(v)) return { error: 'value', row: i + 1, text: cell }
      out[id] = v
    }
    if (out.units && out.type && UNITS[out.units] !== (out.type === 'POINT')) return { error: 'units', row: i + 1, text: out.units }
    delete out.units
    rows.push(out)
  }
  return { rows }
}
/** Writes pasted rows into the loads of a case from its row `at` on, adding loads as needed. */
export function writeRows(form, id, at, rows) {
  rows.forEach((cells, k) => {
    const own = form.loadItems.filter(l => l.case === id)
    let load = own[at + k]
    if (!load) { load = blankLoad(id); form.loadItems.push(load); load = form.loadItems.at(-1) }
    for (const column of COLUMNS) if (column in cells) setCell(load, column, cells[column], form)
  })
}

/** The same load with a plain direction where there is one: 0 along the web, 90 across it, sign in the value. */
export function plainLoad(l) {
  return l.angle === 180 || l.angle === 270 ? { ...l, angle: l.angle - 180, w: -l.w, w2: -l.w2 } : l
}
/** Where a load acts: 'DOWN', 'UP', 'RIGHT', 'LEFT', 'INCLINED', 'BOTH' when it changes sign, or null without a value. */
export function actsTowards(load) {
  const { angle, w, w2, type } = plainLoad(load)
  const values = (type === 'LINEAR' ? [w, w2] : [w]).filter(v => Number.isFinite(v) && v !== 0)
  if (!values.length || blank(angle)) return null
  if (angle !== 0 && angle !== 90) return 'INCLINED'
  if (values.some(v => v > 0) && values.some(v => v < 0)) return 'BOTH'
  return angle === 0 ? (values[0] > 0 ? 'DOWN' : 'UP') : values[0] > 0 ? 'RIGHT' : 'LEFT'
}
