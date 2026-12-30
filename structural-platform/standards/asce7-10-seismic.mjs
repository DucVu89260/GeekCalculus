// ASCE 7-10 seismic workspace without a server: same rules, messages and result
// fields as backend/laravel/app/Services/Seismic. Change both together;
// tests/seismic-parity.test.js compares this file with recorded PHP results.
import { tables, need, number } from './asce7-10-seismic-rules.mjs'

const text = v => String(v ?? '').trim()
const has = v => v !== null && v !== undefined
const fields = v => (v && typeof v === 'object' ? v : {})
const list = v => (Array.isArray(v) ? v : Object.values(fields(v)))

function interpolate(v, xs, ys) {
  if (v <= xs[0]) return ys[0]
  for (let i = 1; i < xs.length; i++) if (v <= xs[i]) return ys[i - 1] + (ys[i] - ys[i - 1]) * (v - xs[i - 1]) / (xs[i] - xs[i - 1])
  return ys.at(-1)
}

export function siteClass(p) {
  const mode = p.site_method ?? 'manual'
  need(text(p.hazard_source) !== '', 'Ss/S1 authoritative source is required')
  need(text(p.site_source) !== '', 'Geotechnical/site-class source is required')
  let cls = p.site_class ?? '', average = null
  if (mode !== 'manual') {
    need(['N', 'Vs'].includes(mode), 'Site method must be manual, N or Vs')
    need(p.profile_screened === true, 'Geotechnical F and soft-clay E screening must be confirmed')
    let depth = 0, denominator = 0
    for (const layer of list(p.layers)) {
      const top = number(layer.top, 'Layer top'), bottom = number(layer.bottom, 'Layer bottom')
      need(Math.abs(top - depth) < 0.0001 && bottom > top && bottom <= 30.0001, 'Profile must be continuous from 0 to exactly 30m without gaps/overlaps')
      let value = number(layer.value, mode, 0, true)
      // 20.4.2: field ASTM D1586 N, capped at 100; no energy/overburden correction.
      if (mode === 'N') value = Math.min(100, value)
      denominator += (bottom - top) / value
      depth = bottom
    }
    need(Math.abs(depth - 30) < 0.0001, 'A complete 30m profile is required')
    average = 30 / denominator
    cls = mode === 'N' ? (average > 50 ? 'C' : average >= 15 ? 'D' : 'E')
      : average > 1524 ? 'A' : average > 762 ? 'B' : average > 365.76 ? 'C' : average >= 182.88 ? 'D' : 'E'
    if ('AB'.includes(cls)) need(p.rock_confirmed === true, 'Rock A/B requires geotechnical confirmation, soil-cover and continuity checks (20.1/20.3.4–5)')
  }
  need(['A', 'B', 'C', 'D', 'E', 'F'].includes(cls), 'Unknown site class')
  if (p.site_f === true) cls = 'F'
  else if (p.soft_clay_e === true) cls = 'E'
  return { class: cls, method: mode, average, depth_m: mode === 'manual' ? null : 30, review_required: cls === 'F' || Boolean(p.site_specific), reference: '§20.1–20.4; Table 20.3-1', provenance: { hazard: p.hazard_source, site: p.site_source } }
}

