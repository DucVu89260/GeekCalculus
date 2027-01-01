/**
 * Rolled H sections (JIS G 3192 sizes) and grades of the material library that fill the input fields.
 * Area, Z and k follow from the size and the fillet radius; every filled value stays editable.
 */
import { catalogSections, electrodeGroups, live, rebarGroups, rodGroups, steelGroups, studGroups, steels } from '../../materials/library.mjs'
import { CONCRETE } from './anchor-products.mjs'
import { defaults, fieldsOf, read, write } from './base.mjs'

// d x bf x tw x tf, r (mm)
const H = `100x100x6x8 8|125x125x6.5x9 8|150x75x5x7 8|150x100x6x9 8|150x150x7x10 8|175x175x7.5x11 13|194x150x6x9 8|198x99x4.5x7 8|200x100x5.5x8 8|200x200x8x12 13|244x175x7x11 13|248x124x5x8 8|250x125x6x9 8|250x250x9x14 13|294x200x8x12 13|298x149x5.5x8 13|300x150x6.5x9 13|300x300x10x15 13|340x250x9x14 13|346x174x6x9 13|350x175x7x11 13|350x350x12x19 13|390x300x10x16 13|396x199x7x11 13|400x200x8x13 13|400x400x13x21 22|440x300x11x18 13|446x199x8x12 13|450x200x9x14 13|488x300x11x18 13|496x199x9x14 13|500x200x10x16 13|588x300x12x20 13|596x199x10x15 13|600x200x11x17 13|700x300x13x24 18|800x300x14x26 18|900x300x16x28 18`
const shapeOf = ({ name, d, bf, tw, tf, r: R }) => {
  const h = d - 2 * tf; const fillets = (4 - Math.PI) * R ** 2; const quarter = R ** 2 * (1 - Math.PI / 4)
  // Lever arm of one corner fillet from the mid-depth: the fillet lies R(10 − 3π)/(12 − 3π) from the flange face.
  const arm = h / 2 - R * (10 - 3 * Math.PI) / (12 - 3 * Math.PI); const Ix = (bf * d ** 3 - (bf - tw) * h ** 3) / 12 + 4 * quarter * arm ** 2
  return { name, code: name, en: name, d, bf, tw, tf, k: tf + R, A: Math.round(2 * bf * tf + h * tw + fillets), Ix: Math.round(Ix), Zx: Math.round(bf * tf * (d - tf) + tw * h ** 2 / 4 + 4 * quarter * arm) }
}
export const SECTIONS = H.split('|').map(row => { const [size, r] = row.split(' '); const [d, bf, tw, tf] = size.split('x').map(Number); return shapeOf({ name: `H${size}`, d, bf, tw, tf, r: Number(r) }) })
/** The list above and the symmetric I sections of the section database; those carry no fillet radius, so k = t_f. */
export const shapeGroups = live(() => [{ group: 'JIS G 3192', items: SECTIONS }, ...(catalogSections().length ? [{ group: 'Database', items: catalogSections().map(s => ({ ...shapeOf({ ...s, r: 0 }), code: `db:${s.code}`, name: s.name, en: s.en, k: undefined })) }] : [])])

