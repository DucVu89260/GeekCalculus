/** Which connection calculators suit a member end, why the others do not, and their input taken from SAP2000. */
import { boltsInside } from '../../../../steel-connections/modules/bases.mjs'
import { CALCULATORS } from '../../../../steel-connections/modules/index.mjs'
import { compute, defaults, read, write } from '../../../../steel-connections/modules/base.mjs'
import { autosize } from '../../../../steel-connections/modules/autosize.mjs'
import { calculate as calculateEndPlate, defaultForm as endPlateForm, propose } from '../connections/end-plate-form.js'
import { CONNECTION_TYPES } from '../connections/catalog.js'
import { CHECK_TEXT, DETAIL_TEXT } from '../connections/end-plate-report.js'
import { dimensionsAt, endStation, rowsAt } from './design.js'
import { sapCanDesign } from '../components/memberSap.js'

export const EXTENDED = 'extended_end_plate'
export const CONNECTIONS = CONNECTION_TYPES.filter(c => c.status === 'calculation_available').map(c => ({ id: c.id, title: [c.name_vi, c.name_en] }))
const MOMENT = new Set([EXTENDED, 'bolted_flange_plate', 'welded_flange_plate', 'direct_welded_moment'])
const SHEAR = new Set(['shear_tab', 'double_angle_shear', 'single_angle_shear', 'shear_end_plate', 'unstiffened_seat', 'stiffened_seat'])
const BASE = new Set(['simple_base', 'moment_base', 'shear_lug', 'headed_anchor', 'hooked_anchor', 'expansion_anchor'])
const SPLICE = { bolted_beam_splice: 'beam', welded_beam_splice: 'beam', bolted_column_splice: 'column', welded_column_splice: 'column' }
const HSS = new Set(['hss_t_y', 'hss_longitudinal_plate', 'hss_transverse_plate'])
const OUTSIDE = {
  bolt_group: ['Công cụ tính riêng nhóm bu lông, không phải một liên kết đầu thanh hoàn chỉnh', 'Checks a bolt group alone, not a complete member end connection'],
  weld_group: ['Công cụ tính riêng nhóm đường hàn, không phải một liên kết đầu thanh hoàn chỉnh', 'Checks a weld group alone, not a complete member end connection'],
  rbs: ['Liên kết kháng chấn tính theo mô men khả dĩ của dầm, không nhận nội lực tổ hợp từ SAP2000', 'Seismic joint sized by the probable beam moment, not by SAP2000 combination forces'],
  wuf_w: ['Liên kết kháng chấn tính theo mô men khả dĩ của dầm, không nhận nội lực tổ hợp từ SAP2000', 'Seismic joint sized by the probable beam moment, not by SAP2000 combination forces'],
  support_bracket: ['Console đỡ dầm là chi tiết trên thân cột, không phải liên kết đầu thanh', 'A support bracket sits on the column, it is not a member end connection'],
  hanger_connection: ['Liên kết treo đỡ tải kéo dưới dầm, không phải liên kết đầu thanh', 'A hanger carries tension below a beam, it is not a member end connection'],
  purlin_girt_cleat: ['Bản cleat dùng cho xà gồ thành mỏng', 'The cleat is for cold-formed purlins'],
  hss_x: ['Cần nội lực của hai nhánh đối nhau; hãy mở module và nhập riêng', 'Needs the forces of two opposite branches; open the calculator and enter them'],
  hss_k_n: ['Cần nội lực của hai nhánh; hãy mở module và nhập riêng', 'Needs the forces of two branches; open the calculator and enter them'],
}
const isI = s => s?.family === 'i'; const isHollow = s => s?.family === 'shs_rhs' || s?.family === 'chs'
const up10 = v => Math.ceil(v / 10 - 1e-9) * 10
const say = v => Math.round(v * 10) / 10