export function spectrum(p, site) {
  const ss = number(p.Ss, 'Ss', 0, true), s1 = number(p.S1, 'S1', 0, true), tl = number(p.TL, 'TL', 0, true)
  need(text(p.TL_source) !== '', 'TL source required')
  if (site.review_required) return { status: 'REVIEW_REQUIRED', reason: 'Site-specific Chapter 21 study required; generic spectrum disabled.', reference: '§11.4.7; §20.3.1' }
  const tableFa = interpolate(ss, tables.Fa.x, tables.Fa[site.class]), tableFv = interpolate(s1, tables.Fv.x, tables.Fv[site.class])
  let fa = tableFa, fv = tableFv
  const override = has(p.Fa_override) || has(p.Fv_override)
  if (override) {
    need(text(p.coefficient_source) !== '' && text(p.coefficient_reason) !== '', 'Coefficient override requires source and reason')
    if (has(p.Fa_override)) fa = number(p.Fa_override, 'Fa override', 0, true)
    if (has(p.Fv_override)) fv = number(p.Fv_override, 'Fv override', 0, true)
  }
  const sms = fa * ss, sm1 = fv * s1, sds = 2 * sms / 3, sd1 = 2 * sm1 / 3, ts = sd1 / sds, t0 = .2 * ts
  need(tl >= ts, 'TL must be at least Ts; verify hazard/transition-period inputs')
  const risk = p.risk ?? 'II'
  need(['I', 'II', 'III', 'IV'].includes(risk), 'Invalid Risk Category')
  let ie = { I: 1, II: 1, III: 1.25, IV: 1.5 }[risk]
  if (has(p.Ie_override)) {
    need(text(p.Ie_reason) !== '', 'Ie override reason required')
    ie = number(p.Ie_override, 'Ie', 0, true)
  }
  const category = (value, limits) => value < limits[0] ? 'A' : value < limits[1] ? (risk === 'IV' ? 'C' : 'B') : value < limits[2] ? (risk === 'IV' ? 'D' : 'C') : 'D'
  const a = category(sds, [.167, .33, .5]), b = category(sd1, [.067, .133, .2])
  const sdc = s1 >= .75 ? (risk === 'IV' ? 'F' : 'E') : a > b ? a : b
  const periods = [...new Set([0, t0, ts, tl, ...Array.from({ length: 161 }, (_, i) => i * Math.max(4, 1.2 * tl) / 160)])].sort((x, y) => x - y)
  const curve = periods.map(T => ({ T, Sa: T < t0 ? sds * (.4 + .6 * T / t0) : T <= ts ? sds : T <= tl ? sd1 / T : sd1 * tl / T ** 2 }))
  return { status: 'calculated', Fa: fa, Fv: fv, table_Fa: tableFa, table_Fv: tableFv, override_review_required: override, coefficient_source: p.coefficient_source ?? null, SMS: sms, SM1: sm1, SDS: sds, SD1: sd1, T0: t0, Ts: ts, TL: tl, S1: s1, Ie: ie, SDC: sdc, curve, reference: 'Tables 11.4-1/2; Eqs 11.4-1…7; Tables 11.6-1/2; Table 1.5-2', formulas: ['SMS=Fa·Ss', 'SM1=Fv·S1', 'SDS=⅔SMS', 'SD1=⅔SM1', 'T0=0.2SD1/SDS', 'Ts=SD1/SDS'], table_version: tables.version }
}

export function seismicSystem(p, s, axis) {
  const row = tables.systems.find(r => r.id === axis.system)
  need(row, 'Choose a verified Table 12.2-1 system')
  const height = number(p.height, 'Building height', 0, true) * ((p.units ?? 'SI') === 'US' ? 1 : 1 / 0.3048)
  const limit = row.limits[s.SDC] ?? null
  const allowed = limit !== false && (limit === null || height <= limit)
  const period = row.period.includes('moment') && !axis.moment_eligible ? 'other' : row.period
  const { Ct, x } = tables.periods[period]
  const Ta = Ct * height ** x, Cu = interpolate(s.SD1, tables.Cu.x, tables.Cu.values)
  const Tmodal = has(axis.Tmodal) ? number(axis.Tmodal, 'Tmodal', 0, true) : null
  return { ...row, status: allowed ? 'calculated' : 'REVIEW_REQUIRED', reason: allowed ? null : 'System prohibited or exceeds tabulated height; exceptions require separate review.', Ct, x, Cu, Ta, Tcap: Cu * Ta, Tmodal, Tused: Tmodal === null ? Ta : Math.min(Tmodal, Cu * Ta), reference: `Table 12.2-1 ${row.id}; Tables 12.8-1/2; §12.8.2; Eq 12.8-7`, height_ft: height, period_basis: period }
}

export function baseShear(s, axis, weight) {
  const r = number(axis.R, 'R', 0, true), ie = number(s.Ie, 'Ie', 0, true), period = number(axis.Tused, 'Tused', 0, true)
  const basic = s.SDS * ie / r
  const upper = period <= s.TL ? s.SD1 * ie / (period * r) : s.SD1 * s.TL * ie / (period ** 2 * r)
  const minimum = Math.max(.044 * s.SDS * ie, .01, s.S1 >= .6 ? .5 * s.S1 * ie / r : 0)
  const Cs = Math.max(Math.min(basic, upper), minimum)
  return { status: weight === null ? 'INPUT_REQUIRED' : 'calculated', Cs, basic, upper, minimum, W_kN: weight, V_kN: weight === null ? null : Cs * number(weight, 'W', 0, true), reference: '§12.8.1.1; Eqs 12.8-1…6', formulas: ['Cs=max(min(SDS·Ie/R,upper),0.044·SDS·Ie,0.01,conditional 0.5·S1·Ie/R)', 'V=Cs·W'], warnings: ['No SSI reduction or optional Ss cap applied. ELF analysis-method eligibility (§12.6) and mass scope (§12.7.2) require project review.'] }
}

