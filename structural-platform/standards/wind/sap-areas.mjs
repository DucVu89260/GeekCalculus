/**
 * Area loads of the Envelope Procedure for a SAP2000 model of a gable or flat roofed building.
 * Areas: A, C are the end walls (A first along X), B, D the side walls, M1 the roof slope next to D, M2 the slope next to B.
 * End strips: 1E wall B, 2E slope M2, 3E slope M1, 4E wall D, 5E wall A, 6E wall C; suffix 1 is at A (or B for 5E, 6E), suffix 2 at C (or D).
 * Wind X runs along the ridge from A to C, wind Y across it from B to D. Loads are kPa, plus toward the surface.
 */
const WALL_B = ['Tường dọc B', 'Side wall B']; const WALL_D = ['Tường dọc D', 'Side wall D']; const SLOPE_1 = ['Mái phía D', 'Roof next to D']; const SLOPE_2 = ['Mái phía B', 'Roof next to B']; const END_A = ['Tường hồi A', 'End wall A']; const END_C = ['Tường hồi C', 'End wall C']
const strip = (name, at) => [`${name[0]}, dải mép tại ${at}`, `${name[1]}, edge strip at ${at}`]
export const AREAS = [
  { id: 'A', name: END_A, wall: 'A' }, { id: 'B', name: WALL_B, side: 'B' }, { id: 'C', name: END_C, wall: 'C' }, { id: 'D', name: WALL_D, side: 'D' }, { id: 'M1', name: SLOPE_1, side: 'D', roof: true }, { id: 'M2', name: SLOPE_2, side: 'B', roof: true },
  ...['A', 'C'].flatMap((end, k) => [['1E', WALL_B, 'B', false], ['2E', SLOPE_2, 'B', true], ['3E', SLOPE_1, 'D', true], ['4E', WALL_D, 'D', false]].map(([z, name, side, roof]) => ({ id: `${z}${k + 1}`, name: strip(name, end), side, roof, end }))),
  ...['B', 'D'].flatMap((near, k) => [['5E', END_A, 'A'], ['6E', END_C, 'C']].map(([z, name, wall]) => ({ id: `${z}${k + 1}`, name: strip(name, near), wall, near }))),
]
/** Zone of Fig. 28.4-1 on an area for wind along `axis` toward `sign`, windward corner at end `cx` and side `cy`. `both` puts the edge zones at the two corners of the windward face. Null: no coefficient in the figure. */
export function zoneOn(area, axis, cx, cy, both) {
  if (area.wall) { if (axis === 'Y') return null; return `${area.wall === cx ? 5 : 6}${area.near && (both || area.near === cy) ? 'E' : ''}` }
  const zone = area.roof ? (area.side === cy ? 2 : 3) : area.side === cy ? 1 : 4
  return `${zone}${area.end && (area.end === cx || (both && axis === 'Y')) ? 'E' : ''}`
}
/** Load patterns: number 1 has +GCpi, 2 has −GCpi; the sign is the direction of the wind; a letter names the corner when each corner is taken in turn. */
export function patterns(corners) {
  const list = []
  for (const k of [1, 2]) for (const [axis, sign] of [['X', '+'], ['X', '-'], ['Y', '+'], ['Y', '-']]) {
    const windward = sign === '+' ? { X: 'A', Y: 'B' }[axis] : { X: 'C', Y: 'D' }[axis]
    if (!corners) { list.push({ name: `W${axis}${k}${sign}`, k, axis, cx: axis === 'X' ? windward : 'A', cy: axis === 'Y' ? windward : sign === '+' ? 'B' : 'D', both: true }); continue }
    for (const c of axis === 'X' ? ['B', 'D'] : ['A', 'C']) list.push({ name: `W${axis}${k}${sign}${c}`, k, axis, cx: axis === 'X' ? windward : c, cy: axis === 'Y' ? windward : c, both: false })
  }
  return list
}
export function areaLoads({ q, GCpi, caseA, caseB, corners }) {
  const list = patterns(corners)
  return { patterns: list.map(p => p.name), rows: AREAS.map(area => ({ area: area.id, name: area.name, values: list.map(p => { const z = zoneOn(area, p.axis, p.cx, p.cy, p.both); return z === null ? null : q * ((p.axis === 'Y' ? caseA : caseB)[z] + (p.k === 1 ? -GCpi : GCpi)) }) })) }
}
/** Rows for the SAP2000 table "Area Loads - Uniform To Frame", tab separated with a decimal point. */
export const sapText = loads => [['Area', 'LoadPat', 'CoordSys', 'Dir', 'UnifLoad', 'DistType'], ['', '', '', '', 'KN/m2', ''], ...loads.rows.flatMap(r => r.values.flatMap((v, k) => (v === null ? [] : [[r.area, loads.patterns[k], 'Local', '3', v.toFixed(4), 'One way']])))].map(r => r.join('\t')).join('\n')