/** Section and steel at a member end (mm, MPa). Null when the dimensions are not usable. */
export function sectionAt(item, x, snapshot, layoutOf) {
  if (!item?.shape?.family) return null
  let d; try { d = dimensionsAt(item, snapshot, x, layoutOf).dims } catch { return null }
  const m = item.job.material.value ?? {}
  if (item.shape.family === 'i' && (Math.abs(d.t2_mm - d.t2b_mm) > 1e-3 || Math.abs(d.tf_mm - d.tfb_mm) > 1e-3)) return null
  return { family: item.shape.family, d: d.t3_mm, bf: d.t2_mm, tf: d.tf_mm, tw: d.tw_mm, gap: d.dis_mm, Fy: m.Fy_MPa, Fu: m.Fu_MPa }
}
/** Section, station and simultaneous forces at one end. */
export function endData(item, end, context, snapshot, layoutOf) {
  const base = context.kinds[0].kind === 'base'; const L = item.length_m; const x = endStation(end, L, item.ends.faces, base)
  const usable = marks => rowsAt(item, marks).filter(r => sapCanDesign(r) && Number.isFinite(r.forces?.P))
  let rows = usable([['end', x]]); let station = x
  if (!rows.length) { // the nearest exported station stands in for a missing face
    const near = item.cases.map(r => r.station_m).reduce((a, b) => (a === null || Math.abs(b - x) < Math.abs(a - x) ? b : a), null)
    if (near !== null) { rows = usable([['end', near]]); station = near }
  }
  const worst = key => rows.reduce((a, r) => Math.max(a, Math.abs(r.forces[key])), 0)
  return { item, end, base, station, moved: Math.abs(station - x) > 1e-6, rows, section: sectionAt(item, station, snapshot, layoutOf), peak: { P: worst('P'), V2: worst('V2'), V3: worst('V3'), T: worst('T'), M2: worst('M2'), M3: worst('M3') } }
}
const ok = (more = {}) => ({ ok: true, notes: [], ...more }); const no = (vi, en) => ({ ok: false, reason: [vi, en] })
/** Moment that a simple connection may ignore: 2% of the section's yield moment, at least 0.5 kN·m. */
function smallMoment(s) { const W = isI(s) ? s.bf * s.tf * (s.d - s.tf) + s.tw * (s.d - 2 * s.tf) ** 2 / 4 : 0; return Math.max(0.5, 0.02 * W * (s?.Fy ?? 0) / 1e6) }

