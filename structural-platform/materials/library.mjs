/**
 * Material library for the calculators: one list, read from the database that administrators edit.
 * It starts with the committed seed, so that the calculators also work without a server, and `setMaterials` puts the
 * rows of /api/materials in its place. Rows marked `review` are not offered until an administrator confirms them.
 */
import seed from '../database/seeds/materials.json' with { type: 'json' }

let rows = []
let all = []
let sections = []
const refresh = []
const load = list => { all = list.filter(row => row && typeof row.code === 'string' && row.properties); rows = all.filter(row => row.status !== 'review') }
/** Replaces the library. Lists made by `live` change in place, so modules that hold them see the new rows. */
export function setMaterials(list) { load(list); for (const update of refresh) update() }
/**
 * Symmetric I sections of the section database, as { code, name, en, d, bf, tw, tf } in mm. They reach the lists with the next
 * `setMaterials`, which rebuilds them, so call this first.
 */
export function setSections(list, types) {
  const shapes = new Map(types.map(t => [t.id, t.shape])); const even = (p, a, b, both) => (p[a] ?? p[both]) === (p[b] ?? p[both])
  sections = list.filter(s => shapes.get(s.section_type_id) === 'i' && s.properties).map(s => ({ s, p: s.properties }))
    .filter(({ p }) => even(p, 'top_flange_width', 'bottom_flange_width', 'width') && even(p, 'top_flange_thickness', 'bottom_flange_thickness', 'flange_thickness'))
    .map(({ s, p }) => ({ code: s.code, name: s.name_vi, en: s.name_en, d: p.depth, bf: p.top_flange_width ?? p.width, tw: p.web_thickness, tf: p.top_flange_thickness ?? p.flange_thickness }))
    .filter(s => [s.d, s.bf, s.tw, s.tf].every(v => Number.isFinite(v) && v > 0) && s.d > 2 * s.tf && s.bf > s.tw)
}
export const catalogSections = () => sections
/** An array or object built from the rows and rebuilt, as the same object, whenever the library changes. */
export function live(build) {
  const value = build()
  refresh.push(() => { const next = build(); if (Array.isArray(value)) value.splice(0, value.length, ...next); else { for (const key of Object.keys(value)) delete value[key]; Object.assign(value, next) } })
  return value
}
load(seed.materials)
export const materialsOf = category => rows.filter(row => row.category === category)
export const materialByCode = code => rows.find(row => row.code === code) ?? null
const has = (row, ...keys) => keys.every(key => Number.isFinite(row.properties[key]) && row.properties[key] > 0)

const ORDER = ['VN', 'AISC/ACI', 'EN', 'JIS', 'GB', 'AS']
const rank = row => { const i = ORDER.indexOf(row.design_code); return i < 0 ? ORDER.length : i }
/** Rows as [{ group, items }], for the option groups of a select. */
const grouped = (list, item) => [...list.reduce((map, row) => map.set(row.design_code ?? '', [...(map.get(row.design_code ?? '') ?? []), row]), new Map())]
  .sort((a, b) => rank(a[1][0]) - rank(b[1][0])).map(([code, items]) => ({ group: code === 'VN' ? 'TCVN' : code || '—', items: items.map(item) }))

/** Structural steel: { code, name, en, Fy, Fu, E, tmax }. The name carries the thickness band. */
const steelOf = row => ({ code: row.code, name: row.name_vi, en: row.name_en, grade: row.grade, Fy: row.properties.yield_strength, Fu: row.properties.ultimate_strength, E: row.properties.elastic_modulus, tmin: row.properties.thickness_min ?? 0, tmax: row.properties.thickness_max ?? null })
const steelRows = () => materialsOf('steel').filter(row => has(row, 'yield_strength', 'ultimate_strength'))
export const steels = live(() => steelRows().map(steelOf))
export const steelGroups = live(() => grouped(steelRows(), steelOf))

/** Weld metal: { code, name, en, Fexx }. */
const weldOf = row => ({ code: row.code, name: row.name_vi, en: row.name_en, Fexx: row.properties.weld_strength })
export const electrodeGroups = live(() => grouped(materialsOf('weld').filter(row => has(row, 'weld_strength')), weldOf))

