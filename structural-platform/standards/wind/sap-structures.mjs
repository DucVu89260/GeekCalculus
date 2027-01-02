/** SAP2000 loads of arched roofs, signs, towers, tanks and rooftop equipment; builders of sap-loads.mjs. Loads that have no surface pressure go to joints or frames. */
import { bandPressure, gustQuiet, quiet } from './common.mjs'
import { flatRoof, leewardWall } from './directional.mjs'
import { rooftop } from './other-structures.mjs'
import { PLACE, bandTops, more, patterns } from './sap-loads.mjs'

const LEAST = 0.77; const n2 = (v, vi = true) => (vi ? v.toFixed(2).replace('.', ',') : v.toFixed(2)); const MEET = ['đón gió', 'windward']; const LEE = ['khuất gió', 'leeward']; const BESIDE = ['mặt bên', 'side']; const SPAN = (a, b) => [`z = ${n2(a)} đến ${n2(b)} m`, `z = ${n2(a, false)} to ${n2(b, false)} m`]
const BANDS = { error: ['Cao độ đỉnh các đoạn phải tăng dần và thấp hơn đỉnh.', 'The tops of the segments must rise and stay below the top.'] }

/** Circular arch of span S and rise f: height above the springline at y, and the area below the curve between two heights. */
export function archShape({ S, f }) {
  const r = (S * S / 4 + f * f) / (2 * f); const centre = f - r; const height = y => centre + Math.sqrt(Math.max(r * r - (y - S / 2) ** 2, 0))
  const width = z => (z <= 0 ? S : 2 * Math.sqrt(Math.max(r * r - (z - centre) ** 2, 0))); const below = (a, b) => { const n = 400; let s = 0; for (let k = 0; k < n; k += 1) s += width(a + (b - a) * (k + 0.5) / n); return s * (b - a) / n }
  return { r, centre, height, width, below }
}
/** Faces as in sap-loads.mjs: walls 1, 4 along the axis and 5, 6 at the ends; roof quarters 2 (next to Y = 0) and 3, centre half 9. */
export function arched(i, { q, G, c, h, pi }, form) {
  const tops = i.he > 0 ? bandTops(form, i.he) : []; if (!tops) return BANDS
  const list = patterns({ second: true }); const inside = p => (p.k === 1 ? -pi : pi); const L = { X: i.W, Y: i.S }; const B = { X: i.S, Y: i.W }; const gusts = { X: gustQuiet(i, { h, B: i.S, L: i.W }).G, Y: G }; const shape = archShape(i); const top = i.he + i.f
  const meets = (face, p) => (p.axis === 'X' ? 5 : 1) === (p.sign > 0 ? face : { 4: 1, 6: 5 }[face])
  const rows = []; const wall = (face, a, b) => list.map(p => gusts[p.axis] * ((p.axis === 'X') !== (face > 4) ? -0.7 * q : meets(face, p) ? 0.8 * bandPressure(i, a, b).q : leewardWall(L[p.axis] / B[p.axis]) * q) + inside(p))
  for (const face of i.he > 0 ? [1, 4, 5, 6] : [5, 6]) {
    const all = face > 4 ? [...tops, top] : tops; const into = { 1: [0, 1], 4: [0, -1], 5: [1, 0], 6: [-1, 0] }[face]
    all.forEach((z, k) => { const a = k ? all[k - 1] : 0; const area = face < 5 ? (z - a) * i.W : z > i.he ? shape.below(a - i.he, z - i.he) : (z - a) * i.S; rows.push({ face, band: [a, z], area: `${form.main}${face}${all.length > 1 ? `-${k + 1}` : ''}`, part: 'main', v: [into[0] * area, into[1] * area, 0], name: more(PLACE[face], ...SPAN(a, z)), zones: list.map(p => ((p.axis === 'X') !== (face > 4) ? BESIDE : meets(face, p) ? MEET : LEE)), values: wall(face, a, z) }) })
  }
  const along = Math.min(...flatRoof(h, i.W).map(k => k.Cp))
  const Cp = (face, p) => (p.axis === 'X' ? (p.second ? -0.18 : along) : face === 9 ? c.centre : (face === 2) === (p.sign > 0) ? (p.second ? c.windward.at(-1) : c.windward[0]) : c.leeward)
  const count = form.panels / 4; const y = k => i.S * k / form.panels; const names = { 2: ['Phần tư vòm phía Y = 0', 'Quarter of the arch next to Y = 0'], 9: ['Nửa giữa vòm', 'Centre half of the arch'], 3: ['Phần tư vòm phía Y = S', 'Quarter of the arch next to Y = S'] }
  for (let k = 0; k < form.panels; k += 1) {
    const face = k < count ? 2 : k < 3 * count ? 9 : 3; const no = k + 1 - { 2: 0, 9: count, 3: 3 * count }[face]; const [a, b] = [y(k), y(k + 1)]; const [za, zb] = [a, b].map(shape.height)
    rows.push({ face, y: [a, b], area: `${form.main}${face}${form.panels > 4 || face === 9 ? `-${no}` : ''}`, part: 'main', roof: true, v: [0, (zb - za) * i.W, -i.W * (b - a)], name: more(names[face], `Y = ${n2(a)} đến ${n2(b)} m`, `Y = ${n2(a, false)} to ${n2(b, false)} m`), zones: list.map(p => (p.axis === 'X' ? ['song song trục', 'parallel to the axis'] : face === 9 ? ['nửa giữa', 'centre half'] : (face === 2) === (p.sign > 0) ? MEET : LEE)), values: list.map(p => q * gusts[p.axis] * Cp(face, p) + inside(p)) })
  }
  return { patterns: list.map(p => p.name), rows, axes: ['Trục X dọc trục vòm, trục Y theo nhịp, gốc tại góc tường 1 và 5. Dấu + và − của tên tải là chiều gió.', 'X runs along the axis of the arch, Y across the span, from the corner of walls 1 and 5. + and − in a pattern name give the direction of the wind.'],
    numbers: ['Số 1: C_{p} mái thứ nhất, +GC_{pi}; số 2: C_{p} thứ nhất, −GC_{pi}; số 3, 4: C_{p} mái thứ hai với +GC_{pi}, −GC_{pi} (hệ số thay thế 6r − 2,1 của phần tư đón gió khi 0,2 ≤ r ≤ 0,3; C_{p} = −0,18 khi gió dọc trục).', 'Number 1: first roof C_{p}, +GC_{pi}; 2: first C_{p}, −GC_{pi}; 3, 4: second roof C_{p} with +GC_{pi}, −GC_{pi} (the alternate 6r − 2.1 of the windward quarter for 0.2 ≤ r ≤ 0.3; C_{p} = −0.18 for wind along the axis).'], notes: [
      ['Vòm chia thành các tấm phẳng có hình chiếu bằng nhau; ranh giới của ba phần nằm tại 1/4 và 3/4 nhịp. Nút của các tấm nằm trên cung tròn.', 'The arch is divided into flat areas of equal plan width; the three parts meet at 1/4 and 3/4 of the span. The joints of the areas lie on the circular arc.'],
      ['Gió dọc trục: cả vòm lấy giá trị của dải bất lợi nhất, thiên về an toàn.', 'Wind along the axis: the whole arch takes the most unfavourable strip, which is conservative.'], ['Tải tối thiểu 27.4.7 và trường hợp 2, 3, 4 của Hình 27.4-8 phải xét riêng.', 'Consider the minimum load of 27.4.7 and cases 2, 3 and 4 of Fig. 27.4-8 separately.']] }
}

