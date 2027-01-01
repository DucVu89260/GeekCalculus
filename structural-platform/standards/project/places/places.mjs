/** Old (until 2025-06-30) and new place names of Viet Nam, and the rows of QCVN 02:2022 that an old place falls in. */
import data from './vn-places.json' with { type: 'json' }

const rows = list => data[list].map(line => line.split('|'))
const index = list => new Map(list.map(r => [r.code, r]))
const group = (list, key) => { const found = new Map(); for (const r of list) { if (!found.has(r[key])) found.set(r[key], []); found.get(r[key]).push(r) } return found }
const byName = list => list.sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }))

export const provinces = byName(rows('provinces').map(([code, name]) => ({ code, name })))
export const oldProvinces = byName(rows('oldProvinces').map(([code, name, qcvn]) => ({ code, name, qcvn })))
const communes = byName(rows('communes').map(([code, name, province]) => ({ code, name, province })))
const oldDistricts = byName(rows('oldDistricts').map(([code, name, province, joined]) => ({ code, name, province, joined: joined === 'joined' })))
const oldCommunes = byName(rows('oldCommunes').map(([code, name, district, former, to]) => ({ code, name, district, former: former ? former.split(',') : [], to: to.split(',').map(c => ({ code: c.replace('?', ''), sure: !c.endsWith('?') })) })))

const newCode = index(communes); const oldCode = index(oldCommunes); const districtCode = index(oldDistricts); const provinceCode = index(provinces); const oldProvinceCode = index(oldProvinces)
const newIn = group(communes, 'province'); const districtIn = group(oldDistricts, 'province'); const oldIn = group(oldCommunes, 'district')
const from = new Map(); for (const r of oldCommunes) for (const t of r.to) { if (!from.has(t.code)) from.set(t.code, []); from.get(t.code).push(r) }

export const communesOf = province => newIn.get(province) ?? []
export const districtsOf = province => districtIn.get(province) ?? []
export const oldCommunesOf = district => oldIn.get(district) ?? []

/** A new commune with its province, or null. */
export const newPlace = code => { const c = newCode.get(code); return c ? { commune: c, province: provinceCode.get(c.province) } : null }
/** An old commune with its district and province, or null. */
export const oldPlace = code => { const c = oldCode.get(code); if (!c) return null; const district = districtCode.get(c.district); return { commune: c, district, province: oldProvinceCode.get(district.province) } }
/** New communes that took in the old one. More than one when it was split; `sure` is false where the two sources differ. */
export const targetsOf = code => (oldCode.get(code)?.to ?? []).map(t => ({ ...newPlace(t.code), sure: t.sure }))
/** Old communes that the new one was formed from. */
export const sourcesOf = code => (from.get(code) ?? []).map(c => ({ ...oldPlace(c.code), whole: c.to.length === 1 }))

const fold = text => String(text).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const KIND = /^(thanh pho|thi xa|thi tran|huyen|quan|xa|phuong) (?!\d)/
const bare = text => fold(text).replace(KIND, '')
const REST = 'cac dia danh hanh chinh con lai'
const heads = location => location.replace(/\([^)]*\)/g, '').split(',').map(k => k.trim()).filter(Boolean)
const inside = location => location.match(/\(([^)]*)\)/)?.[1] ?? ''

/** Rows of one district: same type and name, else the only district of that name (many became towns after 2022). */
function rowsOf(list, district) {
  const same = list.filter(r => heads(r.location).some(h => fold(h) === fold(district.name)))
  if (same.length) return same
  const like = list.filter(r => heads(r.location).some(h => bare(h) === bare(district.name)))
  return new Set(like.map(r => fold(heads(r.location).find(h => bare(h) === bare(district.name))))).size === 1 && districtsOf(district.province).filter(d => bare(d.name) === bare(district.name)).length === 1 ? like : []
}

/**
 * Rows of Tables 5.1 (wind) and 6.1 (seismic) for an old commune. A row is null where the names of 2022 and 2025 do not
 * settle it: `why` is 'joined' (the district took in another one after 2022), 'communes' (the table splits the district by
 * commune and this one is not named) or 'name'.
 */
export function qcvnRows(tables, code) {
  const place = oldPlace(code); if (!place) return null
  const { commune, district, province } = place
  const pick = list => {
    const all = list.filter(r => r.province_id === province.qcvn); const whole = all.filter(r => fold(r.location).startsWith('tat ca'))
    if (all.length === 1 && whole.length === 1) return { row: all[0] }
    if (district.joined) return { row: null, why: 'joined' }
    const own = rowsOf(all, district)
    if (own.length === 1) return { row: own[0] }
    if (own.length > 1) {
      const named = own.filter(r => inside(r.location).split(',').some(k => fold(k) === fold(commune.name)))
      return named.length === 1 && own.some(r => fold(inside(r.location)) === REST) ? { row: named[0] } : { row: null, why: 'communes' }
    }
    // The row "all districts except ...": only for a district that the seismic table of 2022 also names and that is not an exception.
    const listed = rowsOf(tables.seismic.filter(r => r.province_id === province.qcvn), district).length > 0
    const except = ` ${fold(inside(whole[0]?.location ?? '')).split('khong bao gom')[1] ?? ''} `.includes(` ${bare(district.name)} `)
    return whole.length === 1 && listed && !except ? { row: whole[0] } : { row: null, why: 'name' }
  }
  return { wind: pick(tables.wind), seismic: pick(tables.seismic) }
}
