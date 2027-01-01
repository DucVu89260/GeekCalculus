/**
 * Materials and prismatic frame sections of the s2k generator. Lengths in mm, stresses in MPa, density in kg/m³.
 * Section properties are not computed here: SAP2000 works them out from the dimensions when the file is imported.
 */
export const E_STEEL = 200000
/** A name SAP2000 accepts in a text file: printable ASCII, no quote or backslash. */
export const validName = name => typeof name === 'string' && name.trim() === name && name.length > 0 && /^[\x20-\x7E]+$/.test(name) && !/["\\]/.test(name)
const ok = v => Number.isFinite(v) && v > 0

/** ry, rt: expected to minimum strength, used by SAP2000 for hinges only. */
export const steelMaterial = (name, Fy, Fu, extra = {}) => ({ name, type: 'Steel', grade: name, E: E_STEEL, nu: 0.3, alpha: 1.2e-5, density: 7850, Fy, Fu, Ry: 1.1, Rt: 1.1, ...extra })
export const concreteMaterial = (name, Fc, extra = {}) => ({ name, type: 'Concrete', grade: name, E: Math.round(4700 * Math.sqrt(Fc)), nu: 0.2, alpha: 1e-5, density: 2400, Fc, ...extra })
/** Short name of a library grade: "JIS SS400 (t ≤ 16)" becomes SS400-t16. */
export function libraryName(row) {
  const base = String(row.grade || row.name || '').replace(/^(ASTM|JIS|GB|EN|AS 1397|TCVN)\s+/, '').replace(/'/g, '').replace(/[^\x20-\x7E]/g, '').replace(/\s+/g, '')
  return (base || row.code) + (row.tmax ? `-t${row.tmax}` : '')
}
/** A material from a row of materials/library.mjs: `properties` as stored there. */
export function fromLibrary({ category, properties: p, ...row }) {
  const common = { E: p.elastic_modulus, nu: p.poisson_ratio, alpha: p.thermal_expansion, density: p.density, library: row.code }
  for (const k of Object.keys(common)) if (common[k] === undefined || common[k] === null) delete common[k]
  const name = libraryName({ grade: row.grade, name: row.name_en, code: row.code, tmax: p.thickness_max })
  return category === 'concrete' ? concreteMaterial(name, p.compressive_strength, common) : steelMaterial(name, p.yield_strength, p.ultimate_strength, common)
}
/** Field names with a problem. */
export function checkMaterial(m) {
  const bad = []; if (!validName(m.name)) bad.push('name')
  for (const k of ['E', 'density', 'alpha', ...(m.type === 'Concrete' ? ['Fc'] : ['Fy', 'Fu', 'Ry', 'Rt'])]) if (!ok(m[k])) bad.push(k)
  if (!(Number.isFinite(m.nu) && m.nu >= 0 && m.nu < 0.5)) bad.push('nu')
  if (m.type !== 'Concrete' && ok(m.Fy) && ok(m.Fu) && m.Fu < m.Fy) bad.push('Fu')
  return [...new Set(bad)]
}

/**
 * Shapes: `dims` in the order of the usual designation. I: h x b x tw x tf. RHS: h x b x t. L: vertical leg x horizontal leg x t.
 * 2L: back to back, vertical leg x horizontal leg (of one angle) x t x gap.
 */
export const SHAPES = Object.freeze({
  I: { text: ['I/H đối xứng', 'Symmetric I/H'], prefix: 'I', dims: ['h', 'b', 'tw', 'tf'] },
  RHS: { text: ['Hộp RHS/SHS', 'Box RHS/SHS'], prefix: 'RHS', dims: ['h', 'b', 't'] },
  CHS: { text: ['Ống tròn CHS', 'Pipe CHS'], prefix: 'CHS', dims: ['D', 't'] },
  ROD: { text: ['Tròn đặc', 'Round bar'], prefix: 'D', dims: ['D'] },
  L: { text: ['Thép góc L', 'Angle L'], prefix: 'L', dims: ['h', 'b', 't'] },
  '2L': { text: ['Hai thép góc 2L', 'Double angle 2L'], prefix: '2L', dims: ['h', 'b', 't', 'gap'] },
})
export const sectionName = (shape, d) => SHAPES[shape].prefix + SHAPES[shape].dims.map(k => (Number.isFinite(d[k]) ? String(d[k]) : '?')).join('x')
export const section = (shape, values, material = '', name = '') => { const dims = Object.fromEntries(SHAPES[shape].dims.map((k, i) => [k, values[i]])); return { name: name || sectionName(shape, dims), auto: !name, shape, material, dims } }
export function checkSection(s, materials = null) {
  const def = SHAPES[s.shape]; if (!def) return ['shape']
  const d = s.dims ?? {}; const bad = validName(s.name) ? [] : ['name']
  for (const k of def.dims) if (k === 'gap' ? !(Number.isFinite(d.gap) && d.gap >= 0) : !ok(d[k])) bad.push(k)
  if (!bad.length) {
    if (s.shape === 'I') { if (2 * d.tf >= d.h) bad.push('tf'); if (d.tw >= d.b) bad.push('tw') }
    if (s.shape === 'RHS' && 2 * d.t >= Math.min(d.h, d.b)) bad.push('t')
    if (s.shape === 'CHS' && 2 * d.t >= d.D) bad.push('t')
    if (['L', '2L'].includes(s.shape) && d.t >= Math.min(d.h, d.b)) bad.push('t')
  }
  if (materials && !materials.some(m => m.name === s.material)) bad.push('material')
  return bad
}

const NUMBER = '\\d+(?:[.,]\\d+)?'
const FORMS = [['2L', /^2L/i, [3, 4]], ['RHS', /^(RHS|SHS|BOX|HOP|TUBE)/i, [2, 3]], ['CHS', /^(CHS|PIPE|ONG|[ØΦ])/i, [2]], ['L', /^L/i, [2, 3]], ['ROD', /^(ROD|RB|D)/i, [1]], ['I', /^(BH|WH|HN|HM|HW|H|I)/i, [4]]]
/** { shape, values } of a designation such as H400x200x8x13, RHS200x100x6, SHS100x4, L75x6, 2L75x75x6x10, D20; otherwise null. */
export function parseDesignation(text) {
  const t = String(text ?? '').trim().replace(/[×*]/g, 'x').replace(/\s+/g, '')
  for (const [shape, prefix, counts] of FORMS) {
    const m = prefix.exec(t); if (!m) continue
    const rest = t.slice(m[0].length).replace(/^[-_]/, ''); if (!new RegExp(`^${NUMBER}(?:[xX/_-]${NUMBER})*$`).test(rest)) continue
    let v = rest.split(/[xX/_-]/).map(n => Number(n.replace(',', '.'))); if (!counts.includes(v.length)) continue
    if ((shape === 'RHS' || shape === 'L') && v.length === 2) v = [v[0], v[0], v[1]]
    if (shape === '2L' && v.length === 3) v = [v[0], v[0], v[1], v[2]]
    return { shape, values: v }
  }
  return null
}
/**
 * Lines copied from Excel: a designation, optionally a name before it and a material after it, in separate cells.
 * { sections, rejected: [{ line, text }] }.
 */
export function parseSections(text, materials, fallback = '') {
  const sections = []; const rejected = []
  String(text ?? '').split(/\r?\n/).forEach((raw, i) => {
    if (!raw.trim()) return
    const cells = raw.split(/\t|;/).map(c => c.trim()).filter(Boolean)
    const at = cells.map(parseDesignation); let k = at.findLastIndex(Boolean)
    if (k < 0) { rejected.push({ line: i + 1, text: raw.trim() }); return }
    const material = cells.slice(k + 1).find(c => materials.some(m => m.name.toLowerCase() === c.toLowerCase()))
    const s = section(at[k].shape, at[k].values, materials.find(m => m.name.toLowerCase() === material?.toLowerCase())?.name ?? fallback, k > 0 ? cells[k - 1] : '')
    if (checkSection(s).length) rejected.push({ line: i + 1, text: raw.trim() }); else sections.push(s)
  })
  return { sections, rejected }
}
/** SAP2000 `Shape` and dimensions in metres. Two angles: t2 is the full width with the gap. */
export function sapShape({ shape, dims: d }) {
  const m = v => Number((v / 1000).toPrecision(12))
  if (shape === 'I') return ['I/Wide Flange', { t3: m(d.h), t2: m(d.b), tf: m(d.tf), tw: m(d.tw), t2b: m(d.b), tfb: m(d.tf) }]
  if (shape === 'RHS') return ['Box/Tube', { t3: m(d.h), t2: m(d.b), tf: m(d.t), tw: m(d.t) }]
  if (shape === 'CHS') return ['Pipe', { t3: m(d.D), tw: m(d.t) }]
  if (shape === 'ROD') return ['Circle', { t3: m(d.D) }]
  if (shape === 'L') return ['Angle', { t3: m(d.h), t2: m(d.b), tf: m(d.t), tw: m(d.t) }]
  return ['Double Angle', { t3: m(d.h), t2: m(2 * d.b + d.gap), SngAngWid: m(d.b), tf: m(d.t), tw: m(d.t), dis: m(d.gap) }]
}