/** Rings of a dome from the springline to the top, and the angle of the meridian at each cut. */
export const DOME_RINGS = 3
export function domeShape({ D, f }, sectors) {
  const a = D / 2; const R = (a * a + f * f) / (2 * f); const half = Math.acos((R - f) / R)
  const radius = j => R * Math.sin(half * (1 - j / DOME_RINGS)); const height = j => R * Math.cos(half * (1 - j / DOME_RINGS)) - (R - f)
  return { R, radius, height, joint: (j, k) => { const t = 2 * Math.PI * k / sectors; return [radius(j) * Math.cos(t), radius(j) * Math.sin(t), height(j)] } }
}
/** Domes: flat areas between meridians and rings. Each takes the vertical load of its true piece of the sphere, so the uplift of the report is kept. */
export function domed(i, { q, G, pi, H, at }, form) {
  const sectors = form.panels; const shape = domeShape(i, sectors); const { R } = shape; const list = patterns({ second: true }); const inside = p => (p.k === 1 ? -pi : pi)
  const share = (2 * Math.PI / sectors) / Math.sin(2 * Math.PI / sectors) // plan area of the true piece over that of the flat area
  const mean = (j, k, p) => { const n = 12; const cp = at[p.second ? 1 : 0]; const [r1, r0] = [shape.radius(j), shape.radius(j + 1)]; let sum = 0; let plan = 0
    for (let u = 0; u < n; u += 1) for (let v = 0; v < n; v += 1) { const r = r0 + (r1 - r0) * (u + 0.5) / n; const t = 2 * Math.PI * (k + (v + 0.5) / n) / sectors; const x = p.sign * r * (p.axis === 'X' ? Math.cos(t) : Math.sin(t)); const top = Math.sqrt(Math.max(R * R - x * x, 0)) - (R - i.f); sum += cp(Math.atan2(top, -x) * 180 / Math.PI) * r; plan += r }
    return sum / plan }
  const rows = []; const deg = k => 360 * k / sectors
  for (let j = 0; j < DOME_RINGS; j += 1) for (let k = 0; k < sectors; k += 1) {
    const ring = [shape.joint(j, k), shape.joint(j, k + 1), ...(j < DOME_RINGS - 1 ? [shape.joint(j + 1, k + 1)] : []), shape.joint(j + 1, k)]; const v = [0, 0, 0]
    for (let n = 2; n < ring.length; n += 1) { const [a, b] = [ring[n - 1], ring[n]].map(t => t.map((c, m) => c - ring[0][m])); for (const m of [0, 1, 2]) v[m] -= (a[(m + 1) % 3] * b[(m + 2) % 3] - a[(m + 2) % 3] * b[(m + 1) % 3]) / 2 }
    rows.push({ face: j === 0 ? 2 : j === 1 ? 9 : 3, ring: j, sector: k, area: `${form.main}${j + 1}-${k + 1}`, part: 'main', roof: true, v, name: [`Vành ${j + 1}, góc ${n2(deg(k))} đến ${n2(deg(k + 1))}°`, `Ring ${j + 1}, ${n2(deg(k), false)} to ${n2(deg(k + 1), false)}°`], zones: list.map(p => [true, false].map(vi => [false, true].map(second => `${second ? 'B' : 'A'}: ${n2(mean(j, k, { ...p, second }), vi).replace('-', '−')}`).join('; '))), values: list.map(p => share * (q * G * mean(j, k, p) + inside(p))) })
  }
  return { patterns: list.map(p => p.name), rows, report: list.map(p => H[p.second ? 1 : 0]), axes: ['Gốc tọa độ tại tâm vòm; múi 1 bắt đầu từ trục +X và đánh số ngược chiều kim đồng hồ; vành 1 nằm ở chân vòm. Dấu + và − của tên tải là chiều gió.', 'The origin is at the centre of the dome; sector 1 starts at +X and the numbers run counterclockwise; ring 1 is at the springline. + and − in a pattern name give the direction of the wind.'],
    numbers: ['Số 1, 2: trường hợp A với +GC_{pi}, −GC_{pi}; số 3, 4: trường hợp B với +GC_{pi}, −GC_{pi} (Hình 27.4-2, chú thích 1).', 'Numbers 1, 2: case A with +GC_{pi}, −GC_{pi}; 3, 4: case B with +GC_{pi}, −GC_{pi} (Fig. 27.4-2, note 1).'], notes: [
      [`Vòm chia thành ${DOME_RINGS} vành có chiều dài cung bằng nhau và ${sectors} múi đều nhau; nút nằm trên mặt cầu. Mỗi tấm nhận một giá trị: C_{p} trung bình trên phần mặt cầu của nó; bảng vùng gió ghi C_{p} trung bình của trường hợp A và B.`, `The dome is divided into ${DOME_RINGS} rings of equal arc length and ${sectors} equal sectors, with the joints on the sphere. Each area takes one value: the mean C_{p} over its piece of the sphere; the zone table gives it for cases A and B.`],
      [`Áp lực đã nhân ${n2(share)} để bù phần diện tích bằng mất đi khi thay cung tròn bằng tấm phẳng, nên tổng lực nâng bằng đúng thuyết minh; lực ngang sai khác nhỏ, xem bảng kiểm tra.`, `The pressures are multiplied by ${n2(share, false)} for the plan area lost by flat areas, so the total uplift equals the report; the horizontal force differs slightly, see the check table.`],
      ...(i.hD > 0 ? [['Tải lên thân trụ dưới chân vòm không nằm trong bảng; dùng module ống khói, bồn chứa.', 'The load on the cylinder below the springline is not in the table; use the chimney and tank module.']] : []), ['Trường hợp A và B đều phải xét; tải tối thiểu 27.4.7 xét riêng.', 'Consider both cases A and B, and the minimum load of 27.4.7 separately.']] }
}

