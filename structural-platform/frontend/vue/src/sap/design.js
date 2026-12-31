/** Automatic choice of the member calculator, positions, lengths and the governing combination. The strength engines are passed in. */
import { sapCanDesign, sapEndData, sapStationChoices } from '../components/memberSap.js'
import { runLength } from './joints.js'

export const FAMILIES = {
  i: { types: ['i_wide_flange'], label: ['I/H đối xứng', 'Symmetric I/H'] }, shs_rhs: { types: ['tube'], label: ['RHS, SHS', 'RHS, SHS'] }, chs: { types: ['pipe'], label: ['CHS', 'CHS'] },
  tee: { types: ['tee'], label: ['Thép chữ T', 'Tee'] }, channel: { types: ['channel'], label: ['Thép chữ U', 'Channel'] }, angle: { types: ['angle'], label: ['Thép góc V', 'Angle'] },
  double_angle: { types: ['double_angle'], label: ['Hai thép góc', 'Double angle'] }, circle: { types: ['circular'], label: ['Thép tròn đặc', 'Round bar'] },
}
const familyOf = key => Object.keys(FAMILIES).find(k => FAMILIES[k].types.includes(key)) ?? null
const positive = v => typeof v === 'number' && Number.isFinite(v) && v > 0
const same = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol
const field = (block, name) => (['ok', 'empty'].includes(block?.status) ? Object.entries(block.data || {}).find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1] : undefined)

/** Shape family of a SAP2000 section. A nonprismatic property is read through to the prismatic sections inside it. */
export function sectionFamily(sections, name) {
  const type = key => { const s = sections[key]; return s?.section_type?.key ?? s?.type ?? null }
  const kind = type(name); if (!kind) return { family: null, reason: ['Chưa đọc được tiết diện', 'Section not read'] }
  if (kind !== 'nonprismatic') { const family = familyOf(kind); return family ? { family, parts: [name] } : { family: null, reason: [`Chưa có module cho dạng tiết diện ${kind}`, `No calculator for section type ${kind}`] } }
  const parts = [...new Set((sections[name].segments?.length ? sections[name].segments.flatMap(s => [s.start_section, s.end_section]) : (sections[name].components ?? []).map(c => c.name ?? c)))]
  const families = [...new Set(parts.map(p => familyOf(type(p))))]
  if (!parts.length || families.includes(null)) return { family: null, parts, reason: ['Tiết diện nonprismatic chứa dạng chưa có module', 'The nonprismatic section contains a type without a calculator'] }
  return families.length === 1 ? { family: families[0], parts } : { family: null, parts, reason: ['Tiết diện nonprismatic ghép nhiều dạng khác nhau', 'The nonprismatic section mixes different types'] }
}
/** Lengths in metres. Order: member value, type value, SAP2000 overwrite × frame length, straight run of the same member type. */
export function memberLengths(member, list, overwrites, typeLengths = {}, own = {}) {
  const run = runLength(member, list).L; const out = {}
  for (const [key, index] of [['Lx', 18], ['Ly', 19], ['Lb', 20]]) {
    const o = Array.isArray(overwrites) ? overwrites.find(k => k.item === index) : null; const ratio = field(o, 'Value')
    out[key] = positive(own[key]) ? { value: own[key], source: 'member' } : positive(typeLengths[key]) ? { value: typeLengths[key], source: 'type' }
      : field(o, 'ProgDet') === false && positive(ratio) ? { value: ratio * member.length_m, source: 'sap' } : { value: run, source: 'run' }
  }
  out.Lz = positive(own.Lz) ? { value: own.Lz, source: 'member' } : positive(typeLengths.Lz) ? { value: typeLengths.Lz, source: 'type' } : { value: Math.max(out.Ly.value, out.Lb.value), source: 'max' }
  return out
}
export const lengthSourceText = {
  member: ['nhập cho cấu kiện', 'entered for the member'], type: ['nhập cho loại cấu kiện', 'entered for the member type'], sap: ['SAP2000 overwrite', 'SAP2000 overwrite'],
  run: ['cả đoạn thanh thẳng hàng', 'whole straight run'], max: ['lớn hơn của Ly, Lb', 'larger of Ly, Lb'],
}

