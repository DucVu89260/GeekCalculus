/** SAP2000 data kept with a project item: a working file cut down to the chosen members and combinations, and the force book the connection calculators take from it. */
import { buildBook } from './force-book.js'

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
/** Rows with the same keys as columns. A column with one value is kept once, so thousands of force rows stay small. */
export function pack(rows) {
  const keys = [...new Set(rows.flatMap(Object.keys))]
  return { count: rows.length, columns: Object.fromEntries(keys.map(k => { const v = rows.map(r => r[k] ?? null); return [k, v.every(x => same(x, v[0])) ? { all: v[0] } : { each: v }] })) }
}
export const unpack = ({ count, columns }) => Array.from({ length: count }, (_, i) => Object.fromEntries(Object.entries(columns).map(([k, c]) => [k, 'each' in c ? c.each[i] : c.all])))

const pick = (object, names) => Object.fromEntries(Object.entries(object ?? {}).filter(([k]) => names.has(k)))
/** The folder of the model may name a client or a person; only its file name is kept. */
const withoutFolder = (value, model, filename) => JSON.parse(JSON.stringify(value), (_, v) => (v === model ? filename : v))

/** Working file (workspace.js) with only the members read for the calculation and the chosen combinations. */
export function compactRead(working) {
  const { model, inventory, combinations, snapshot, dataset, settings } = working
  const members = new Set(snapshot.members.map(m => m.frame)); const frames = inventory.frames.filter(f => members.has(f.frame)); const combos = combinations.data.filter(c => settings.picked[c.name] && dataset.rows.some(r => r.output_case === c.name)); const used = new Set(combos.map(c => c.name))
  const file = {
    ...working, combos: [...used],
    inventory: { ...inventory, frames, points: pick(inventory.points, new Set(frames.flatMap(f => [f.point_i, f.point_j]))), sections: pick(inventory.sections, new Set([...frames.map(f => f.section), ...Object.keys(snapshot.sections)])), skipped: [], selected: [] },
    combinations: { ...combinations, data: combos }, dataset: { ...dataset, rows: [] },
    settings: { ...settings, manual: pick(settings.manual, members), chosen: pick(settings.chosen, members), own: pick(settings.own, members), picked: pick(settings.picked, used), confirmed: pick(settings.confirmed, used) },
  }
  return { working: withoutFolder(file, model.model, model.filename || 'SAP2000'), rows: pack(dataset.rows.filter(r => used.has(r.output_case))) }
}
/** The working file again. A damaged record gives null. */
export function expandRead(payload) {
  try { const file = structuredClone(payload.working); file.dataset.rows = unpack(payload.rows); return file } catch { return null }
}
/** Force book for the connection calculators, under a name of its own so that it replaces an older revision. */
export function bookOfRead(payload, name) {
  const { inventory, settings } = payload.working; const number = v => Number(v)
  const forces = unpack(payload.rows).map(r => ({ frame: r.frame, case: r.output_case, type: 'Combination', step: String(r.step_type ?? ''), num: r.step_type ? String(r.step_num ?? '') : '', element: r.element, station: number(r.station), elem: number(r.element_station), forces: Object.fromEntries(['P', 'V2', 'V3', 'T', 'M2', 'M3'].map(k => [k, number(r[k])])) }))
  return buildBook(name, {
    forces, sections: new Map(inventory.frames.map(f => [f.frame, f.section])),
    connectivity: new Map(inventory.frames.map(f => [f.frame, { i: f.point_i, j: f.point_j, L: f.length_m }])), joints: new Map(Object.entries(inventory.points).map(([id, p]) => [id, p.xyz])),
  }, settings.prefixes, settings.manual)
}