/** Plane structures: the wind is normal to the panel, along the global axis `form.axis`. */
const plane = (form, count) => Array.from({ length: count }, (_, k) => [1, -1].map(sign => ({ name: `W${form.axis}${k + 1}${sign > 0 ? '+' : '-'}`, k: k + 1, sign }))).flat()
const along = (form, v) => (form.axis === 'X' ? [v, 0, 0] : [0, v, 0])
const PLANE = form => { const t = form.axis === 'X' ? 'Y' : 'X'; return { t, axes: [`Tấm nằm dọc trục ${t}, gió theo trục ${form.axis}. Đầu thứ nhất là đầu có ${t} nhỏ. Dấu + và − của tên tải là chiều gió.`, `The panel runs along ${t}, the wind along ${form.axis}. The first end is the one with the smaller ${t}. + and − in a pattern name give the direction of the wind.`], sense: [`Giá trị là áp lực thực theo chiều dương của trục ${form.axis}: trục địa phương 3 của tấm phải hướng theo +${form.axis}, nếu ngược lại thì đổi dấu.`, `The values are net pressures in the direction of +${form.axis}: local axis 3 of the areas must point to +${form.axis}; reverse the signs otherwise.`] } }
/** Distances from the first end where a region of case C starts or ends, for wind from either end. */
export function signCuts(i, regions) { const list = [0, i.B]; for (const r of regions) for (const x of [r.end * i.s, i.B - r.end * i.s]) if (x > 1e-6 && x < i.B - 1e-6) list.push(x); return [...list].sort((a, b) => a - b).filter((x, k, all) => !k || x - all[k - 1] > 1e-6) }
export function solid(i, { F, regions }, form) {
  const A = i.B * i.s; const { t, ...text } = PLANE(form); const onlyA = i.edition === '7-22' && i.B / i.s >= 2 - 1e-9; const list = plane(form, regions.length ? 5 : 3).filter(p => !onlyA || p.k === 1 || p.k > 3); const cuts = regions.length ? signCuts(i, regions) : [0, i.B / 2, i.B]; if (!cuts.some(x => Math.abs(x - i.B / 2) < 1e-6)) cuts.splice(cuts.findIndex(x => x > i.B / 2), 0, i.B / 2)
  const sum = regions.reduce((s, r) => s + r.F, 0); const least = Math.max(1, LEAST * A / sum); const at = d => regions.find(r => d < r.end * i.s) ?? regions.at(-1)
  const strips = cuts.slice(1).map((b, k) => [cuts[k], b]); const part = (m, p) => (p.k === 1 ? F / A : p.k < 4 ? F / A * ((m < i.B / 2) === (p.k === 2) ? 1.8 : 0.2) : at(p.k === 4 ? m : i.B - m).p * least)
  const zone = (m, p) => { if (p.k === 1) return ['A', 'A']; if (p.k < 4) return (m < i.B / 2) === (p.k === 2) ? ['B, 1,8p', 'B, 1.8p'] : ['B, 0,2p', 'B, 0.2p']; const r = at(p.k === 4 ? m : i.B - m); return r.end * i.s > i.B - 1e-6 ? [`C, từ ${n2(r.start * i.s)} m`, `C, from ${n2(r.start * i.s, false)} m`] : [`C, ${n2(r.start * i.s)} đến ${n2(r.end * i.s)} m`, `C, ${n2(r.start * i.s, false)} to ${n2(r.end * i.s, false)} m`] }
  const rows = strips.map(([a, b], k) => ({ face: 1, x: [a, b], area: `${form.main}${k + 1}`, part: 'main', v: along(form, (b - a) * i.s), name: [`${t} = ${n2(a)} đến ${n2(b)} m`, `${t} = ${n2(a, false)} to ${n2(b, false)} m`], zones: list.map(p => zone((a + b) / 2, p)), values: list.map(p => p.sign * part((a + b) / 2, p)) }))
  return { patterns: list.map(p => p.name), rows, ...text, report: list.map(p => (p.k < 4 ? F : sum * least)), numbers: [`Số 1: trường hợp A${onlyA ? '' : '; số 2, 3: trường hợp B, lệch về đầu thứ nhất, đầu thứ hai'}` + (regions.length ? '; số 4, 5: trường hợp C, gió xiên từ đầu thứ nhất, đầu thứ hai' : '') + ' (Hình 29.4-1).', `Number 1: case A${onlyA ? '' : '; 2, 3: case B, toward the first end, the second end'}` + (regions.length ? '; 4, 5: case C, oblique wind from the first end, the second end' : '') + ' (Fig. 29.4-1).'], notes: [
    onlyA ? ['B/s ≥ 2: không cần xét trường hợp B (Hình 29.4-1).', 'B/s ≥ 2: case B need not be considered (Fig. 29.4-1).'] : ['Trường hợp B: lực F lệch tâm 0,2B được thay bằng 1,8p trên một nửa bề ngang và 0,2p trên nửa kia, cho đúng F và đúng mô men xoắn 0,2BF.', 'Case B: the force F at the eccentricity 0.2B is replaced by 1.8p on one half of the width and 0.2p on the other, which gives the same F and the same torsion 0.2BF.'],
    ...(i.s / i.h > 0.999 ? [['Tường đặt trên đất: hợp lực theo tiêu chuẩn cao hơn trọng tâm tấm 0,05h (Hình 29.4-1, chú thích 3). Tải phân bố đều không thể hiện phần này: mô men tại chân phải lấy theo thuyết minh, lớn hơn 10%.', 'Wall on the ground: the resultant of the standard is 0.05h above the centroid (Fig. 29.4-1, note 3). A uniform load does not show it: take the base moment of the report, which is 10% larger.']] : []),
    ...(i.corner ? [['Tải lên đoạn góc bẻ L_{r} không nằm trong bảng.', 'The load on the return corner L_{r} is not in the table.']] : []), ...(least > 1 ? [['Trường hợp C đã nhân lên cho đủ lực tối thiểu 0,77 kPa (29.8).', 'Case C is scaled up to the minimum of 0.77 kPa (29.8).']] : [])] }
}
export function lattice(i, { F }, form) {
  const list = plane(form, 1); const A = i.B * i.s; const { t, ...text } = PLANE(form)
  return { patterns: list.map(p => p.name), ...text, report: list.map(() => F), rows: [{ face: 1, x: [0, i.B], area: `${form.main}1`, part: 'main', v: along(form, A), name: ['Diện tích bao của khung', 'Gross area of the framework'], zones: list.map(() => MEET), values: list.map(p => p.sign * F / A) }], numbers: ['Số 1: gió vuông góc mặt khung.', 'Number 1: wind normal to the framework.'], notes: [['Giá trị là F chia cho diện tích bao B × s. Tấm none phủ toàn bộ khung và truyền tải về các thanh.', 'The value is F over the gross area B × s. One area without stiffness covers the framework and passes the load to the members.']] }
}