/** Judges one calculator at one end. `at(frame, end)` gives the data of a neighbouring member, or null when it was not read. */
export function judge(id, data, context, at) {
  const s = data.section; const kinds = context.kinds
  if (OUTSIDE[id]) return no(...OUTSIDE[id])
  if (!s || !(s.d > 0 && s.Fy > 0 && s.Fu > 0)) return no('Chưa có đủ kích thước hoặc vật liệu tại đầu này', 'Dimensions or material are missing at this end')
  if (!data.rows.length) return no('Chưa có nội lực đồng thời tại đầu này', 'No simultaneous forces at this end')
  if (kinds[0].kind === 'free') return no('Đầu tự do, không nối với cấu kiện nào', 'Free end, nothing to connect to')
  const flat = data.peak.M3 <= smallMoment(s) && data.peak.M2 <= Math.max(0.5, smallMoment(s) / 4)
  const carries = [`mô men lớn nhất ${say(data.peak.M3)} kN·m`, `largest moment ${say(data.peak.M3)} kN·m`]

  if (BASE.has(id)) {
    if (!data.base) return no('Chỉ dùng ở chân cột có gối đỡ trong SAP2000', 'Only at a member end with a SAP2000 support')
    if (id.endsWith('anchor')) return ok({ notes: [['Module chỉ kiểm tra nhóm neo; bản đế cần kiểm tra bằng module chân cột', 'Checks the anchor group only; use a column base module for the plate']] })
    if (!isI(s) && s.family !== 'shs_rhs') return no('Chân cột nhận tiết diện I/H hoặc hộp chữ nhật', 'The base accepts I/H or rectangular hollow columns')
    if (id === 'simple_base' && !flat) return no(`Chân cột khớp không nhận mô men (${carries[0]})`, `A simple base takes no moment (${carries[1]})`)
    return ok()
  }
  if (data.base) return no('Đầu này đặt trên gối: chọn module chân cột', 'This end sits on a support: choose a column base')
  if (SPLICE[id]) {
    const upright = ['column', 'parapet'].includes(data.item.role)
    if ((SPLICE[id] === 'column') !== upright) return no(upright ? 'Cấu kiện đứng dùng module nối cột' : 'Cấu kiện này dùng module nối dầm', upright ? 'Use a column splice for an upright member' : 'Use a beam splice for this member')
    const k = kinds.find(o => o.kind === 'splice') ?? (id === 'welded_beam_splice' ? kinds.find(o => o.kind === 'ridge') : null)
    if (!k) return no('Không có thanh cùng loại nối thẳng tại đầu này', 'No member of the same type continues straight at this end')
    const other = at(k.other)
    if (!isI(s) || !isI(other?.section)) return no('Nối dầm, cột chỉ nhận hai tiết diện I/H', 'Splices need I/H sections on both sides')
    if (['d', 'bf', 'tf', 'tw'].some(q => Math.abs(s[q] - other.section[q]) > 1)) return no(`Hai tiết diện khác nhau tại mối nối (d ${say(s.d)} và ${say(other.section.d)} mm)`, `The two sections differ at the splice (d ${say(s.d)} and ${say(other.section.d)} mm)`)
    if (k.kind === 'ridge') return k.other.bend > 15 ? no('Hai kèo gãy góc quá 15°', 'The rafters bend by more than 15°') : ok({ other, notes: [[`Hai kèo gãy góc ${say(k.other.bend)}°, module tính như nối thẳng`, `The rafters bend by ${say(k.other.bend)}°, checked as a straight splice`]] })
    return ok({ other })
  }
  if (MOMENT.has(id)) {
    const options = kinds.filter(o => o.kind === 'to_column' || (o.kind === 'from_column' && data.item.role === 'column')); if (!options.length) return no('Cần một dầm hoặc kèo nối vào cột tại đầu này', 'Needs a beam or rafter framing into a column at this end')
    let seen = null
    for (const k of options) {
      const other = at(k.other); seen ??= other; if (!isI(s) || !isI(other?.section) || !other.rows.length) continue
      const [beam, column] = k.kind === 'to_column' ? [data, other] : [other, data]; const atEnd = k.kind === 'to_column' ? k.other.at !== 'span' : true
      const top = atEnd && column.end === 'J'
      return ok({ beam, column, top, notes: [['Module coi dầm vuông góc với cánh cột và uốn trong mặt phẳng trục mạnh của cột', 'The beam is taken normal to the column flange, bending about the column major axis'],
        ...(top ? [['Đỉnh cột lấy ngang mép cánh kèo', 'The column top is taken level with the rafter flange']] : [])] })
    }
    return !isI(s) || (seen && !isI(seen.section)) ? no('Liên kết mô men cần dầm và cột đều là I/H', 'A moment connection needs an I/H beam and an I/H column') : no('Chưa đọc tiết diện và nội lực của thanh nối vào', 'Section and forces of the joined member were not read')
  }
  if (SHEAR.has(id)) {
    if (!isI(s)) return no('Liên kết chịu cắt cần dầm I/H', 'A shear connection needs an I/H beam')
    const k = kinds.find(o => ['to_column', 'joint'].includes(o.kind)); if (!k) return no('Cần một dầm nối vào cột hoặc dầm đỡ', 'Needs a beam framing into a column or a girder')
    if (!flat) return no(`Liên kết khớp không nhận mô men (${carries[0]})`, `A simple connection takes no moment (${carries[1]})`)
    if (id !== 'shear_tab' && data.peak.P > Math.max(1, 0.1 * data.peak.V2)) return no(`Module chỉ xét lực cắt, đầu này có lực dọc ${say(data.peak.P)} kN`, `Checks shear only, this end has ${say(data.peak.P)} kN axial force`)
    const other = at(k.other); if (!other?.section) return no('Chưa đọc tiết diện của cấu kiện đỡ', 'The supporting section was not read')
    return ok({ support: other })
  }
  if (HSS.has(id)) {
    const k = kinds.find(o => o.other && isHollow(at(o.other)?.section)); const chord = k && at(k.other)
    if (!chord) return no('Thanh nhận phải là RHS, SHS hoặc CHS', 'The receiving member must be RHS, SHS or CHS')
    if (id === 'hss_t_y') return !isHollow(s) ? no('Thanh nhánh phải là RHS, SHS hoặc CHS', 'The branch must be RHS, SHS or CHS') : s.family !== chord.section.family ? no('Nhánh và thanh cánh phải cùng loại, cùng tròn hoặc cùng chữ nhật', 'Branch and chord must both be round or both rectangular') : ok({ chord, theta: k.other.bend })
    if (isHollow(s)) return no('Module bản thép trên HSS dùng cho dầm có bản nối', 'Plate on HSS is for a beam with a connecting plate')
    return flat ? ok({ chord, notes: [['Chỉ kiểm tra thành ống và đường hàn của bản; bu lông vào bụng dầm kiểm tra bằng module bản bụng', 'Checks the HSS wall and the plate weld only; check the bolts to the beam web with the shear plate']] }) : no(`Bản đơn trên HSS không nhận mô men (${carries[0]})`, `A single plate on HSS takes no moment (${carries[1]})`)
  }
  // Bracing: axial members only.
  const fits = { brace_gusset: ['angle', 'double_angle', 'tee', 'channel'], hss_slotted_gusset: ['chs', 'shs_rhs'], clevis_pin: ['circle'] }[id]
  if (!fits) return no('Chưa có quy tắc cho module này', 'No rule for this calculator')
  if (!fits.includes(s.family)) return no({ brace_gusset: 'Dùng cho giằng thép góc, chữ T hoặc U', hss_slotted_gusset: 'Dùng cho giằng RHS, SHS hoặc CHS', clevis_pin: 'Dùng cho thanh kéo tròn đặc' }[id], { brace_gusset: 'For angle, tee or channel braces', hss_slotted_gusset: 'For RHS, SHS or CHS braces', clevis_pin: 'For round tie rods' }[id])
  if (!flat || data.peak.V2 > Math.max(1, 0.1 * data.peak.P)) return no(`Liên kết giằng chỉ nhận lực dọc (${carries[0]}, lực cắt ${say(data.peak.V2)} kN)`, `A brace connection takes axial force only (${carries[1]}, shear ${say(data.peak.V2)} kN)`)
  if (id === 'clevis_pin') return ok()
  const near = kinds.filter(k => k.other).map(k => ({ role: k.other.role, ...at(k.other) })); const column = near.find(o => o.role === 'column' && isI(o.section)); const beam = near.find(o => o.role !== 'column' && isI(o.section))
  return column && beam ? ok({ column, beam }) : no('Bản mã góc cần cả dầm và cột I/H tại nút', 'A corner gusset needs an I/H beam and an I/H column at the joint')
}

