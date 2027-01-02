/**
 * Optional first step of a wind calculation: basic wind speed and exposure of ASCE 7 from QCVN 02:2022/BXD.
 * Independent of the calculators; a page applies V and the exposure to its own form.
 * Speeds in m/s, W0 in daN/m². The place is a row of qcvn02-2022-locations.json, passed in by the caller.
 */
import { recurrenceRatio } from '../asce7-10-wind-speed.mjs'
import { context } from './core.mjs'

/** Return period in years of the basic wind speed maps. Read in 26.5.1 of ASCE 7-10 and in the map titles of 26.5 in ASCE 7-16 and 7-22. */
export const RETURN_YEARS = Object.freeze({ '7-10': { I: 300, II: 700, III: 1700, IV: 1700 }, '7-16': { I: 300, II: 700, III: 1700, IV: 3000 }, '7-22': { I: 300, II: 700, III: 1700, IV: 3000 } })
/** Load factor for an assumed service life, as supplied by the user (Annex D, informative). The original table was not read. */
export const LIFE_FACTOR = Object.freeze({ 5: 0.61, 10: 0.72, 20: 0.83, 30: 0.91, 40: 0.96, 50: 1 })
/** TCVN 2737:2023 Table 8 and Table 26.9-1 of ASCE 7-10 (26.11-1 of 7-16) have the same α (11.5, 9.5, 7.0), z_g and z_min for these pairs. */
export const EXPOSURE_OF = Object.freeze({ A: 'D', B: 'C', C: 'B' })
export const METHODS = Object.freeze(['w0', 'v50', 'factor'])

export const vietnamDefaults = () => ({ on: false, place: '', life: 50, edition: '7-10', risk: 'II', method: 'w0', factor: 1.385, terrain: 'B' })
/** Keeps only valid values, for projects read from a file. */
export function vietnamForm(value) {
  const d = vietnamDefaults(); if (!value || typeof value !== 'object') return d
  const pick = (key, ok) => (ok(value[key]) ? value[key] : d[key])
  return { on: value.on === true, place: pick('place', v => typeof v === 'string' && /^[\w-]{0,60}$/.test(v)), life: pick('life', v => Object.hasOwn(LIFE_FACTOR, v)), edition: pick('edition', v => Object.hasOwn(RETURN_YEARS, v)), risk: pick('risk', v => ['I', 'II', 'III', 'IV'].includes(v)), method: pick('method', v => METHODS.includes(v)), factor: value.factor === null ? null : pick('factor', Number.isFinite), terrain: pick('terrain', v => Object.hasOwn(EXPOSURE_OF, v)) }
}