export function seismicMass(dto, selection) {
  const found = dto.definitions.filter(d => d.name === (selection.source ?? ''))
  need(found.length === 1, 'Select an imported SAP2000 Mass Source')
  const definition = found[0]
  const result = { status: 'INPUT_REQUIRED', W_kN: null, definition, mass_quantity: null, basis: selection.basis ?? '', audit: [], excluded_cases: [...new Set(dto.reactions.map(r => r.case))], reference: '§12.7.2; SAP2000 Mass Source definition versus model mass/weight' }
  if (!selection.scope_confirmed) {
    result.audit.push('Confirm SAP mass scope meets §12.7.2 (self weight, partitions, storage live, snow, permanent equipment as applicable).')
    return result
  }
  if (selection.basis === 'model_mass') {
    const rows = dto.masses.filter(r => r.id === (selection.mass_row_id ?? ''))
    need(rows.length === 1, 'Select one total model mass row, not summed story/joint masses')
    const mass = rows[0]
    need(mass.source === definition.name || (mass.source === '' && selection.mass_source_association_confirmed === true), 'Model mass must be tied to the selected Mass Source; explicitly confirm association if export omits source name')
    need(selection.net_model_mass_confirmed === true, 'Confirm total net translational mass includes constraints, element/additional/load-derived mass without double counting')
    const mx = number(mass.mass_x_kg, 'UX model mass', 0, true), my = number(mass.mass_y_kg, 'UY model mass', 0, true)
    need(Math.abs(mx - my) / Math.max(mx, my) < .001, 'Different UX/UY masses require directional engineering reconciliation; one common W unavailable')
    result.mass_quantity = mass
    result.W_kN = mx * 9.80665 / 1000
    result.audit.push('W = verified total SAP UX mass × g; UX/UY reconciled within 0.1%; g=9.80665m/s².')
  } else if (selection.basis === 'pattern_reactions') {
    need(!definition.flags.element_mass && !definition.flags.additional_mass && definition.flags.from_loads, 'Reaction derivation supports load-only Mass Sources; element/additional masses require verified net model mass')
    need(selection.reaction_scope_confirmed === true, 'Confirm complete global vertical base reactions, single-pattern linear-static cases at factor 1, self weight exactly once, no uplift/envelope/combination/constraint omissions')
    let weight = 0
    const used = []
    for (const [pattern, factor] of Object.entries(definition.patterns)) {
      if (factor === 0) { result.audit.push(`${pattern} excluded (factor 0)`); continue }
      const id = selection.pattern_rows?.[pattern] ?? ''
      const rows = dto.reactions.filter(r => r.id === id)
      need(rows.length === 1, `Select verified reaction for pattern ${pattern}`)
      const r = rows[0], patterns = dto.cases[r.case]?.type === 'linear_static' ? dto.cases[r.case].patterns : {}
      need(Object.keys(patterns).length === 1 && Math.abs((patterns[pattern] ?? NaN) - 1) < 1e-10, `Reaction case must be imported as linear-static with only ${pattern} at factor 1 (case definitions / loads applied)`)
      need(!used.includes(id), 'Do not reuse one combined reaction for multiple patterns')
      used.push(id)
      need(r.FZ_kN !== null && r.FZ_kN > 0, 'Expected positive global +Z supporting reaction; verify axes/sign, no absolute-value guessing')
      need(!['max', 'min', 'mode', 'envelope'].includes(r.step.toLowerCase()), 'Envelope/mode reaction cannot derive W')
      weight += r.FZ_kN * factor
      result.audit.push({ pattern, factor, case: r.case, vertical_kN: r.FZ_kN, provenance: r.provenance })
      result.excluded_cases = result.excluded_cases.filter(name => name !== r.case)
    }
    result.W_kN = number(weight, 'Derived W', 0, true)
  } else return result
  result.status = 'calculated'
  return result
}

