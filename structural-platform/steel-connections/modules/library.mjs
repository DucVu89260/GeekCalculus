/**
 * Rolled H sections (JIS G 3192 sizes) and grades of the material library that fill the input fields.
 * Area, Z and k follow from the size and the fillet radius; every filled value stays editable.
 */
import { electrodeGroups, rodGroups, rods, steelGroups, steels } from '../../materials/library.mjs'
import { fieldsOf, write } from './base.mjs'

// d x bf x tw x tf, r (mm)
const H = `100x100x6x8 8|125x125x6.5x9 8|150x75x5x7 8|150x100x6x9 8|150x150x7x10 8|175x175x7.5x11 13|194x150x6x9 8|198x99x4.5x7 8|200x100x5.5x8 8|200x200x8x12 13|244x175x7x11 13|248x124x5x8 8|250x125x6x9 8|250x250x9x14 13|294x200x8x12 13|298x149x5.5x8 13|300x150x6.5x9 13|300x300x10x15 13|340x250x9x14 13|346x174x6x9 13|350x175x7x11 13|350x350x12x19 13|390x300x10x16 13|396x199x7x11 13|400x200x8x13 13|400x400x13x21 22|440x300x11x18 13|446x199x8x12 13|450x200x9x14 13|488x300x11x18 13|496x199x9x14 13|500x200x10x16 13|588x300x12x20 13|596x199x10x15 13|600x200x11x17 13|700x300x13x24 18|800x300x14x26 18|900x300x16x28 18`
export const SECTIONS = H.split('|').map(row => {
  const [size, r] = row.split(' '); const [d, bf, tw, tf] = size.split('x').map(Number); const R = Number(r); const h = d - 2 * tf
  const fillets = (4 - Math.PI) * R ** 2; const quarter = R ** 2 * (1 - Math.PI / 4)
  // Lever arm of one corner fillet from the flange face: R(10 − 3π)/(12 − 3π).
  const arm = h / 2 - R * (10 - 3 * Math.PI) / (12 - 3 * Math.PI)
  return { name: `H${size}`, d, bf, tw, tf, k: tf + R, A: Math.round(2 * bf * tf + h * tw + fillets), Zx: Math.round(bf * tf * (d - tf) + tw * h ** 2 / 4 + 4 * quarter * arm) }
})
const keysOf = section => new Set(section.fields.map(f => f.key))
/** Field prefixes of a form section that a rolled shape can fill, and those that a steel grade can fill. */
export function shapesIn(section) { const k = keysOf(section); return [...k].filter(x => x.endsWith('.d') && k.has(`${x.slice(0, -2)}.tw`)).map(x => x.slice(0, -2)) }
export function steelsIn(section) { const k = keysOf(section); return [...k].filter(x => x.endsWith('.Fy') && k.has(`${x.slice(0, -3)}.Fu`)).map(x => x.slice(0, -3)) }
const fill = (calculator, form, prefix, values) => { const keys = new Set(fieldsOf(calculator).map(f => f.key)); for (const [k, v] of Object.entries(values)) if (keys.has(`${prefix}.${k}`)) write(form, `${prefix}.${k}`, v) }
export const fillShape = (calculator, form, prefix, name) => { const s = SECTIONS.find(r => r.name === name); if (s) { const { name: _, ...v } = s; fill(calculator, form, prefix, v) } }
/** Electrodes fill F_EXX; threaded rods fill f_ya and f_uta of bonded anchors. Steel, electrodes and rods come from the material library. */
export function electrodesIn(section) { return [...keysOf(section)].filter(x => x.endsWith('.Fexx')).map(x => x.slice(0, -5)) }
export function rodsIn(section) { const k = keysOf(section); return [...k].filter(x => x.endsWith('.tcr') && k.has(`${x.slice(0, -4)}.fy`)).map(x => x.slice(0, -4)) }
export const fillSteel = (calculator, form, prefix, code) => { const s = steels.find(r => r.code === code); if (s) fill(calculator, form, prefix, { Fy: s.Fy, Fu: s.Fu }) }
export const fillElectrode = (calculator, form, prefix, code) => { const w = electrodeGroups.flatMap(g => g.items).find(r => r.code === code); if (w) fill(calculator, form, prefix, { Fexx: w.Fexx }) }
export const fillRod = (calculator, form, prefix, code) => { const r = rods.find(q => q.code === code); if (r) fill(calculator, form, prefix, { fy: r.fy, fu: r.fu }) }
export { electrodeGroups, rodGroups, steelGroups }