/** { status: 'OFF' | 'INPUT_REQUIRED' | 'COMPUTED', V, exposure, blocks, notes }. `place` is the wind row with its `province` name, `used` the edition of the pressures that follow. */
export function vietnamBasis(form, place, used = form.edition) {
  if (!form.on) return { status: 'OFF' }
  const missing = [...(place ? [] : ['place']), ...(form.method === 'factor' && !(Number.isFinite(form.factor) && form.factor > 0) ? ['factor'] : [])]
  if (missing.length) return { status: 'INPUT_REQUIRED', missing }
  const ctx = context({}); const label = `ASCE 7-${form.edition.slice(2)}`; const years = RETURN_YEARS[form.edition][form.risk]
  ctx.block('Quy đổi vận tốc gió', 'Wind speed conversion')
  const k = ctx.given('k', LIFE_FACTOR[form.life], '', ['Phụ lục D (tham khảo)', 'Annex D (informative)'], [`hệ số điều chỉnh tải trọng gió, thời gian sử dụng ${form.life} năm`, `wind load factor for a service life of ${form.life} years`])
  const W = ctx.given('W_{0}', place.w0_daN_m2, 'daN/m²', ['QCVN 02:2022, Bảng 5.1', 'QCVN 02:2022, Table 5.1'], ['gió giật 3 s, chu kỳ lặp 20 năm, cao 10 m, địa hình B', '3-second gust, 20-year return period, 10 m, terrain B'])
  const V20 = ctx.calc('V_{3s,20}', '√(kW_{0} / 0.0613)', '√([k] · [W] / 0.0613)', { k, W }, 'm/s', 'TCVN 2737:2023, 10.2.3')
  const ratio = (name, T) => { ctx.calc(name, '0.36 + 0.1ln(12T)', '0.36 + 0.1 · ln(12 · [T])', { T }, '', 'ASCE 7-10, C26.5-2'); return recurrenceRatio(T) }
  let V; const name = `V_{3s,${years}}`
  if (form.method === 'factor') V = ctx.calc(name, [`c · V_{3s,20}, hệ số c do người dùng nhập`, `c · V_{3s,20}, factor c entered by the user`], '[c] · [V]', { c: form.factor, V: V20 }, 'm/s')
  else if (form.method === 'v50') {
    const V50 = ctx.given('V_{3s,50}', place.v3s_50_m_s, 'm/s', ['QCVN 02:2022, Bảng 5.1', 'QCVN 02:2022, Table 5.1'], ['gió giật 3 s, chu kỳ lặp 50 năm, cao 10 m, địa hình B', '3-second gust, 50-year return period, 10 m, terrain B']); const a = ratio('R_{50}', 50); const b = ratio(`R_{${years}}`, years)
    V = ctx.calc(name, `√k · V_{3s,50} · R_{${years}} / R_{50}`, '√([k]) · [V] · [b] / [a]', { k, V: V50, a, b }, 'm/s', 'ASCE 7-10, C26.5-2')
  } else { const a = ratio('R_{20}', 20); const b = ratio(`R_{${years}}`, years); V = ctx.calc(name, `V_{3s,20} · R_{${years}} / R_{20}`, '[V] · [b] / [a]', { V: V20, a, b }, 'm/s', 'ASCE 7-10, C26.5-2') }
  const byFormula = (recurrenceRatio(years) / recurrenceRatio(20)).toFixed(3)
  const kmh = ctx.calc(name, `3.6${name}`, '3.6 · [V]', { V }, 'km/h'); const exposure = EXPOSURE_OF[form.terrain]
  ctx.note(`V có chu kỳ lặp ${years} năm, cấp rủi ro ${form.risk} theo ${label}. ${form.method === 'factor' ? `Hệ số c = ${form.factor} do người dùng nhập; công thức C26.5-2 của ASCE 7-10 cho ${byFormula}` : 'Hệ số chuyển chu kỳ lặp lấy theo phần giải thích C26.5 của ASCE 7-10'}, lập cho vùng không có bão; địa điểm tại Việt Nam được coi là vùng không có bão theo quy ước của dự án.`, `V has a return period of ${years} years, Risk Category ${form.risk} of ${label}. ${form.method === 'factor' ? `The factor c = ${form.factor} was entered by the user; Eq. C26.5-2 of ASCE 7-10 gives ${byFormula}` : 'The return period ratio follows Commentary C26.5 of ASCE 7-10'}, derived for non-hurricane regions; sites in Vietnam are treated as non-hurricane by project convention.`)
  if (form.edition === '7-22') ctx.note(`Dạng địa hình ${form.terrain} của TCVN 2737:2023 ứng với Exposure ${exposure}. ASCE 7-22 đổi α thành 7,5; 9,8; 11,5 và z_{g} thành 1000; 750; 590 m cho B, C, D (Bảng 26.11-1), nên K_{z} khác TCVN.`, `Terrain ${form.terrain} of TCVN 2737:2023 corresponds to Exposure ${exposure}. ASCE 7-22 changes α to 7.5, 9.8, 11.5 and z_{g} to 1000, 750, 590 m for B, C, D (Table 26.11-1), so K_{z} differs from TCVN.`)
  else ctx.note(`Dạng địa hình ${form.terrain} của TCVN 2737:2023 ứng với Exposure ${exposure}: cùng α, z_{g} và z_{min} (TCVN Bảng 8; ${form.edition === '7-16' ? 'ASCE 7-16 Bảng 26.11-1' : 'ASCE 7-10 Bảng 26.9-1'}).`, `Terrain ${form.terrain} of TCVN 2737:2023 corresponds to Exposure ${exposure}: same α, z_{g} and z_{min} (TCVN Table 8; ${form.edition === '7-16' ? 'ASCE 7-16 Table 26.11-1' : 'ASCE 7-10 Table 26.9-1'}).`)
  if (form.life !== 50) ctx.note(`Hệ số k giảm tải trọng gió theo thời gian sử dụng ${form.life} năm. ASCE 7 không có phép giảm này; cần được chấp thuận cho dự án. Bảng hệ số chưa đối chiếu với văn bản gốc.`, `The factor k reduces the wind load for a service life of ${form.life} years. ASCE 7 has no such reduction; it needs project approval. The factor table was not checked against its original.`)
  if (form.edition !== used) ctx.note(`V có chu kỳ lặp theo ${label}, còn phần tính áp lực gió bên dưới theo ASCE ${used}.`, `V has the return period of ${label}; the wind pressures below follow ASCE ${used}.`)
  return { status: 'COMPUTED', V: Number(V.toFixed(2)), kmh, V20, years, exposure, terrain: form.terrain, risk: form.risk, k, label, place, items: ctx.blocks[0].items, notes: ctx.notes }
}