// ---- positions ----
export const defaultPositions = () => ({ start: true, middle: true, end: true, custom: '', all: true })
/** "0.25L; 3.2": fractions of the length or metres from End I. Null for text that cannot be read or lies outside the member. */
export function parsePositions(text, L) {
  const parts = String(text ?? '').split(/[;\s]+/).filter(Boolean)
  const values = parts.map(p => { const k = /^(\d+(?:[.,]\d+)?)(L?)$/i.exec(p); if (!k) return NaN; const v = Number(k[1].replace(',', '.')); return k[2] ? v * L : v })
  return values.every(v => Number.isFinite(v) && v >= 0 && v <= L + 1e-9) ? values : null
}
/** Station of an end: the joint itself at a base, otherwise the face of the rigid end offset when SAP2000 has one. */
export const endStation = (end, L, faces, base) => (end === 'I' ? (base ? 0 : faces?.i ?? 0) : base ? L : faces?.end ?? L)
export function positionMarks(settings, L, faces, bases = {}) {
  const marks = []
  if (settings.start) marks.push(['start', endStation('I', L, faces, bases.I)])
  if (settings.middle) marks.push(['middle', L / 2])
  for (const x of parsePositions(settings.custom, L) ?? []) marks.push(['custom', x])
  if (settings.end) marks.push(['end', endStation('J', L, faces, bases.J)])
  return marks
}
/** Force vectors at the marks (interpolated only between neighbouring stations of one element), plus the other stations when asked. */
export function rowsAt(item, marks, all = false, [from, to] = [-Infinity, Infinity]) {
  const rows = sapStationChoices({ members: [{ frame: item.frame, length: { value: item.length_m }, ends: item.ends }], cases: item.cases }, { rows: item.rows }, marks)
  const near = r => marks.find(([, x]) => Math.abs(r.station_m - x) <= 1e-6)?.[0]
  const out = []
  for (const r of rows) { const mark = near(r); if (mark) out.push({ ...r, mark }); else if (all && r.station_m >= from - 1e-6 && r.station_m <= to + 1e-6) out.push({ ...r, mark: 'station' }) }
  return out
}

// ---- preparation ----
/** One item per member with its section, material, lengths, end data and force rows. Nothing is calculated here. */
export function prepareMembers({ snapshot, dataset, list, handoff, method, lengths = {}, own = {} }) {
  const job = handoff.prepareDesignJob({ snapshot, dataset, method, frames: list.selected, referenceLengthConfirmed: true })
  const cases = Map.groupBy(job.cases, r => r.frame); const rows = Map.groupBy(dataset.rows, r => r.frame)
  return job.members.map(m => {
    const base = list.all.find(f => f.frame === m.frame); const raw = snapshot.members.find(x => x.frame === m.frame)
    return { ...base, job: m, shape: sectionFamily(snapshot.sections, m.section), lengths: memberLengths(base, list.all, raw?.data?.design_overwrites, lengths[base.role], own[m.frame]),
      ends: sapEndData(raw?.data?.assignments, base.length_m), cases: cases.get(m.frame) ?? [], rows: rows.get(m.frame) ?? [], header: { ...job, members: null, cases: null } }
  })
}
const singlePart = item => { const s = item.job.nonprismatic_segments ?? []; const names = new Set(s.flatMap(k => [k.start_section, k.end_section])); return names.size === 1 ? [...names][0] : null }
/** Station where the section changes abruptly: both sides are checked with the same forces. */
function steps(member, layoutOf) {
  if (member.section_type?.key !== 'nonprismatic') return []
  const layout = layoutOf(member)
  return layout.slice(1).filter((s, i) => s.start_section !== layout[i].end_section).map(s => s.start_m)
}
const bothSides = (rows, xs, L) => rows.flatMap(r => { const x = xs.find(v => Math.abs(v - r.station_m) <= 1e-3); return x === undefined ? [r] : [Math.max(0, x - 1e-4), Math.min(L, x + 1e-4)].map(v => ({ ...r, station_m: v })) })

