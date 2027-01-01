/**
 * Parts shared by the calculators: input fields, load cases, drawing. A calculator is
 * { id, title, scope, basis, sections: [{ title, fields }], loads: [[key, label, unit]], run(ctx, input, load), figure(input, result) }.
 * Field values are in mm and MPa; loads in kN and kN·m in the form, N and N·mm in `run`.
 */
import { envelope } from '../engine/core.mjs'
import { DIAMETERS, GRADES, PRETENSIONED } from '../engine/bolts.mjs'
import { live } from '../../materials/library.mjs'

export const num = (key, vi, en, value, more = {}) => ({ key, label: [vi, en ?? vi], value, kind: 'num', rule: 'pos', ...more })
export const zero = (key, vi, en, value = 0, more = {}) => num(key, vi, en, value, { rule: 'zero', ...more })
export const any = (key, vi, en, value = 0, more = {}) => num(key, vi, en, value, { rule: 'any', ...more })
export const pick = (key, vi, en, value, options, more = {}) => ({ key, label: [vi, en], value, kind: 'select', options, ...more })
export const tick = (key, vi, en, value = false, more = {}) => ({ key, label: [vi, en], value, kind: 'check', ...more })
export const read = (o, path) => path.split('.').reduce((a, k) => a?.[k], o)
export const write = (o, path, v) => { const keys = path.split('.'); const last = keys.pop(); let a = o; for (const k of keys) a = a[k] ??= {}; a[last] = v }

export const beamFields = (v = {}, web = false, g = 'beam') => [
  num(`${g}.d`, 'Chiều cao d', 'Depth d', v.d ?? 400), ...(web ? [] : [num(`${g}.bf`, 'Rộng cánh b_{f}', 'Flange width b_{f}', v.bf ?? 200), num(`${g}.tf`, 'Dày cánh t_{f}', 'Flange thickness t_{f}', v.tf ?? 13)]),
  num(`${g}.tw`, 'Dày bụng t_{w}', 'Web thickness t_{w}', v.tw ?? 8), num(`${g}.Fy`, 'F_{y} (MPa)', 'F_{y} (MPa)', v.Fy ?? 345), num(`${g}.Fu`, 'F_{u} (MPa)', 'F_{u} (MPa)', v.Fu ?? 450)]
export const columnFields = (v = {}, g = 'column') => [
  num(`${g}.d`, 'Chiều cao d_{c}', 'Depth d_{c}', v.d ?? 400), num(`${g}.bf`, 'Rộng cánh b_{cf}', 'Flange width b_{cf}', v.bf ?? 300), num(`${g}.tf`, 'Dày cánh t_{cf}', 'Flange thickness t_{cf}', v.tf ?? 20), num(`${g}.tw`, 'Dày bụng t_{cw}', 'Web thickness t_{cw}', v.tw ?? 12),
  num(`${g}.k`, 'k_{c} = t_{cf} + góc bo hoặc hàn', 'k_{c} = t_{cf} + fillet or weld', v.k ?? 30), num(`${g}.Fy`, 'F_{y} (MPa)', 'F_{y} (MPa)', v.Fy ?? 345), num(`${g}.Fu`, 'F_{u} (MPa)', 'F_{u} (MPa)', v.Fu ?? 450)]