// ---- input from SAP2000 ----
const caseName = r => [r.output_case, r.step_type, r.step_num || ''].filter(Boolean).join(' ').slice(0, 60)
const FORCE = { M: 'M3', V: 'V2', N: 'P', Mip: 'M3', Mop: 'M2' }
const sameCase = (a, b) => a.output_case === b.output_case && a.step_type === b.step_type && a.step_num === b.step_num
function put(form, prefix, s, keys = ['d', 'bf', 'tf', 'tw', 'Fy', 'Fu']) { if (form[prefix]) for (const k of keys) if (k in form[prefix] && s[k] > 0) form[prefix][k] = s[k] }
function hollow(form, prefix, s) { if (s.family === 'chs') form[prefix].D = s.d; else Object.assign(form[prefix], { H: s.d, B: s.bf }); Object.assign(form[prefix], { t: s.tw, Fy: s.Fy, Fu: s.Fu }) }
function connectedAngle(s) { // distance from the connected face to the centroid
  const { d, bf: w, tf, tw } = s; if (s.family === 'tee') { const a = w * tf; const b = (d - tf) * tw; return { x: (a * tf / 2 + b * (tf + (d - tf) / 2)) / (a + b), Ag: a + b, t: tf, width: w } }
  if (s.family === 'channel') { const a = d * tw; const b = 2 * (w - tw) * tf; return { x: (a * tw / 2 + b * (tw + (w - tw) / 2)) / (a + b), Ag: a + b, t: tw, width: d } }
  const n = s.family === 'double_angle' ? 2 : 1; const leg = n === 2 ? (w - s.gap) / 2 : w; const a = d * tw; const b = (leg - tw) * tw; return { x: (a * tw / 2 + b * (tw + (leg - tw) / 2)) / (a + b), Ag: n * (a + b), t: n * tw, width: d }
}
/** Column forces at the joint for the panel zone; the opposite beam and the relieving column shear stay 0 on the safe side. */
const columnAxial = (column, r) => Math.max(0, ...column.rows.filter(k => sameCase(k, r)).map(k => Math.abs(k.forces.P)))

