/** Which SAP2000 combinations a design run may use. Confirmations share the storage of the SAP2000-API panel. */
export const CODES = [{ id: '7-10', asce: 'ASCE 7-10', aisc: 'AISC 360-10' }, { id: '7-16', asce: 'ASCE 7-16', aisc: 'AISC 360-16' }, { id: '7-22', asce: 'ASCE 7-22', aisc: 'AISC 360-22' }]
export const WIND_PERIODS = ['300', '700', '1700', '3000']
const methodKey = model => `sap2000-combo-method:${model}`; const windKey = model => `sap2000-wind-period:${model}`
const load = (storage, key) => { try { return JSON.parse(storage.getItem(key)) } catch { return null } }
export const readConfirmed = (storage, model) => load(storage, methodKey(model)) ?? {}
export function confirmMethod(storage, model, item, method) { const all = { ...readConfirmed(storage, model), [item.name]: { method, fingerprint: item.fingerprint } }; try { storage.setItem(methodKey(model), JSON.stringify(all)) } catch { /* kept for this visit only */ } return all }
export function readWind(storage, model, patterns) { const w = load(storage, windKey(model)); return w?.patterns === JSON.stringify(patterns ?? []) ? w.period : '' }
export function saveWind(storage, model, patterns, period) { try { storage.setItem(windKey(model), JSON.stringify({ period, patterns: JSON.stringify(patterns ?? []) })) } catch { /* kept for this visit only */ } }

/** A combination confirmed by the user counts only while its definition in the model is unchanged. */
export const methodOf = (item, confirmed) => (confirmed[item.name]?.fingerprint === item.fingerprint ? confirmed[item.name].method : item.method === 'REVIEW' ? null : item.method)
export const hasWind = item => (item.factors ?? []).some(f => f.W)
/** Code pair proved by the load factors of the chosen method; several pairs often share the same factors. */
export function codesOf(items, confirmed, method) {
  const sets = items.filter(i => methodOf(i, confirmed) === method).map(i => i.editions?.[method]).filter(e => e?.length)
  return sets.length ? CODES.map(c => c.id).filter(id => sets.every(s => s.includes(id))) : []
}
/** Null when the combination can be used, otherwise the reason. */
export function blockedReason(item, { confirmed, method, wind, code }) {
  if (item.envelope) return ['Tổ hợp bao: nội lực không đồng thời', 'Envelope: the forces are not simultaneous']
  if (item.amplified_asd) return ['Tổ hợp ASD đã nhân 1,6: chưa dùng trực tiếp được', '1.6 amplified ASD: cannot be used directly']
  const m = methodOf(item, confirmed)
  if (!m) return ['Chưa xác nhận LRFD hay ASD', 'LRFD or ASD not confirmed']
  if (m !== method) return [`Thuộc ${m}`, `Belongs to ${m}`]
  const editions = item.editions?.[method]; if (editions?.length && !editions.includes(code)) return [`Hệ số không thuộc ASCE ${code}`, `Factors are not from ASCE ${code}`]
  if (hasWind(item) && !WIND_PERIODS.includes(wind)) return ['Chưa xác nhận chu kỳ lặp của gió', 'Wind return period not confirmed']
  return null
}
export const factorText = item => (item.factors ?? []).slice(0, 2).map(f => Object.entries(f).map(([k, v]) => `${v}${k}`).join(' + ').replaceAll('+ -', '− ')).join(' | ')