function memberForEngine(item, snapshot) {
  const m = structuredClone(item.job); const part = m.section_type?.key === 'nonprismatic' ? singlePart(item) : null; const L = item.lengths
  for (const [key, own] of [['major', 'Lx'], ['minor', 'Ly'], ['ltb', 'Lb']]) m.unbraced_lengths[key] = { value: L[own].value, unit: 'm', source: L[own].source, status: 'provided' }
  if (part) { const s = snapshot.sections[part]; m.section_type = structuredClone(s.section_type); m.geometry = { value: structuredClone(s.i_dimensions_mm ?? null), unit: 'mm', source: `SAP2000 ${part}`, status: 'provided' }; m.wrapped_section = part }
  return m
}
const clauseOf = (checks, ratio) => checks.find(c => Number.isFinite(c.utilization) && same(c.utilization, ratio, 1e-12))
async function designI(item, rows, { engines, method, snapshot, onProgress }) {
  const member = memberForEngine(item, snapshot); const cases = bothSides(rows, steps(member, engines.report.nonprismaticSegmentLayout), item.length_m)
  const options = () => ({ cbMode: 'CONSERVATIVE', unstiffenedConfirmed: true, lz_m: item.lengths.Lz.value, lz_source: item.lengths.Lz.source })
  const groups = await engines.report.calculateReport({ ...item.header, method, members: [member], cases }, { rows: item.rows }, options, engines.factors, onProgress)
  const out = groups.flatMap(g => g.rows.map(r => ({ row: cases[r.index], ratio: Number.isFinite(r.utilization) ? r.utilization : null, check: Object.entries(r.checks).find(([, v]) => v === r.utilization)?.[0] ?? null, blocked: r.blocked, reference: Boolean(r.reference), reason: r.reason })))
  let best = null
  for (const g of groups) { const u = g.governing?.calculated_utilization; if (Number.isFinite(u) && !(best && best.calculated_utilization >= u)) best = g.governing }
  const top = best && clauseOf(best.result.member_compliance.checks, best.calculated_utilization)
  return { rows: out, governing: best && { row: cases[best.index], ratio: best.calculated_utilization, check: top?.key ?? null, clause: top?.clause ?? null, failed: best.calculated_utilization > 1 }, detail: best && { kind: 'i', packet: best.packet, result: best.result, reference: Boolean(best.reference) } }
}