/** Force and its moment about z0 of the report segments [{ a, z, F }] between z0 and z1; each segment carries its force evenly. */
function share(rows, key, z0, z1) { let F = 0; let S = 0; for (const r of rows) { const a = Math.max(r.a, z0); const b = Math.min(r.z, z1); if (b > a) { const f = r[key] * (b - a) / (r.z - r.a); F += f; S += f * ((a + b) / 2 - z0) } } return { F, S } }
const total = (rows, key) => rows.reduce((s, r) => s + r[key], 0)
const UPRIGHT = ['Trục Z thẳng đứng, gốc tại mặt đất. Dấu + và − của tên tải là chiều gió.', 'Z is vertical, from the ground. + and − in a pattern name give the direction of the wind.']
const GLOBAL = ['Giá trị theo trục tổng thể (GLOBAL).', 'The values are in the global axes (GLOBAL).']
const MINE = [1, -1]
/** The structure as one line of frames: trapezoidal load with the force and the moment of the report. */
export function stack(i, { rows, F }, form) {
  const tops = bandTops(form, i.h, i.z0); if (!tops) return BANDS; const list = ['X', 'Y'].flatMap(axis => MINE.map(sign => ({ name: `W${axis}1${sign > 0 ? '+' : '-'}`, axis, sign })))
  return { table: 'frame', patterns: list.map(p => p.name), axes: UPRIGHT, sense: GLOBAL, report: list.map(() => F), numbers: ['Số 1: gió theo phương bất lợi nhất của tiết diện.', 'Number 1: the most unfavourable wind direction of the section.'], notes: [
    ['Mô hình một trục thanh thẳng đứng: mỗi đoạn là một thanh, vẽ từ dưới lên. Tải hình thang w_{A}, w_{B} (kN/m) cho đúng lực và mô men của thuyết minh trong từng đoạn.', 'Model of one vertical line of frames: one frame for each segment, drawn upward. The trapezoidal load w_{A}, w_{B} (kN/m) has the force and the moment of the report in each segment.'],
    ['Không xuất tải cho tấm vỏ: Hình 29.5-1 chỉ cho lực tổng trên một đơn vị chiều cao, không cho phân bố áp lực quanh chu vi. Áp lực cục bộ của vỏ mỏng phải kiểm tra riêng.', 'No loads for shell areas: Fig. 29.5-1 gives the total force per height only, not the pressure around the perimeter. Check the local pressure on a thin shell separately.']],
    rows: tops.map((b, k) => { const a = k ? tops[k - 1] : i.z0; const l = b - a; const { F: f, S } = share(rows, 'F', a, b); const w = [(4 * f * l - 6 * S) / l ** 2, (6 * S - 2 * f * l) / l ** 2]; return { area: `${form.main}${k + 1}`, part: 'main', span: [a, b], name: SPAN(a, b), zones: list.map(() => MEET), values: list.map(p => w.map(v => p.sign * v)), axis: list.map(p => p.axis) } }) }
}
/** Forces on the leg joints of each level; the force of a segment goes to its two levels by the lever rule. */
export function mast(i, { rows }, form) {
  const tops = bandTops(form, i.h); if (!tops) return BANDS; const legs = i.section === 'square' ? 4 : 3; const zs = [0, ...tops]; const half = Math.SQRT1_2
  const list = [...['X', 'Y'].flatMap(axis => MINE.map(sign => ({ name: `W${axis}1${sign > 0 ? '+' : '-'}`, key: 'F', d: axis === 'X' ? [sign, 0] : [0, sign] }))), ...(legs === 4 ? [['WX2+', [half, half]], ['WX2-', [-half, -half]], ['WY2+', [-half, half]], ['WY2-', [half, -half]]].map(([name, d]) => ({ name, key: 'Fd', d })) : [])]
  const at = key => zs.map((_, k) => { let P = 0; if (k) { const { S } = share(rows, key, zs[k - 1], zs[k]); P += S / (zs[k] - zs[k - 1]) } if (k < zs.length - 1) { const { F, S } = share(rows, key, zs[k], zs[k + 1]); P += F - S / (zs[k + 1] - zs[k]) } return P }); const P = { F: at('F'), Fd: at('Fd') }
  return { table: 'joint', patterns: list.map(p => p.name), axes: UPRIGHT, sense: GLOBAL, report: list.map(p => total(rows, p.key) * Math.max(...p.d.map(Math.abs))), levels: zs, legs,
    numbers: legs === 4 ? ['Số 1: gió vuông góc mặt tháp; số 2: gió theo đường chéo, WX2+ theo (+X, +Y), WX2- theo (−X, −Y), WY2+ theo (−X, +Y), WY2- theo (+X, −Y) (Hình 29.5-3).', 'Number 1: wind normal to a face; 2: wind along a diagonal, WX2+ toward (+X, +Y), WX2- toward (−X, −Y), WY2+ toward (−X, +Y), WY2- toward (+X, −Y) (Fig. 29.5-3).'] : ['Số 1: gió vuông góc mặt tháp, dùng cho cả hai phương (Hình 29.5-3).', 'Number 1: wind normal to a face, used for both axes (Fig. 29.5-3).'],
    notes: [['Nút đặt tại các chân tháp ở từng cao độ: số thứ nhất là cao độ (0 là chân tháp), số thứ hai là chân. Lực của mỗi đoạn chia về hai cao độ theo cánh tay đòn và chia đều cho các chân, nên đúng tổng lực và mô men của thuyết minh.', 'The joints are on the tower legs at each level: the first number is the level (0 is the base), the second the leg. The force of a segment goes to its two levels by the lever rule and evenly to the legs, which keeps the force and the moment of the report.'], ['Không xuất tải cho tấm: hệ số của Hình 29.5-3 áp dụng cho diện tích đặc của một mặt và đã gồm tất cả các mặt.', 'No area loads: the coefficients of Fig. 29.5-3 apply to the solid area of one face and already include every face.']],
    rows: zs.flatMap((z, k) => Array.from({ length: legs }, (_, leg) => ({ area: `${form.main}${k}-${leg + 1}`, part: 'main', level: k, leg, name: [`z = ${n2(z)} m, chân ${leg + 1}`, `z = ${n2(z, false)} m, leg ${leg + 1}`], zones: list.map(() => MEET), values: list.map(p => [...p.d.map(d => d * P[p.key][k] / legs), 0]) }))) }
}
/** Lateral force and uplift at the centroid of the equipment. The other plan direction swaps the sides of the equipment and of the building. */
export function equipment(i, g, form) {
  const silent = { ...quiet, block: () => {}, result: () => {}, table: () => {} }; const other = rooftop.run(silent, { ...i, b: i.l, l: i.b, B: i.L, L: i.B }); const list = patterns({ second: form.cases === 'both' }); const of = p => (p.axis === 'Y' ? g : other)
  return { table: 'joint', patterns: list.map(p => p.name), report: list.map(p => of(p).F), axes: ['Trục X dọc bề ngang b của thiết bị, trục Y theo l. Gió theo Y là hướng gió của thuyết minh; gió theo X tính lại với b và l, B và L đổi chỗ. Dấu + và − của tên tải là chiều gió.', 'X runs along the width b of the equipment, Y along l. Wind along Y is the wind of the report; wind along X is calculated with b and l, B and L exchanged. + and − in a pattern name give the direction of the wind.'], sense: [`${GLOBAL[0]} F3 dương là lực nhổ hướng lên.`, `${GLOBAL[1]} Positive F3 is uplift.`],
    numbers: ['Mọi số đều cùng giá trị, để dùng chung tên tải với nhà bên dưới.', 'Every number has the same value, so that the patterns are shared with the building below.'], notes: [[`Đặt một nút tại trọng tâm thiết bị, cao hơn mặt mái ${n2(i.gap + i.t / 2)} m, nối cứng với các điểm đỡ. M lật của thuyết minh lấy quanh mép khuất gió.`, `Put one joint at the centroid of the equipment, ${n2(i.gap + i.t / 2, false)} m above the roof, with rigid links to the supports. The report takes the overturning moment about the leeward edge.`], ...(g.U ? [] : [['h > 18,3 m: tiêu chuẩn không quy định lực nhổ cho thiết bị nên F3 = 0; người thiết kế tự đánh giá.', 'h > 18.3 m: the standard gives no uplift for equipment, so F3 = 0; the designer has to assess it.']])],
    rows: [{ area: `${form.main}1`, part: 'main', name: ['Trọng tâm thiết bị', 'Centroid of the equipment'], zones: list.map(() => MEET), values: list.map(p => { const { F, U } = of(p); return [p.axis === 'X' ? p.sign * F : 0, p.axis === 'Y' ? p.sign * F : 0, U ?? 0] }) }] }
}
