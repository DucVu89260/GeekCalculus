/** Wind rows of the QCVN 02:2022 location library, with the province name. */
import data from '../../../../standards/qcvn02-2022-locations.json' with { type: 'json' }
export const provinces = data.provinces
const names = new Map(data.provinces.map(p => [p.id, p.name]))
const rows = new Map(data.wind.map(r => [r.id, { ...r, province: names.get(r.province_id) }]))
export const placeOf = id => rows.get(id) ?? null
export const placesOf = provinceId => [...rows.values()].filter(r => r.province_id === provinceId)
