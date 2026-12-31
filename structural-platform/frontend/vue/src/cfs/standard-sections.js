/**
 * Ready-made C, Z and box sections from the dimension lists given by the user of this module. Depth, flanges and thickness
 * are theirs, and so is the default inside radius of 2 mm; lips and lip angle are assumptions. All of these can be changed
 * for the whole list, or for one section on the page.
 */
import { buildSection } from '../../../../cold-formed/geometry.mjs'

const C_DEPTHS = [150, 200, 220, 250, 300]
const Z_DEPTHS = [200, 220, 250, 300]
export const OPEN_THICKNESSES = [1.5, 1.8, 2, 2.2, 2.4, 2.8, 3]
export const BOX_THICKNESSES = [1.5, 1.8, 2, 2.5, 3, 3.5, 4]
const SHAPES = [
  ...C_DEPTHS.flatMap(depth => [65, 75].map(flange => ({ type: 'C', depth, flangeTop: flange, flangeBottom: flange }))),
  // Z flanges come in these two unequal pairs only.
  ...Z_DEPTHS.flatMap(depth => [[62, 68], [72, 78]].map(([flangeTop, flangeBottom]) => ({ type: 'Z', depth, flangeTop, flangeBottom }))),
  // Named width x depth: the longer side stands upright.
  ...[[150, 150], [100, 150], [60, 120], [50, 100], [40, 80], [175, 175], [200, 200], [100, 200]].map(([width, depth]) => ({ type: 'BOX', depth, width })),
]

/** mm and degrees; the inside radius applies to C, Z and box sections. */
export const assumedDimensions = () => ({ lipC: 20, lipZ: 20, lipAngleZ: 45, insideRadius: 2 })

export const familyName = s => (s.type === 'BOX' ? `B${s.width}x${s.depth}` : s.type === 'C' && s.flangeTop === s.flangeBottom ? `C${s.depth}x${s.flangeTop}` : `${s.type}${s.depth}x${s.flangeTop}x${s.flangeBottom}`)

/** [{name, family, builtIn: true, section}] in list order; shapes the assumptions make impossible are left out. */
export function standardSections(assumed = assumedDimensions()) {
  return SHAPES.flatMap(shape => (shape.type === 'BOX' ? BOX_THICKNESSES : OPEN_THICKNESSES).map(thickness => {
    const { type } = shape
    const lip = type === 'C' ? assumed.lipC : assumed.lipZ
    const section = type === 'BOX'
      ? { ...shape, thickness, insideRadius: assumed.insideRadius }
      : { ...shape, lipTop: lip, lipBottom: lip, thickness, insideRadius: assumed.insideRadius, lipAngleDeg: type === 'C' ? 90 : assumed.lipAngleZ }
    return { name: `${familyName(shape)}x${thickness}`, family: familyName(shape), builtIn: true, section }
  })).filter(r => buildSection(r.section).status === 'COMPUTED')
}

const key = user => `geekcalculus-cfs-standard:${user?.id ?? 'local'}`
const LIMITS = { lipC: [5, 60], lipZ: [5, 60], lipAngleZ: [30, 90], insideRadius: [0, 15] }
export const validAssumptions = a => Object.entries(LIMITS).every(([k, [low, high]]) => Number.isFinite(a?.[k]) && a[k] >= low && a[k] <= high)
export function readAssumptions(storage, user) {
  try {
    const { boxRadiusRatio, ...stored } = JSON.parse(storage.getItem(key(user)) ?? '{}')
    // Stored before the 2 mm default: an unchanged 4 mm was not the user's choice.
    if (boxRadiusRatio !== undefined && stored.insideRadius === 4) delete stored.insideRadius
    const own = { ...assumedDimensions(), ...stored }
    return validAssumptions(own) ? own : assumedDimensions()
  } catch { return assumedDimensions() }
}
export function writeAssumptions(storage, user, value) { storage.setItem(key(user), JSON.stringify(value)) }

/** The user's own sections first; a ready-made one gives way to an own section of the same name. */
export const allSections = (own, assumed) => { const taken = new Set(own.map(r => r.name)); return [...own, ...standardSections(assumed).filter(r => !taken.has(r.name))] }
export const ownSections = rows => rows.filter(r => !r.builtIn)