/** The calculators keep 200 cases at most: beyond that the extremes and the largest combined rows stay. */
export function limitCases(cases, keys, most = 200) {
  const unique = [...new Map(cases.map(c => [keys.map(k => c[k]).join('|'), c])).values()]; if (unique.length <= most) return unique
  const top = Object.fromEntries(keys.map(k => [k, Math.max(1e-9, ...unique.map(c => Math.abs(c[k])))])); const weight = c => keys.reduce((s, k) => s + Math.abs(c[k]) / top[k], 0)
  return [...new Set([...extremes(unique, keys), ...unique.toSorted((a, b) => weight(b) - weight(a))])].slice(0, most)
}
export function fillForm(id, data, fit, method) {
  const form = rawForm(id, data, fit, method); form.cases = limitCases(form.cases, id === EXTENDED ? ['M', 'V', 'N'] : CALCULATORS[id].loads.map(l => l[0])); return form
}
/** New forces and member sections in an existing form; every size the user chose is kept. */
export function refreshForm(old, next) {
  const form = plain(old); form.method = next.method; form.cases = next.cases
  for (const g of ['beam', 'column', 'chord', 'branch', 'brace', 'support']) for (const k of ['d', 'bf', 'tf', 'tw', 'k', 'A', 'Ag', 'x', 'width', 't', 'B', 'H', 'D', 'theta', 'Fy', 'Fu', 'P', 'top', 'end', 'shape']) if (next[g] && k in next[g]) form[g][k] = next[g][k]
  return form
}
function rawForm(id, data, fit, method) {
  if (id === EXTENDED) {
    const form = endPlateForm(); const { beam, column } = fit; form.method = method; put(form, 'beam', beam.section); put(form, 'column', column.section)
    Object.assign(form.column, { k: column.section.tf, top: fit.top ? 0 : null, P: Math.max(...column.rows.map(r => Math.abs(r.forces.P)), 0) })
    form.plate.bp = up10(Math.max(beam.section.bf + 25, form.plate.g + 100)); form.cases = beam.rows.map(r => ({ name: caseName(r), M: r.forces.M3, V: r.forces.V2, N: r.forces.P, Vc: 0 }))
    return form
  }
  const c = CALCULATORS[id]; const form = defaults(c); form.method = method; const s = data.section; const source = fit.beam && MOMENT.has(id) ? fit.beam : data
  if (MOMENT.has(id)) {
    put(form, 'beam', fit.beam.section); put(form, 'column', fit.column.section); const k = fit.column.section
    Object.assign(form.column, { k: k.tf, A: Math.round(2 * k.bf * k.tf + (k.d - 2 * k.tf) * k.tw), end: fit.top ? 1 : 0 })
    if (form.plate?.b) form.plate.b = id === 'bolted_flange_plate' ? up10(fit.beam.section.bf) : form.plate.b
  } else if (SHEAR.has(id)) { put(form, 'beam', s); if ('k' in form.beam) form.beam.k = s.tf; Object.assign(form.support, { t: isI(fit.support.section) ? fit.support.section[fit.support.item.role === 'column' ? 'tf' : 'tw'] : fit.support.section.tw, Fy: fit.support.section.Fy, Fu: fit.support.section.Fu }) } else if (SPLICE[id]) { put(form, 'beam', s); if (form.plate?.b) form.plate.b = up10(s.bf) } else if (BASE.has(id) && form.column) {
    put(form, 'column', s, ['d', 'bf', 'tf', 'tw', 'Fy']); form.column.shape = isI(s) ? 'I' : 'HSS'; if (!isI(s)) form.column.tf = s.tw
    // Starting plate around the column; rods outside the flanges, or between them for a simple base of an I section.
    const p = form.plate; const simple = id === 'simple_base'; const inside = simple && isI(s); if (!inside) p.edge = 60
    p.N = up10(inside ? s.d + 60 : s.d + 2 * (p.edge + 60)); p.B = up10(Math.max(s.bf + 60, 300)); p.s = Math.min(p.s, up10(p.B - 120))
    // The bars of a simple base have to stand close to the anchors, so its pedestal starts smaller.
    const fitting = inside && boltsInside(s, p); if (fitting) { form.rod.d = fitting.d; p.g = fitting.g; p.p = fitting.p }
    const around = simple ? 180 : 400; form.conc.N = Math.max(form.conc.N, p.N + around); form.conc.B = Math.max(form.conc.B, p.B + around)
  } else if (HSS.has(id)) {
    form.shape = fit.chord.section.family === 'chs' ? 'ROUND' : 'RECT'; hollow(form, 'chord', fit.chord.section)
    if (form.branch) { hollow(form, 'branch', s); form.branch.theta = Math.max(30, Math.min(90, Math.round(fit.theta))) }
  } else if (id === 'hss_slotted_gusset') { form.shape = s.family === 'chs' ? 'ROUND' : 'RECT'; hollow(form, 'brace', s); put(form, 'beam', fit.beam.section); put(form, 'column', fit.column.section) } else if (id === 'brace_gusset') { const a = connectedAngle(s); Object.assign(form.brace, { Ag: Math.round(a.Ag), t: a.t, x: Number(a.x.toFixed(1)), width: a.width, Fy: s.Fy, Fu: s.Fu }); put(form, 'beam', fit.beam.section); put(form, 'column', fit.column.section) }
  for (const g of ['beam', 'column']) if ((id === 'brace_gusset' || id === 'hss_slotted_gusset') && form[g] && 'k' in form[g]) form[g].k = fit[g].section.tf
  form.cases = source.rows.map(r => ({ name: caseName(r), ...Object.fromEntries(c.loads.map(([k]) => {
    if (k === 'Pc') return [k, columnAxial(fit.column, r)]
    if (k === 'P0' || k === 'M0') { const chord = fit.chord.rows.filter(q => sameCase(q, r)); return [k, chord.length ? (k === 'P0' ? Math.min(...chord.map(q => q.forces.P)) : Math.max(...chord.map(q => Math.abs(q.forces.M3)))) : 0] }
    return [k, FORCE[k] ? r.forces[FORCE[k]] : 0]
  })) }))
  return form
}
/** Rows that hold the extremes of each load, enough to size the parts quickly. */
function extremes(cases, keys) { const kept = new Set(); for (const k of keys) for (const pick of [(a, b) => b[k] > a[k], (a, b) => b[k] < a[k]]) kept.add(cases.reduce((a, b) => (pick(a, b) ? b : a))); return [...kept] }
const plain = v => JSON.parse(JSON.stringify(v))
/** Sizes the parts; when the column still fails, tries again with continuity plates and keeps the better result. */
export function sizeForm(id, form) {
  const first = sizeParts(id, form); if (!MOMENT.has(id)) return first
  const before = checkForm(id, first); if (before.verdict !== 'FAIL') return first
  const next = plain(first); const c = next.column; const b = Math.floor((c.bf - c.tw) / 2 / 5) * 5; const t = Math.ceil(Math.max(next.beam.tf, b / 15) / 2) * 2
  Object.assign(c, id === EXTENDED ? { continuity: true, bs: b, ts: t, Fys: c.Fy } : { stiff: true, bs: b, ts: t, Fys: c.Fy })
  const stiff = sizeParts(id, next); const after = checkForm(id, stiff); return after.status === 'COMPUTED' && after.ratio < before.ratio ? stiff : first
}
function sizeParts(id, form) {
  if (id === EXTENDED) { const p = propose({ ...plain(form), cases: extremes(form.cases, ['M', 'N', 'V']) }); return p ? { ...p, cases: form.cases } : form }
  const c = CALCULATORS[id]; const r = autosize(c, { ...plain(form), cases: extremes(form.cases, c.loads.map(l => l[0])) }); return r.form ? { ...r.form, cases: form.cases } : form
}
/** Result in one shape for every calculator: status, verdict, largest ratio and the check that governs. */
export function checkForm(id, form) {
  let r; try { r = id === EXTENDED ? calculateEndPlate(plain(form)) : compute(CALCULATORS[id], plain(form)) } catch (error) { return { status: 'INPUT_REQUIRED', missing: [error.message] } }
  if (r.status !== 'COMPUTED') return { status: r.status, missing: r.missing ?? [] }
  const g = r.governing; const failed = r.detail.filter(d => d.status === 'FAIL')
  return { status: 'COMPUTED', verdict: r.verdict, ratio: g?.ratio ?? null, check: g?.label ?? CHECK_TEXT[g?.id] ?? null, clause: g?.clause ?? null, case: g?.case ?? null, failedRules: failed.map(d => d.label ?? DETAIL_TEXT[d.id]) }
}
/** Forces the calculators do not take; shown so that they are not overlooked. */
export function leftOver(id, data) {
  const used = new Set(['P', 'V2', 'M3']); if (SHEAR.has(id) && id !== 'shear_tab') used.delete('P'); if (id === 'hss_t_y') used.add('M2')
  return Object.entries(data.peak).filter(([k, v]) => !used.has(k) && v > 0.5).map(([k, v]) => `${k} = ${say(v)} ${k.startsWith('M') || k === 'T' ? 'kN·m' : 'kN'}`)
}
export { read, write }