export function verifySpectrumCase(elf, row, axis, selection) {
  need(selection.case_type === 'response_spectrum' && selection.global_axes === true, 'Select an individual response-spectrum case with confirmed global FX/FY axes')
  need(selection.modal_combination_confirmed === true, 'Confirm combined modal results, not a single mode, combination, or gravity case')
  need(selection.applicability_confirmed === true, 'Confirm §12.9.4.1 applies; other procedures/exceptions require separate review')
  need(row.case === (selection.case ?? '') && String(row.id) === String(selection.row_id ?? ''), 'Exact RS case/step row must match selected result')
  const shear = row[axis === 'X' ? 'FX_kN' : 'FY_kN']
  const signed = number(has(shear) ? Math.abs(shear) : null, 'RS shear') * (shear < 0 ? -1 : 1)
  need(['raw', 'scaled'].includes(selection.result_state), 'Declare raw/scaled result state')
  // Already-scaled result: only reverse a documented additional multiplier, not SAP spectrum g/unit scale.
  const applied = selection.result_state === 'scaled' ? number(selection.applied_multiplier, 'Documented additional applied scale', 0, true) : 1
  need(text(selection.scale_source) !== '', 'SAP spectrum scale/units provenance required')
  const raw = Math.abs(signed) / applied, v = elf.V_kN ?? null
  const threshold = v === null ? null : .85 * v
  const total = threshold === null || raw === 0 ? null : Math.max(1, threshold / raw)
  return { status: v === null ? 'INPUT_REQUIRED' : raw === 0 ? 'ZERO_SHEAR' : Math.abs(signed) + 1e-8 >= threshold ? 'PASS' : 'FAIL', case: row.case, row_id: row.id, axis, signed_kN: signed, absolute_kN: Math.abs(signed), raw_kN: raw, existing_multiplier: applied, threshold_kN: threshold, ratio: v === null ? null : Math.abs(signed) / v, required_total_multiplier: total, additional_multiplier: total === null ? null : Math.max(1, total / applied), reference: 'ASCE 7-10 §12.9.4.1: 0.85·V_ELF (CuTa-capped period)', provenance: row.provenance, scale_source: selection.scale_source, warning: 'Strength-force comparison only; drift scaling §12.9.4.2 is separate. PASS is not complete seismic approval.' }
}

// The server trims strings and turns empty ones into null before the rules see them.
export function cleanInput(v) {
  if (typeof v === 'string') return v.trim() || null
  if (Array.isArray(v)) return v.map(cleanInput)
  return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cleanInput(x)])) : v
}

export function calculateSeismic(rawInput, dto = null) {
  const input = cleanInput(rawInput), p = input.project ?? {}
  need((!has(p.Fa_override) && !has(p.Fv_override)) || p.coefficient_source, 'Coefficient override source required')
  need(['SI', 'US'].includes(p.units), 'Project units must be SI or US')
  const site = siteClass(p), s = spectrum(p, site)
  const out = { schema_version: 'seismic-run/1', code: tables.version, standard_source: tables.source, calculated_at: new Date().toISOString(), input, site, spectrum: s, mass: null, directions: {}, status: 'REVIEW_REQUIRED' }
  if (s.status !== 'calculated') return out
  if (dto && input.mass?.source) out.mass = seismicMass(dto, input.mass)
  for (const axis of ['X', 'Y']) {
    const system = seismicSystem(p, s, fields(input.directions?.[axis]))
    const elf = system.status === 'calculated' ? baseShear(s, system, out.mass?.W_kN ?? null) : null
    const selection = input.rs?.[axis]
    let rs = null
    if (dto && selection?.row_id && elf) {
      const rows = dto.reactions.filter(r => r.id === selection.row_id)
      need(rows.length === 1, 'RS row not found')
      need(dto.cases[rows[0].case]?.type === 'response_spectrum', 'Imported SAP load-case metadata must identify this as a response-spectrum case')
      need(!['mode', 'step'].includes(rows[0].step.toLowerCase()), 'Individual mode/time-step cannot be used as combined modal base shear')
      rs = verifySpectrumCase(elf, rows[0], axis, selection)
    }
    out.directions[axis] = { system, elf, rs }
  }
  return out
}