export const steelFields = (g, v = {}) => [num(`${g}.Fy`, 'F_{y} (MPa)', 'F_{y} (MPa)', v.Fy ?? 345), num(`${g}.Fu`, 'F_{u} (MPa)', 'F_{u} (MPa)', v.Fu ?? 450)]
/** A choice from the material library. `library` keeps a stored grade that is no longer in it, so that the page asks for a new one. */
export const libraryPick = (key, vi, en, value, build, more = {}) => pick(key, vi, en, value, live(build), { library: true, ...more })
/** pretensioned: only grades with a pretension. */
export const gradeField = (key, value, more = {}, pretensioned = false) => libraryPick(key, 'Cấp bu lông', 'Bolt grade', value, () => (pretensioned ? PRETENSIONED : GRADES).map(k => [k, k, k]), more)
export const boltFields = (v = {}, { slip = true, slots = true, g = 'bolt' } = {}) => [
  pick(`${g}.d`, 'Đường kính', 'Diameter', v.d ?? 20, DIAMETERS.map(d => [d, `M${d}`, `M${d}`])), gradeField(`${g}.grade`, v.grade ?? '8.8'),
  pick(`${g}.threads`, 'Ren trong mặt cắt', 'Threads in the shear plane', 'N', [['N', 'Có (N)', 'Yes (N)'], ['X', 'Không (X)', 'No (X)']]),
  ...(slots ? [pick(`${g}.hole`, 'Lỗ', 'Holes', 'STD', [['STD', 'Tiêu chuẩn', 'Standard'], ['SSL', 'Ô van ngắn, vuông góc lực', 'Short slots across the force']])] : []),
  ...(slip ? [pick(`${g}.type`, 'Kiểu liên kết bu lông', 'Joint type', 'BEARING', [['BEARING', 'Ép mặt', 'Bearing'], ['SLIP', 'Chống trượt (slip-critical)', 'Slip-critical']]), pick(`${g}.surface`, 'Bề mặt', 'Surface class', 'A', [['A', 'Class A, μ = 0,30', 'Class A, μ = 0.30'], ['B', 'Class B, μ = 0,50', 'Class B, μ = 0.50']], { show: f => read(f, `${g}.type`) === 'SLIP' })] : [])]
export const weldField = (key, vi, en, value = 6, more = {}) => num(key, vi, en, value, more)
export const fexx = (g = 'weld') => num(`${g}.Fexx`, 'F_{EXX} (MPa)', 'F_{EXX} (MPa)', 482)
export const analysisField = pick('analysis', 'Phân tích nhóm lệch tâm', 'Eccentric group analysis', 'ICR', [['ICR', 'Tâm quay tức thời', 'Instantaneous centre'], ['ELASTIC', 'Đàn hồi', 'Elastic']])
export const LOAD = { V: ['V', ['Lực cắt V', 'Shear V'], 'kN'], N: ['N', ['Lực dọc N (+ kéo)', 'Axial N (+ tension)'], 'kN'], M: ['M', ['Mô men M', 'Moment M'], 'kN·m'] }

export const fieldsOf = calculator => calculator.sections.flatMap(s => s.fields)
export function defaults(calculator, fill = true) {
  const form = { method: 'LRFD', edition: '360-10' }
  for (const f of fieldsOf(calculator)) write(form, f.key, f.value)
  // A choice from a library fills the fields it governs.
  if (fill) for (const f of fieldsOf(calculator)) for (const [k, v] of Object.entries(f.fill?.(f.value) ?? {})) write(form, k, v)
  else for (const f of fieldsOf(calculator)) if (f.fill && f.options.some(o => o[0] === '')) write(form, f.key, '')
  form.cases = calculator.cases.map((c, i) => ({ name: String(i + 1), ...Object.fromEntries(calculator.loads.map(([k]) => [k, c[k] ?? 0])) }))
  return form
}
const scale = { kN: 1e3, 'kN·m': 1e6 }
/** Form values to calculator input. Hidden fields keep their value; they are not validated. */
export function toInput(calculator, form) {
  const input = { method: form.method, edition: form.edition ?? '360-10' }
  for (const f of fieldsOf(calculator)) { const v = read(form, f.key); write(input, f.key, f.kind === 'num' ? (v === '' || v === null || v === undefined ? NaN : Number(v)) : v) }
  input.cases = (form.cases ?? []).map((c, i) => ({ name: String(c.name || i + 1), ...Object.fromEntries(calculator.loads.map(([k, , unit]) => [k, Number(c[k] ?? 0) * (scale[unit] ?? 1)])) }))
  return input
}
export function missingFields(calculator, input) {
  const out = []
  for (const f of fieldsOf(calculator)) {
    if (f.show && !f.show(input)) continue
    const v = read(input, f.key)
    if (f.kind === 'num' && !(Number.isFinite(v) && (f.rule === 'any' || (f.rule === 'zero' ? v >= 0 : v > 0)) && (!f.integer || Number.isInteger(v)) && v >= (f.min ?? -Infinity) && v <= (f.max ?? Infinity))) out.push(f.key)
    if (f.kind === 'select' && !f.options.some(o => o[0] === v)) out.push(f.key)
  }
  if (!input.cases.length || input.cases.some(c => calculator.loads.some(([k]) => !Number.isFinite(c[k])))) out.push('cases')
  // Forces of a part that is switched off do not count as entered.
  else if (input.cases.every(c => calculator.loads.every(([k, , , shown]) => c[k] === 0 || (shown && !shown(input))))) out.push('cases')
  return out.length ? out : calculator.geometryErrors?.(input) ?? []
}
export const compute = (calculator, form) => envelope({ missing: i => missingFields(calculator, i), run: calculator.run }, toInput(calculator, form))