/** Name of a steel without its thickness band, so that the bands of one grade can be found. */
const family = name => name.replace(/\s*\([^)]*≤[^)]*\)\s*$/, '')
/** R_y of AISC 341-16 Table A3.1 for the ASTM grades of the library: [rolled shapes, plates]. */
const RY = { astm_a36: [1.5, 1.3], astm_a572_50: [1.1, 1.1], astm_a992: [1.1, null] }
const partOf = p => p.prefix.split('.').at(-1)
const PARTS = { cage: ['thép dọc', 'longitudinal bars'], tie: ['thép đai', 'ties'], beam: ['dầm', 'beam'], column: ['cột', 'column'], plate: ['bản', 'plate'], web: ['bản bụng', 'web plate'], support: ['cấu kiện đỡ', 'support'], angle: ['thép góc', 'angle'], gusset: ['bản mã', 'gusset'], brace: ['thanh giằng', 'brace'], chord: ['thanh cánh', 'chord'], branch: ['thanh nhánh', 'branch'] }
/** Concrete as f'_c: classes B and old grades M are converted, and say so with "≈"; EN and ACI classes are cylinder strengths. */
const concreteGroups = live(() => [['B', 'TCVN 5574:2018'], ['M', 'M (TCVN)'], ['CYLINDER', 'EN, ACI']].map(([rule, group]) => ({ group, items: CONCRETE.filter(c => c.rule === rule).map(c => { const converted = rule !== 'CYLINDER'; return { code: converted ? `class:${c.key}` : c.key, key: c.key, fc: c.fc, converted, name: converted ? `${c.name} (f'c ≈ ${String(c.fc).replace('.', ',')})` : c.name, en: converted ? `${c.en} (f'c ≈ ${c.fc})` : c.en } }) })).filter(g => g.items.length))
const KINDS = {
  shape: { label: ['Thép hình H', 'H section'], groups: shapeGroups },
  steel: { label: ['Mác thép', 'Steel grade'], groups: steelGroups },
  stiffener: { label: ['Mác thép sườn', 'Stiffener steel grade'], groups: steelGroups },
  rod: { label: ['Mác thanh ren', 'Rod grade'], groups: rodGroups },
  stud: { label: ['Loại đinh', 'Stud type'], groups: studGroups },
  electrode: { label: ['Loại que hàn', 'Electrode'], groups: electrodeGroups },
  rebar: { label: ['Mác cốt thép', 'Bar grade'], groups: rebarGroups },
  concrete: { label: ['Cấp bê tông', 'Concrete class'], groups: concreteGroups },
}
/** Parts that take their steel from the same fields as `<prefix>.t`. */
const MORE = { plate: ['t', 'inner.t'], seat: ['seat.tp'], tee: ['tee.ts'], pin: ['pin.d'], rafter: ['haunch.tf', 'haunch.tw'] }
/** A total of several parts says nothing about the thickness of one of them, so it gives no band. */
const isTotal = f => /^Total thickness/.test(f.label[1])
/**
 * Library choices of one form section: { id, kind, prefix, label, groups, targets, thickness }. `targets` maps a property of the
 * library item to the field it governs (a shape also fills k, A, I_x and Z_x); a choice stands for the input only while these fields hold its values.
 */