export const defaultModuleSettings = () => ({ fabrication: 'ERW', connector: 'welded', spacing: 500, angleMode: 'centroid', braced: false, reverse: true })
/** Dimensions at a station. Between two different sections the values vary linearly; the result is then only a reference. */
export function dimensionsAt(item, snapshot, x, layoutOf) {
  const dims = name => snapshot.sections[name]?.dimensions_mm ?? {}
  if (item.job.section_type?.key !== 'nonprismatic') return { dims: dims(item.job.section), tapered: false }
  const one = singlePart(item); if (one) return { dims: dims(one), tapered: false }
  const s = layoutOf(item.job).find(k => x <= k.end_m + 1e-9) ?? null; if (!s) throw Error('Nonprismatic: station has no mapped segment.')
  const a = dims(s.start_section); const b = dims(s.end_section); const w = Math.min(1, Math.max(0, (x - s.start_m) / s.span_m))
  return { dims: Object.fromEntries(Object.keys(a).map(k => [k, a[k] + ((b[k] ?? NaN) - a[k]) * w])), tapered: s.start_section !== s.end_section }
}
const uniform = d => (positive(d.tf_mm) && positive(d.tw_mm) && !same(d.tf_mm, d.tw_mm) ? null : positive(d.tf_mm) ? d.tf_mm : d.tw_mm)
/** SAP2000 forces (P, V2, V3, T, M2, M3) and dimensions as input of one component calculator (mm, MPa, kN, kN·m). */
export function componentInput(family, d, material, lengths, L, forces, method, settings) {
  const mm = k => lengths[k].value * 1000; const base = { method, profile: family, fy: material.Fy_MPa, fu: material.Fu_MPa, n: forces.P, mx: forces.M3, my: forces.M2, vx: forces.V3, vy: forces.V2, torque: forces.T }
  const wall = () => { const t = uniform(d); if (!positive(t)) throw Error('tf ≠ tw'); return t }
  if (family === 'shs_rhs') return { ...base, fabrication: settings.fabrication, height: d.t3_mm, width: d.t2_mm, tn: wall(), klx: mm('Lx'), kly: mm('Ly') }
  if (family === 'chs') return { ...base, fabrication: settings.fabrication, diameter: d.t3_mm, tn: d.tw_mm, klx: mm('Lx'), kly: mm('Ly'), length: L * 1000, lv: L * 1000 }
  if (family === 'circle') return { ...base, diameter: d.t3_mm, klx: mm('Lx'), kly: mm('Ly') }
  if (family === 'angle') return { ...base, depth: d.t3_mm, width: d.t2_mm, thickness: wall(), lb: mm('Lb'), length: Math.max(mm('Lx'), mm('Ly')), angleMode: settings.angleMode, braced: settings.braced }
  if (family === 'double_angle') return { ...base, depth: d.t3_mm, width: (d.t2_mm - d.dis_mm) / 2, thickness: wall(), distance: d.dis_mm, spacing: settings.spacing, connector: settings.connector, klx: mm('Lx'), kly: mm('Ly'), lb: mm('Lb'), reverse: settings.reverse }
  return { ...base, depth: d.t3_mm, width: d.t2_mm, web_thickness: d.tw_mm, flange_thickness: d.tf_mm, klx: mm('Lx'), kly: mm('Ly'), lb: mm('Lb'), ...(family === 'channel' ? { klz: mm('Lz') } : { reverse: settings.reverse }) }
}
const BOTH_SIGNS = new Set(['tee', 'double_angle', 'angle'])
async function designOther(item, rows, { engines, method, snapshot, settings, onProgress }) {
  const { family } = item.shape; const hollow = ['chs', 'shs_rhs'].includes(family); const layoutOf = engines.report.nonprismaticSegmentLayout
  const cases = bothSides(rows, steps(item.job, layoutOf), item.length_m); const out = []; let governing = null; let detail = null
  for (const [i, row] of cases.entries()) {
    const entry = { row, ratio: null, check: null, blocked: true, reference: false, reason: '' }
    try {
      if (!sapCanDesign(row)) throw Error('Envelope/modal/nonconcurrent vector: choose a concurrent constituent case/combo/step.')
      const { dims, tapered } = dimensionsAt(item, snapshot, row.station_m, layoutOf); entry.reference = tapered
      // The sign of M3 against the free edge of these shapes is not proven by the SAP2000 data, so both signs are checked.
      for (const sign of BOTH_SIGNS.has(family) && row.forces.M3 ? [1, -1] : [1]) {
        const input = componentInput(family, dims, item.job.material.value ?? {}, item.lengths, item.length_m, { ...row.forces, M3: sign * row.forces.M3 }, method, settings)
        const r = await (hollow ? engines.calculateHss(input) : engines.calculateOpen(input))
        const found = [...r.rows.map(k => ({ id: k.id, clause: k.clause, ratio: k.ratio })), ...(r.interaction ? [{ id: 'interaction', ...r.interaction }] : [])].filter(k => Number.isFinite(k.ratio)).sort((a, b) => b.ratio - a.ratio)[0]
        // Pu needs the net area at the bolt holes, which belongs to the connection at the member end.
        const missing = r.rows.filter(k => k.ratio === null && k.demand > 0 && k.id !== 'Pu').map(k => `${k.id} (${k.clause})`); const loads = [input.n, input.mx, input.my].filter(Boolean).length
        entry.blocked = missing.length > 0 || (!r.interaction && loads > 1); entry.reason = [...missing, ...(!r.interaction && loads > 1 ? ['H1/H2/H3'] : [])].join(', ')
        if (found && !(entry.ratio >= found.ratio)) { entry.ratio = found.ratio; entry.check = found.id; entry.clause = found.clause }
        if (found && !(governing?.ratio >= found.ratio)) { governing = { row, ratio: found.ratio, check: found.id, clause: found.clause, failed: found.ratio > 1 }; detail = { kind: 'other', family, input, reference: tapered } }
      }
    } catch (error) { entry.reason = error.message }
    out.push(entry); if (i % 20 === 0) { onProgress(i + 1, cases.length); await new Promise(r => setTimeout(r, 0)) }
  }
  return { rows: out, governing, detail }
}