/** Threaded rods of bonded anchors and cast-in anchors: { code, name, en, grade, fy, fu }. Shear studs are left out. */
const rodOf = row => ({ code: row.code, name: row.name_vi, en: row.name_en, grade: row.grade, standard: row.standard ?? '', fy: row.properties.yield_strength, fu: row.properties.ultimate_strength })
const rodRows = () => materialsOf('anchor_rod').filter(row => has(row, 'yield_strength', 'ultimate_strength') && !row.code.startsWith('stud_'))
export const rodGroups = live(() => grouped(rodRows(), rodOf))
export const rods = live(() => rodRows().map(rodOf))

/** Headed studs, as the rods above. */
export const studGroups = live(() => grouped(materialsOf('anchor_rod').filter(row => has(row, 'yield_strength', 'ultimate_strength') && row.code.startsWith('stud_')), rodOf))

/** ISO property classes of EN 1993-1-8: { key: '8.8', fy, fu }. */
export const isoClasses = live(() => materialsOf('bolt').filter(row => row.design_code === 'EN' && /^\d+\.\d+$/.test(row.grade ?? '') && has(row, 'yield_strength', 'ultimate_strength'))
  .map(row => ({ key: row.grade, fy: row.properties.yield_strength, fu: row.properties.ultimate_strength })))
/** Bolts of AISC 360 Table J3.2 for an edition: { key: 'A325M', fu, Fnt, N, X }. 360-22 repeats the rows of 360-16. */
export const aiscBolts = edition => {
  const wanted = edition === '360-10' ? '360-10' : '360-16'
  return materialsOf('bolt').filter(row => row.design_code === 'AISC/ACI' && row.grade && (!/360-1[06]/.test(row.standard ?? '') || row.standard.includes(wanted)) && has(row, 'nominal_bolt_tension', 'nominal_shear_threads_in', 'nominal_shear_threads_out'))
    .map(({ grade, properties: p }) => ({ key: grade.replace(/^ASTM /, ''), fu: p.ultimate_strength, Fnt: p.nominal_bolt_tension, N: p.nominal_shear_threads_in, X: p.nominal_shear_threads_out }))
}

/**
 * Concrete by class: cube strength for TCVN (classes B and the former grades M, `mark` in kG/cm²), cylinder strength for
 * EN and ACI. TCVN rows under review are listed too: the calculators take only the cube strength that the class is named
 * after, not the table values that are to be confirmed.
 */
export const cubeClasses = live(() => [...new Map(all.filter(row => row.category === 'concrete' && row.design_code === 'VN' && has(row, 'cube_strength')).map(row => {
  const grade = row.grade || `B${row.properties.cube_strength}`; const mark = /^M(\d+)$/.exec(grade)
  return [grade, { code: row.code, grade, cube: row.properties.cube_strength, mark: mark ? Number(mark[1]) : null }]
})).values()].sort((a, b) => Boolean(a.mark) - Boolean(b.mark) || a.cube - b.cube))
export const cylinderClasses = live(() => materialsOf('concrete').filter(row => row.design_code !== 'VN' && has(row, 'compressive_strength')).map(row => ({ code: row.code, name: row.name_vi.replace(/^Bê tông /, ''), en: row.name_en.replace(/^Concrete /, ''), standard: row.standard ?? '', fc: row.properties.compressive_strength })))

/** Reinforcing bars: { code, grade, fy, fu, design }. */
export const rebars = live(() => materialsOf('rebar').filter(row => has(row, 'yield_strength')).map(row => ({ code: row.code, grade: row.grade ?? row.name_en, design: row.design_code, fy: row.properties.yield_strength, fu: row.properties.ultimate_strength })))

/** The same bars for the option groups of a select. */
export const rebarGroups = live(() => grouped(materialsOf('rebar').filter(row => has(row, 'yield_strength')), row => ({ code: row.code, name: row.grade ?? row.name_vi, en: row.grade ?? row.name_en, fy: row.properties.yield_strength })))

/** Adhesives with a product report: one row per rod diameter. The minimum values of ACI 318-19 Table 17.6.5.2.5 are rows adh_aci_*. */
export const adhesives = live(() => materialsOf('adhesive').filter(row => has(row, 'bond_strength_cracked', 'bond_strength_uncracked', 'diameter_max')).map(row => ({ code: row.code, name: row.name_en, source: row.source ?? row.standard ?? '', ...row.properties })))