// ---- drawing ----
export const INK = '#1f2f45'; export const MUTED = '#50627a'; export const STEEL = '#c9d8e6'; export const PLATE = '#8fb0cf'; export const LIGHT = '#eef3f8'; export const BOLT = '#b0673a'; export const WELD = '#c0392b'; export const CONCRETE = '#e3e1db'
/** Canvas in mm. `at(x, y, k)` gives a view with origin (x, y) in the figure and scale k. */
export function canvas(width = 760, height = 380) {
  const shapes = []
  const r = v => Number(v.toFixed(1))
  const fig = { shapes, width, height }
  fig.text = (x, y, value, more = {}) => shapes.push(['text', { x: r(x), y: r(y), 'font-size': 13, 'text-anchor': 'middle', fill: INK, ...more }, value])
  fig.view = (ox, oy, k) => {
    const X = x => ox + x * k; const Y = y => oy + y * k
    const v = {
      rect: (x, y, w, h, fill = STEEL, more = {}) => shapes.push(['rect', { x: r(X(x)), y: r(Y(y)), width: r(Math.max(w * k, 1.5)), height: r(Math.max(h * k, 1.5)), fill, stroke: INK, 'stroke-width': 0.8, ...more }]),
      line: (x1, y1, x2, y2, stroke = MUTED, w = 0.8, more = {}) => shapes.push(['path', { d: `M${r(X(x1))} ${r(Y(y1))}L${r(X(x2))} ${r(Y(y2))}`, stroke, 'stroke-width': w, fill: 'none', ...more }]),
      poly: (points, fill = STEEL, more = {}) => shapes.push(['path', { d: `M${points.map(([x, y]) => `${r(X(x))} ${r(Y(y))}`).join('L')}Z`, fill, stroke: INK, 'stroke-width': 0.8, ...more }]),
      bolt: (x, y, d) => shapes.push(['circle', { cx: r(X(x)), cy: r(Y(y)), r: r(Math.max(2.5, d * k / 2)), fill: BOLT }]),
      circle: (x, y, radius, fill = LIGHT) => shapes.push(['circle', { cx: r(X(x)), cy: r(Y(y)), r: r(radius * k), fill, stroke: INK, 'stroke-width': 0.8 }]),
      text: (x, y, value, more = {}) => fig.text(X(x), Y(y), value, more),
      dimV: (x, a, b, label, side = 1) => { v.tickLine(X(x), Y(a), X(x), Y(b), false); fig.text(X(x) + 6 * side, (Y(a) + Y(b)) / 2 + 4, label, { 'text-anchor': side > 0 ? 'start' : 'end', fill: MUTED }) },
      dimH: (y, a, b, label, side = 1) => { v.tickLine(X(a), Y(y), X(b), Y(y), true); fig.text((X(a) + X(b)) / 2, Y(y) + (side > 0 ? 14 : -5), label, { fill: MUTED }) },
      tickLine: (x1, y1, x2, y2, flat) => { const p = (a, b, c, d) => `M${r(a)} ${r(b)}L${r(c)} ${r(d)}`; shapes.push(['path', { d: p(x1, y1, x2, y2) + (flat ? p(x1, y1 - 3, x1, y1 + 3) + p(x2, y2 - 3, x2, y2 + 3) : p(x1 - 3, y1, x1 + 3, y1) + p(x2 - 3, y2, x2 + 3, y2)), stroke: MUTED, 'stroke-width': 0.8, fill: 'none' }]) },
      k,
    }
    return v
  }
  return fig
}
export const show = v => String(Math.round(v * 10) / 10)
/** Largest scale at which w by h mm fits in a box of px. */
export const fit = (w, h, bw, bh) => Math.min(bw / w, bh / h)