/** Checks one member at the chosen positions over all given rows and keeps the most dangerous case. */
export async function designMember(item, { engines, method, positions, bases, snapshot, settings = defaultModuleSettings(), onProgress = () => {} }) {
  const none = (status, reason) => ({ frame: item.frame, status, reason, governing: null, combos: [], blocked: 0, checked: 0, blockedReasons: [], detail: null })
  if (!item.shape.family) return none('UNSUPPORTED', item.shape.reason)
  if (parsePositions(positions.custom, item.length_m) === null) return none('INPUT', ['Vị trí tùy chọn không đọc được hoặc nằm ngoài cấu kiện', 'The custom positions cannot be read or lie outside the member'])
  const L = item.length_m; const range = ['I', 'J'].map(e => endStation(e, L, item.ends.faces, bases[e])) // stations inside a rigid end offset are not design sections
  const all = rowsAt(item, positionMarks(positions, L, item.ends.faces, bases), positions.all, range); const rows = all.filter(r => r.concurrency !== 'missing')
  if (!rows.length) return none('INPUT', ['Không có nội lực tại các vị trí đã chọn', 'No forces at the chosen positions'])
  const run = item.shape.family === 'i' ? designI : designOther
  let done
  try { done = await run(item, rows, { engines, method, snapshot, settings, onProgress }) } catch (error) { return none('INPUT', [error.message, error.message]) }
  const combos = [...Map.groupBy(done.rows, r => r.row.output_case)].map(([name, list]) => { const top = list.reduce((a, b) => ((b.ratio ?? -1) > (a.ratio ?? -1) ? b : a)); return { name, ratio: top.ratio, check: top.check, station: top.row.station_m, blocked: list.filter(r => r.blocked).length } }).sort((a, b) => (b.ratio ?? -1) - (a.ratio ?? -1))
  const marks = [...Map.groupBy(done.rows, r => r.row.mark)].map(([mark, list]) => ({ mark, ratio: list.reduce((a, r) => Math.max(a, r.ratio ?? -1), -1), station: list[0].row.station_m }))
  const blocked = done.rows.filter(r => r.blocked && !(r.reference && r.ratio !== null)); const reasons = new Map(); for (const r of blocked) reasons.set(r.reason, (reasons.get(r.reason) ?? 0) + 1)
  const reference = done.rows.some(r => r.reference); const missing = all.length - rows.length
  const status = done.governing?.failed ? 'FAIL' : !done.governing ? 'INPUT' : blocked.length || reference || missing ? 'REVIEW' : 'PASS'
  return { frame: item.frame, status, reason: null, governing: done.governing, combos, marks, checked: done.rows.length, blocked: blocked.length, missing, reference, blockedReasons: [...reasons].map(([text, count]) => ({ text, count })), detail: done.detail }
}