export function pickersIn(section, calculator) {
  const fields = new Map((calculator ? fieldsOf(calculator) : section.fields).map(f => [f.key, f]))
  const keys = new Set(section.fields.map(f => f.key)); const prefixes = [...new Set([...keys].filter(k => k.includes('.')).map(k => k.slice(0, k.lastIndexOf('.'))))]
  const targets = (g, map) => Object.fromEntries(Object.entries(map).map(([p, k]) => [p, `${g}.${k}`]).filter(([, k]) => keys.has(k)))
  const thickness = g => [...['tf', 'tw', 't'].map(k => `${g}.${k}`), ...(MORE[g] ?? [])].map(k => fields.get(k)).filter(f => f && !isTotal(f))
  const of = { shape: g => (keys.has(`${g}.d`) && keys.has(`${g}.tw`) ? targets(g, { d: 'd', bf: 'bf', tw: 'tw', tf: 'tf', k: 'k', A: 'A', Ix: 'Ix', Zx: 'Zx' }) : {}), steel: g => targets(g, { Fy: 'Fy', Fu: 'Fu' }), stiffener: g => targets(g, { Fy: 'Fys' }), rod: g => (keys.has(`${g}.tcr`) ? targets(g, { fy: 'fy', fu: 'fu' }) : {}), stud: g => targets(g, { fy: 'fya', fu: 'futa' }), electrode: g => targets(g, { Fexx: 'Fexx' }), rebar: g => (keys.has(`${g}.As`) || keys.has(`${g}.db`) || g === 'tie' ? targets(g, { fy: 'fy' }) : {}), concrete: g => (keys.has(`${g}.class`) ? {} : targets(g, { fc: 'fc' })) }
  return Object.keys(KINDS).flatMap(kind => prefixes.map(g => ({ id: `${g}.${kind}`, kind, prefix: g, label: KINDS[kind].label, rolled: fields.has(`${g}.tf`), seismic: kind === 'steel' && fields.has(`${g}.Ry`), groups: KINDS[kind].groups, targets: of[kind](g), thickness: kind === 'steel' ? thickness(g) : kind === 'stiffener' ? [fields.get(`${g}.ts`)].filter(Boolean) : [], fields: Object.values(of[kind](g)).map(k => fields.get(k)) })).filter(p => Object.keys(p.targets).length)
    .map((p, _, all) => (all.length > 1 && PARTS[partOf(p)] ? { ...p, label: p.label.map((t, i) => `${t} (${PARTS[partOf(p)][i]})`) } : p)))
}
export const pickersOf = calculator => calculator.sections.flatMap(s => pickersIn(s, calculator))
const shownField = (f, form) => !f.show || f.show(form)
/** Whether a choice applies to the input now: a rolled H section needs all of its dimensions, so it is not offered for an HSS column. */
export const applies = (picker, form) => (picker.kind === 'shape' ? picker.fields.every(f => shownField(f, form)) : picker.fields.some(f => shownField(f, form)))
export const itemOf = (picker, code) => picker.groups.flatMap(g => g.items).find(i => i.code === code) ?? null
const holds = (form, picker, item) => Object.entries(picker.targets).every(([p, k]) => item[p] === undefined || read(form, k) === item[p]) // a database section has no k of its own
/** The chosen library item while the fields still hold its values, otherwise null: the input is then the user's own. */
export function chosenItem(form, picker) { const item = itemOf(picker, form.library?.[picker.id]); return item && holds(form, picker, item) ? item : null }
/** Writes the values of a library item into the form and remembers the choice. An empty code only forgets it. */
export function choose(calculator, form, picker, code) {
  const item = itemOf(picker, code); const keys = new Set(fieldsOf(calculator).map(f => f.key)); const ry = `${picker.prefix}.Ry`
  // An R_y that came from the previous grade goes back to the default; a value typed by the user stays.
  if (item && picker.kind === 'steel' && keys.has(ry)) { const own = tableRy(picker, code); const old = tableRy(picker, chosenItem(form, picker)?.code); if (own) write(form, ry, own); else if (old && read(form, ry) === old) write(form, ry, read(defaults(calculator), ry)) }
  form.library = { ...form.library, [picker.id]: item ? code : '' }; if (!item) return
  for (const [p, k] of Object.entries(picker.targets)) write(form, k, item[p] ?? item.tf)
}
const tableRy = (picker, code) => RY[code]?.[picker.rolled ? 0 : 1]
/** The chosen grade when AISC 341-16 gives no R_y for it and the calculation needs one. */
export function ryProblem(form, picker) { const item = picker.seismic ? chosenItem(form, picker) : null; return item && !tableRy(picker, item.code) ? item : null }
/** Where the part is outside the thickness band of the chosen steel: { t, item, better }, `better` being the right band of the same grade. */
export function bandProblem(form, picker) {
  const item = picker.thickness.length ? chosenItem(form, picker) : null; const t = Math.max(...picker.thickness.filter(f => shownField(f, form)).map(f => Number(read(form, f.key)) || 0)); const inside = s => t <= (s.tmax ?? Infinity) && (t > s.tmin || s.tmin === 0)
  if (!item || !(t > 0) || inside(item)) return null
  return { t, item, better: steels.find(s => family(s.name) === family(item.name) && inside(s)) ?? null }
}
/** The library items that the default input of a calculator stands for. */
const USUAL = { shape: [], steel: ['astm_a572_50', 'jis_ss400_t16', 'astm_a36', 'as_g450'], stiffener: ['astm_a572_50'], rod: ['rod_hasu_8_8'], stud: ['stud_aws_type_b'], electrode: ['aws_e70xx'], rebar: ['astm_a615_60'], concrete: ['en_c25_30', 'en_c30_37'] }
export function usualChoices(calculator, form) {
  return Object.fromEntries(pickersOf(calculator).map(p => { const codes = p.kind === 'shape' ? SECTIONS.map(s => s.code) : USUAL[p.kind]; return [p.id, codes.find(c => { const item = itemOf(p, c); return item && holds(form, p, item) }) ?? ''] }))
}
export { electrodeGroups, rodGroups, steelGroups, steels }
