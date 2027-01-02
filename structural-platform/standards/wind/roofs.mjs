/** Chapter 27 Part 1: domed roofs, arched roofs and open buildings with free roofs. */
import { SURFACE_NOTE, bandPressure, enclosureSection, gust, gustSection, internalPressure, levels, siteSection, velocityAt } from './common.mjs'
import { FT, FT2, linear, num, pick, require, tick, zero } from './core.mjs'
import { GCp, LOW_ROOFS, laterRoof, slopeFigure } from './cladding-data.mjs'
import { flatRoof, leewardWall } from './directional.mjs'
import { isLater, own } from './editions.mjs'
import { canvas, local } from './figure.mjs'

const BASIS = (vi, en) => [`ASCE/SEI 7-10, Chương 26 và Chương 27 Phần 1, ${vi}.`, `ASCE/SEI 7-10, Chapter 26 and Chapter 27 Part 1, ${en}.`]
export const MIN_CLADDING = 0.77
/** Chapter 30 of ASCE 7-10 takes z of at least 30 ft in Exposure B, so its velocity pressure can differ from that of Chapter 27. */
const claddingPressure = (ctx, i, z, q, name) => (!isLater(i) && i.exposure === 'B' && z < 30 * FT ? velocityAt(ctx, i, z, { name, floor30: true, table: '30.3-1', equation: '30.3-1' }).q : q)
const least = p => Math.sign(p || 1) * Math.max(Math.abs(p), MIN_CLADDING)
const claddingRow = (name, zone, q, gcp, gcpi) => { const p = gcp < 0 ? q * (gcp - gcpi) : q * (gcp + gcpi); return [name, zone, gcp, p, least(p)] }
const CC_HEAD = [['Bề mặt', 'Surface'], ['Vùng', 'Zone'], 'GC_{p}', 'q(GC_{p} ∓ GC_{pi})', ['p thiết kế (kPa)', 'Design p (kPa)']]

// ---- domes ----
/** Fig. 27.4-2, points [f/D, Cp] of each curve; keys are hD/D. */
const DOME = {
  A: [[0, [[0.05, 0.15], [0.5, 0.8]]], [0.25, [[0.05, -1.4], [0.5, 0.8]]], [1, [[0.05, -1.4], [0.1, -1.7], [0.325, -1.4], [0.5, 0.8]]]],
  B: [[0, [[0.05, -0.25], [0.5, -1.2]]], [0.5, [[0.05, -0.5], [0.1, -0.8], [0.25, -1.2], [0.5, -1.5]]]],
  C: [[0, [[0.05, 0]]], [0.5, [[0.05, -0.5]]]],
}
export const domeCp = (point, rise, height) => linear(DOME[point].map(([k, curve]) => [k, linear(curve, rise)]), height)
/** Cp at angle θ from the windward springline, 0 to 180°. */
export const domeAt = (A, B, C, load, angle, along = t => t) => (load === 'A' ? linear([[0, A], [90, B], [180, C]], along(angle)) : linear([[along(25), A], [90, B], [180, C]], along(angle)))
/** Position along the arc parallel to the wind, 0 at A, 90 at B and 180 at C, of the point seen at angle θ from the centre of the base. */
export function domeArc(D, f) {
  const a = D / 2; const R = (a * a + f * f) / (2 * f); const c = R - f; const half = Math.asin(Math.min(1, a / R))
  return angle => { const t = angle * Math.PI / 180; const r = Math.sqrt((c * Math.sin(t)) ** 2 + a * a) - c * Math.sin(t); return 90 * (1 - Math.atan2(r * Math.cos(t), r * Math.sin(t) + c) / half) }
}
/** Resultants of qGCp over a spherical dome, per unit qG: up is lift, along is force with the wind. Midpoint rule on a polar grid. */
export function domeForces(D, f, cp) {
  const a = D / 2; const R = (a * a + f * f) / (2 * f); const n = 120; let up = 0; let along = 0
  for (let j = 0; j < n; j += 1) { const r = a * (j + 0.5) / n
    for (let k = 0; k < n; k += 1) { const t = Math.PI * (k + 0.5) / n; const x = r * Math.cos(t); const area = 2 * r * (a / n) * (Math.PI / n)
      const onAxis = Math.sqrt(Math.max(R * R - x * x, 0)) - (R - f); const angle = Math.atan2(onAxis, -x) * 180 / Math.PI; const c = cp(angle)
      up -= c * area; along += c * area * -x / Math.sqrt(R * R - r * r) } }
  return { up, along }
}
export const dome = {
  id: 'domed-roof', group: 'directional', ref: 'Fig. 27.4-2', shape: 'dome', editions: ['7-10', '7-16', '7-22'],
  title: ['Mái vòm tròn (dome)', 'Domed roofs'],
  scope: ['Mái chỏm cầu trên nền tròn, kín hoặc kín một phần, f/D từ 0,05 đến 0,5: MWFRS và áp lực cho tấm lợp.', 'Spherical domes on a circular base, enclosed or partially enclosed, f/D from 0.05 to 0.5: MWFRS and cladding pressures.'],
  basis: BASIS('Hình 27.4-2; C&C theo Hình 30.4-7', 'Fig. 27.4-2; C&C by Fig. 30.4-7'),
  sections: [{ title: ['Hình dạng mái', 'Roof geometry'], fields: [num('D', 'Đường kính D (m)', 'Diameter D (m)', 30), zero('hD', 'Chiều cao chân vòm h_{D} (m)', 'Height to the springline h_{D} (m)', 6), num('f', 'Độ vồng f (m)', 'Rise f (m)', 7.5), pick('interpolation', 'Nội suy C_{p} giữa A, B, C', 'Interpolation of C_{p} between A, B and C', 'angle', [['angle', 'Góc θ (hình vẽ 27.4-2)', 'Angle θ (as drawn in Fig. 27.4-2)'], ['arc', 'Chiều dài cung (thiên về an toàn, f/D ≥ 0,2)', 'Arc length (conservative, f/D ≥ 0.2)']])] }, siteSection(), gustSection(), enclosureSection()],
  run(ctx, i) {
    require(i.f / i.D >= 0.05, 'f/D < 0,05: dùng Hình 27.4-1 (module nhà mái bằng), theo chú thích 8.', 'f/D < 0.05: use Fig. 27.4-1 (flat roof module), note 8.'); require(i.f / i.D <= 0.5 + 1e-9, 'f/D > 0,5 nằm ngoài Hình 27.4-2.', 'f/D > 0.5 is outside Fig. 27.4-2.')
    ctx.block('Áp lực vận tốc tại đỉnh vòm', 'Velocity pressure at the top of the dome')
    const top = ctx.calc('h_{D} + f', '', '[a] + [f]', { a: i.hD, f: i.f }, 'm', 'Fig. 27.4-2'); const { q } = velocityAt(ctx, i, top, { name: 'top' })
    const { G } = gust(ctx, i, { h: top, B: i.D, L: i.D }); const { GCpi } = internalPressure(ctx, i); const pi = ctx.calc('q_{i}GC_{pi}', '±', '[q] · [g]', { q, g: GCpi }, 'kPa', 'Eq. 27.4-1')
    ctx.block('Hệ số áp lực ngoài', 'External pressure coefficients')
    const rise = ctx.calc('f/D', '', '[f] / [D]', { f: i.f, D: i.D }, '', 'Fig. 27.4-2'); const height = ctx.calc('h_{D}/D', '', '[h] / [D]', { h: i.hD, D: i.D }, '', 'Fig. 27.4-2')
    const [A, B, C] = ['A', 'B', 'C'].map(k => ctx.given(`C_{p,${k}}`, domeCp(k, rise, height), '', 'Fig. 27.4-2', ['nội suy theo f/D và h_{D}/D', 'interpolated in f/D and h_{D}/D']))
    ctx.block('Áp lực thiết kế MWFRS', 'Design pressures for the MWFRS')
    const angles = [0, 15, 25, 45, 60, 75, 90, 120, 150, 180]
    const byArc = i.interpolation === 'arc'; const place = byArc ? domeArc(i.D, i.f) : t => t; const other = byArc ? t => t : domeArc(i.D, i.f); const lower = []; const higher = []; const H2 = []
    for (const load of ['A', 'B']) {
      ctx.table([`Trường hợp ${load}`, `Case ${load}`], ['θ (°)', 'C_{p}', 'qGC_{p} (kPa)', ['p, trong dương', 'p, +GC_{pi}'], ['p, trong âm', 'p, −GC_{pi}']], angles.map(t => { const c = domeAt(A, B, C, load, t, place); const e = q * G * c; return [t, c, e, e - pi, e + pi] }), ['Hình 27.4-2, chú thích 1', 'Fig. 27.4-2, note 1'], { 0: 0, 1: 2 })
      const { up, along } = domeForces(i.D, i.f, t => domeAt(A, B, C, load, t, place)); const plan = Math.PI * i.D ** 2 / 4
      const U = ctx.calc([`Lực nâng, trường hợp ${load}`, `Uplift, case ${load}`], ['qG∫(−C_{p})dA + q_{i}GC_{pi}A', 'qG∫(−C_{p})dA + q_{i}GC_{pi}A'], '[q] · [G] · [s] + [p] · [A]', { q, G, s: up, p: pi, A: plan }, 'kN', 'Eq. 27.4-1')
      const H = ctx.calc([`Lực ngang, trường hợp ${load}`, `Horizontal force, case ${load}`], 'qG∫C_{p}n_{x}dA', '[q] · [G] · [s]', { q, G, s: along }, 'kN', 'Eq. 27.4-1')
      H2.push(H); const U2 = ctx.given(byArc ? [`Lực nâng, trường hợp ${load}, nếu nội suy theo góc θ`, `Uplift, case ${load}, if interpolated by angle θ`] : [`Lực nâng, trường hợp ${load}, nếu nội suy theo chiều dài cung`, `Uplift, case ${load}, if interpolated by arc length`], q * G * domeForces(i.D, i.f, t => domeAt(A, B, C, load, t, other)).up + pi * plan, 'kN', 'Fig. 27.4-2', ['để so sánh', 'for comparison'])
      if (U < U2 * (1 - 1e-4)) lower.push(load); if (U > U2 * (1 + 1e-4)) higher.push(load)
      ctx.result([`Trường hợp ${load}: lực nâng`, `Case ${load}: uplift`], U, 'kN'); ctx.result([`Trường hợp ${load}: lực ngang mái`, `Case ${load}: horizontal force on the roof`], H, 'kN')
    }
    ctx.text('θ đo tại tâm đáy vòm như hình vẽ 27.4-2: 0° tại A, 90° tại đỉnh B, 180° tại C. C_{p} không đổi trên các cung vuông góc hướng gió. Các tích phân tính bằng số trên mặt chỏm cầu.', 'θ is measured at the centre of the base, as drawn in Fig. 27.4-2: 0° at A, 90° at the top B, 180° at C. C_{p} is constant on arcs normal to the wind. The integrals are evaluated numerically over the sphere.')
    if (!byArc) ctx.note('C_{p} nội suy tuyến tính theo góc θ.', 'C_{p} is interpolated linearly in the angle θ.')
    else if (lower.length) ctx.note(`C_{p} nội suy tuyến tính theo chiều dài cung song song hướng gió (Hình 27.4-2, chú thích 1). CẢNH BÁO: với vòm này cách nội suy theo cung KHÔNG thiên về an toàn, lực nâng trường hợp ${lower.join(', ')} nhỏ hơn cách nội suy theo góc θ. Nên chọn nội suy theo góc.`, `C_{p} is interpolated linearly along the arc parallel to the wind (Fig. 27.4-2, note 1). WARNING: for this dome the arc length option is NOT conservative; the uplift of case ${lower.join(', ')} is lower than by the angle θ. Use the angle option.`)
    else ctx.note('C_{p} nội suy tuyến tính theo chiều dài cung song song hướng gió, Hình 27.4-2, chú thích 1 (Thiên về an toàn). Lực nâng không nhỏ hơn cách nội suy theo góc θ.', 'C_{p} is interpolated linearly along the arc parallel to the wind, Fig. 27.4-2, note 1 (conservative). The uplift is not less than by the angle θ.')
    if (!byArc && lower.length && !higher.length) ctx.note('Nội suy theo chiều dài cung cho lực nâng lớn hơn (thiên về an toàn); xem giá trị so sánh.', 'Interpolation by arc length gives a larger uplift (conservative); see the comparison value.')
    if (height <= 0.5 && rise >= 0.2) {
      ctx.block('Áp lực cho tấm lợp và kết cấu bao che (C&C)', 'Components and cladding')
      const qc = claddingPressure(ctx, i, top, q, 'top')
      ctx.table(['p = q(GC_{p} − GC_{pi}), tối thiểu 0.77 kPa', 'p = q(GC_{p} − GC_{pi}), at least 0.77 kPa'], CC_HEAD, [claddingRow(['Vòm', 'Dome'], '0–90°', qc, -0.9, GCpi), claddingRow(['', ''], '0–60°', qc, 0.9, GCpi), claddingRow(['', ''], '61–90°', qc, 0.5, GCpi)], ['Fig. 30.4-7; 30.2.2', 'Fig. 30.4-7; 30.2.2'], { 2: 2 })
    } else ctx.note('C&C: Hình 30.4-7 chỉ áp dụng khi h_{D}/D ≤ 0,5 và 0,2 ≤ f/D ≤ 0,5 nên không tính.', 'C&C: Fig. 30.4-7 applies only for h_{D}/D ≤ 0.5 and 0.2 ≤ f/D ≤ 0.5, so it is not calculated.')
    if (i.hD > 0) ctx.note('Lực gió lên thân trụ dưới chân vòm chưa gồm ở đây; tính bằng module ống khói, bồn chứa (Hình 29.5-1). Lực cắt tổng không nhỏ hơn giá trị khi bỏ qua mái (chú thích 7).', 'Wind on the cylinder below the springline is not included; use the chimney and tank module (Fig. 29.5-1). The total shear is not less than that found neglecting the roof (note 7).')
    ctx.note(...SURFACE_NOTE)
    return { q, G, A, B, C, pi, H: H2, at: ['A', 'B'].map(load => t => domeAt(A, B, C, load, t, place)) }
  },
  figure(i, { geometry: { q, G, A, B, C } }, vi) {
    const f = canvas(760, 300); const k = Math.min(360 / i.D, 170 / (i.hD + i.f)); const g = 260; const x0 = 380 - i.D * k / 2; const x1 = 380 + i.D * k / 2; const y = g - i.hD * k; const R = (i.D ** 2 / 4 + i.f ** 2) / (2 * i.f) * k
    f.ground(g); if (i.hD) f.rect(x0, y, i.D * k, i.hD * k); f.curve(`M${x0} ${y}A${R} ${R} 0 0 1 ${x1} ${y}Z`, { fill: '#a9c1d6' })
    const n = c => `${local(q * G * c, vi)} kPa`
    f.text(x0 - 8, y + 4, `A: ${n(A)}`, { 'text-anchor': 'end' }); f.text(380, y - i.f * k - 10, `B: ${n(B)}`); f.text(x1 + 8, y + 4, `C: ${n(C)}`, { 'text-anchor': 'start' })
    f.wind(30, g - 40, vi ? 'Gió' : 'Wind'); f.dimH(g + 12, x0, x1, `D = ${local(i.D, vi)} m`); f.dimV(380, y, y - i.f * k, `f = ${local(i.f, vi)} m`)
    f.title = vi ? 'Áp lực ngoài qGC_{p} tại A, B, C' : 'External pressure qGC_{p} at A, B and C'
    return f
  },
}

// ---- arches ----
export function archCp(r, elevated) {
  const windward = !elevated ? [1.4 * r] : r < 0.2 ? [-0.9] : r < 0.3 - 1e-9 ? [1.5 * r - 0.3, 6 * r - 2.1] : r <= 0.3 + 1e-9 ? [2.75 * r - 0.7, 6 * r - 2.1] : [2.75 * r - 0.7]
  return { windward: [...new Set(windward.map(v => Number(v.toFixed(6))))], centre: -0.7 - r, leeward: -0.5 }
}
export const arched = {
  id: 'arched-roof', group: 'directional', ref: 'Fig. 27.4-3', shape: 'arch', editions: ['7-10', '7-16', '7-22'],
  title: ['Mái vòm trụ (arched)', 'Arched roofs'],
  scope: ['Mái cong hình trụ, kín hoặc kín một phần, đặt trên tường hoặc từ mặt đất, tỉ lệ vồng đến 0,6: hai hướng gió, MWFRS và tấm lợp.', 'Cylindrical roofs, enclosed or partially enclosed, on walls or springing from the ground, rise-to-span up to 0.6: both wind directions, MWFRS and cladding.'],
  basis: BASIS('Hình 27.4-3', 'Fig. 27.4-3'),
  sections: [{ title: ['Hình dạng mái', 'Roof geometry'], fields: [num('S', 'Nhịp vòm S (m)', 'Span S (m)', 30), num('W', 'Chiều dài theo trục vòm W (m)', 'Length along the axis W (m)', 60), num('f', 'Độ vồng f (m)', 'Rise f (m)', 7.5), zero('he', 'Chiều cao chân vòm (0: từ mặt đất) (m)', 'Height to the springline (0: from the ground) (m)', 6), num('area', 'Diện tích gió hữu hiệu cho C&C (m²)', 'Effective wind area for C&C (m²)', 2)] }, siteSection(), gustSection(), enclosureSection()],
  run(ctx, i) {
    const elevated = i.he > 0
    ctx.block('Áp lực vận tốc và áp lực trong', 'Velocity pressure and internal pressure')
    const h = ctx.calc('h', ['chân vòm + f/2', 'springline height + f/2'], '[e] + [f] / 2', { e: i.he, f: i.f }, 'm', '26.2'); const { q } = velocityAt(ctx, i, h, { name: 'h' })
    const { GCpi } = internalPressure(ctx, i); const pi = ctx.calc('q_{i}GC_{pi}', '±', '[q] · [g]', { q, g: GCpi }, 'kPa', 'Eq. 27.4-1')
    ctx.block('Gió vuông góc trục vòm', 'Wind normal to the axis')
    const r = ctx.calc('r', 'f/S', '[f] / [S]', { f: i.f, S: i.S }, '', 'Fig. 27.4-3'); require(r <= 0.6, 'r > 0,6 nằm ngoài Hình 27.4-3.', 'r > 0.6 is outside Fig. 27.4-3.')
    const { G } = gust(ctx, i, { h, B: i.W, L: i.S }); const c = archCp(r, elevated)
    const row = (name, zone, Cp, Q = q, g = G) => { const e = Q * g * Cp; return [name, zone, Q, Cp, e, e - pi, e + pi] }
    const walls = (B, L, g, top, sides) => [...(!top ? [] : levels(top).map((z, k, all) => row(k ? '' : ['Tường đón gió', 'Windward wall'], ['z ≤ ', z, ' m'], 0.8, bandPressure(i, k ? all[k - 1] : 0, z).q, g))), ...(top ? [row(['Tường khuất gió', 'Leeward wall'], '', leewardWall(L / B), q, g)] : []), ...(sides ? [row(['Tường bên', 'Side walls'], '', -0.7, q, g)] : [])]
    const head = [['Bề mặt', 'Surface'], ['Vùng', 'Zone'], 'q', 'C_{p}', 'qGC_{p}', ['p, trong dương', 'p, +GC_{pi}'], ['p, trong âm', 'p, −GC_{pi}']]
    ctx.table(['Áp lực thiết kế (kPa)', 'Design pressures (kPa)'], head, [...walls(i.W, i.S, G, i.he, true), ...c.windward.map((v, k) => row(k ? '' : ['Mái, phần tư đón gió', 'Roof, windward quarter'], c.windward.length > 1 ? [`trường hợp ${k + 1}`, `case ${k + 1}`] : '', v)), row(['Mái, nửa giữa', 'Roof, centre half'], '', c.centre), row(['Mái, phần tư khuất gió', 'Roof, leeward quarter'], '', c.leeward)], 'Fig. 27.4-3; Fig. 27.4-1', { 3: 3 })
    const plan = i.S * i.W
    const U = ctx.calc(['Lực nâng mái', 'Roof uplift'], ['tổng theo diện tích bằng của ba phần', 'sum over the plan areas of the three parts'], '([q] · [G] · (−[a] / 4 − [b] / 2 − [c] / 4) + [p]) · [A]', { q, G, a: Math.min(...c.windward), b: c.centre, c: c.leeward, p: pi, A: plan }, 'kN', 'Eq. 27.4-1'); ctx.result(['Lực nâng mái, gió vuông góc trục', 'Roof uplift, wind normal to the axis'], U, 'kN')
    ctx.block('Gió song song trục vòm', 'Wind parallel to the axis')
    const { G: G2 } = gust(ctx, i, { h, B: i.S, L: i.W }); const zones = flatRoof(h, i.W)
    ctx.table(['Áp lực thiết kế (kPa)', 'Design pressures (kPa)'], head, [...walls(i.S, i.W, G2, i.he + i.f, elevated), ...zones.map((z, k) => row(k ? '' : ['Mái, cách mép đón gió', 'Roof, distance from the windward edge'], ['', z.from, '–', z.to, ' m'], z.Cp, q, G2)), row('', ['toàn mái, trường hợp 2', 'whole roof, case 2'], -0.18, q, G2)], ['Hình 27.4-3, chú thích 3', 'Fig. 27.4-3, note 3'], { 3: 2 })
    const U2 = ctx.given(['Lực nâng mái', 'Roof uplift'], zones.reduce((a, z) => a - (q * G2 * z.Cp - pi) * (z.to - z.from) * i.S, 0), 'kN', 'Eq. 27.4-1', ['tổng (−p) × diện tích bằng, áp lực trong dương', 'sum of (−p) × plan area, +GC_{pi}']); ctx.result(['Lực nâng mái, gió dọc trục', 'Roof uplift, wind along the axis'], U2, 'kN')
    ctx.block('Áp lực cho tấm lợp và kết cấu bao che (C&C)', 'Components and cladding')
    const slope = ctx.calc('θ', ['2arctan(2f/S), góc dốc tại chân vòm tròn', '2arctan(2f/S), slope of a circular arch at the springline'], '2 · atan(2 · [f] / [S])', { f: i.f, S: i.S }, '°', i.edition === '7-22' ? own(['Hình 30.3-8, chú thích 1', 'Fig. 30.3-8, note 1']) : ['Hình 27.4-3, chú thích 4', 'Fig. 27.4-3, note 4'])
    const rows = []; const qc = claddingPressure(ctx, i, h, q, 'h'); const later = isLater(i); const late = i.edition === '7-22'; const scale = later ? 1.2 : 0.87
    const edge = slope > 45 ? null : later ? laterRoof(i.edition, 'gable', slope, 1) : LOW_ROOFS[slopeFigure(slope)]
    if (edge) { const zones = Object.entries(edge.zones).filter(([zone]) => !late || !zone.startsWith('1')); zones.forEach(([zone, z], n) => rows.push(claddingRow(n ? '' : late ? ['Chu vi mái, vùng C', 'Roof perimeter, zone C'] : ['Chu vi mái', 'Roof perimeter'], zone, qc, GCp(z.minus, i.area / FT2), GCpi), claddingRow('', zone, qc, GCp(z.plus, i.area / FT2), GCpi))) }
    else ctx.note('Góc tại chân vòm lớn hơn 45° nên Hình 30.4-2 không có hệ số cho dải chu vi mái; dải này cần đánh giá riêng.', 'The springline slope exceeds 45°, so Fig. 30.4-2 gives no coefficient for the roof perimeter; assess that strip separately.')
    if (later) { if (edge) ctx.text(...own([`Dải chu vi mái lấy theo ${edge.ref.replace('Fig.', 'Hình')} với góc dốc tại chân vòm.`, `The roof perimeter follows ${edge.ref} with the slope at the springline.`])) }
    if (i.edition === '7-16' && slope > 27 && edge) ctx.note(...own(['Hình 27.3-3, chú thích 4 chỉ nêu Hình 30.3-2A, B, C cho dải chu vi; góc tại chân vòm trên 27° nên module dùng Hình 30.3-2D.', 'Fig. 27.3-3, note 4 names only Figs. 30.3-2A, B and C for the perimeter; the springline slope is above 27°, so the module uses Fig. 30.3-2D.']))
    const quarter = (n, vi, en) => (late ? [`${vi}, vùng ${n}`, `${en}, zone ${n}`] : [vi, en])
    for (const [k, v] of [...c.windward.map(v => [quarter('A', 'Phần tư đón gió', 'Windward quarter'), v]), [quarter('B', 'Nửa giữa', 'Centre half'), c.centre], [quarter('A', 'Phần tư khuất gió', 'Leeward quarter'), c.leeward]]) rows.push(claddingRow(k, late ? '' : `${scale}C_{p}`, qc, scale * v, GCpi))
    ctx.table(['p = q_{h}(GC_{p} − GC_{pi}), tối thiểu 0.77 kPa', 'p = q_{h}(GC_{p} − GC_{pi}), at least 0.77 kPa'], CC_HEAD, rows, late ? own(['Hình 30.3-8; 30.2.2', 'Fig. 30.3-8; 30.2.2']) : ['Hình 27.4-3, chú thích 4; 30.2.2', 'Fig. 27.4-3, note 4; 30.2.2'], { 2: 2 })
    ctx.note(...SURFACE_NOTE)
    return { q, G, c, h, pi }
  },
  figure(i, { geometry: { q, G, c } }, vi) {
    const f = canvas(760, 300); const k = Math.min(360 / i.S, 170 / (i.he + i.f)); const g = 260; const x0 = 380 - i.S * k / 2; const x1 = 380 + i.S * k / 2; const y = g - i.he * k; const R = (i.S ** 2 / 4 + i.f ** 2) / (2 * i.f) * k
    f.ground(g); if (i.he) f.rect(x0, y, i.S * k, i.he * k); f.curve(`M${x0} ${y}A${R} ${R} 0 ${i.f > i.S / 2 ? 1 : 0} 1 ${x1} ${y}Z`, { fill: '#a9c1d6' })
    const n = v => `${local(q * G * v, vi)} kPa`
    f.text(x0 + i.S * k / 8 - 30, y - i.f * k * 0.55 - 12, n(c.windward[0]), { 'text-anchor': 'end' }); f.text(380, y - i.f * k - 10, n(c.centre)); f.text(x1 - i.S * k / 8 + 30, y - i.f * k * 0.55 - 12, n(c.leeward), { 'text-anchor': 'start' })
    for (const x of [x0 + i.S * k / 4, x1 - i.S * k / 4]) f.path([[x, y], [x, y - i.f * k]], { stroke: '#50627a', 'stroke-dasharray': '4 3' })
    f.wind(30, g - 40, vi ? 'Gió' : 'Wind'); f.dimH(g + 12, x0, x1, `S = ${local(i.S, vi)} m`); f.dimV(380, y, y - i.f * k, `f = ${local(i.f, vi)} m`)
    f.title = vi ? 'Gió vuông góc trục vòm: áp lực ngoài qGC_{p}' : 'Wind normal to the axis: external pressure qGC_{p}'
    return f
  },
}

// ---- free roofs ----
const T = [0, 7.5, 15, 22.5, 30, 37.5, 45]
/** CNW and CNL by load case A, B; rows follow T. Figs. 27.4-4 to 27.4-6. */
export const FREE = {
  mono0: { clear: { A: [[1.2, 0.3], [-0.6, -1], [-0.9, -1.3], [-1.5, -1.6], [-1.8, -1.8], [-1.8, -1.8], [-1.6, -1.8]], B: [[-1.1, -0.1], [-1.4, 0], [-1.9, 0], [-2.4, -0.3], [-2.5, -0.5], [-2.4, -0.6], [-2.3, -0.7]] },
    obstructed: { A: [[-0.5, -1.2], [-1, -1.5], [-1.1, -1.5], [-1.5, -1.7], [-1.5, -1.8], [-1.5, -1.8], [-1.3, -1.8]], B: [[-1.1, -0.6], [-1.7, -0.8], [-2.1, -0.6], [-2.3, -0.9], [-2.3, -1.1], [-2.2, -1.1], [-1.9, -1.2]] } },
  mono180: { clear: { A: [[1.2, 0.3], [0.9, 1.5], [1.3, 1.6], [1.7, 1.8], [2.1, 2.1], [2.1, 2.2], [2.2, 2.5]], B: [[-1.1, -0.1], [1.6, 0.3], [1.8, 0.6], [2.2, 0.7], [2.6, 1], [2.7, 1.1], [2.6, 1.4]] },
    obstructed: { A: [[-0.5, -1.2], [-0.2, -1.2], [0.4, -1.1], [0.5, -1], [0.6, -1], [0.7, -0.9], [0.8, -0.9]], B: [[-1.1, -0.6], [0.8, -0.3], [1.2, -0.3], [1.3, 0], [1.6, 0.1], [1.9, 0.3], [2.1, 0.4]] } },
  pitched: { clear: { A: [null, [1.1, -0.3], [1.1, -0.4], [1.1, 0.1], [1.3, 0.3], [1.3, 0.6], [1.1, 0.9]], B: [null, [0.2, -1.2], [0.1, -1.1], [-0.1, -0.8], [-0.1, -0.9], [-0.2, -0.6], [-0.3, -0.5]] },
    obstructed: { A: [null, [-1.6, -1], [-1.2, -1], [-1.2, -1.2], [-0.7, -0.7], [-0.6, -0.6], [-0.5, -0.5]], B: [null, [-0.9, -1.7], [-0.6, -1.6], [-0.8, -1.7], [-0.2, -1.1], [-0.3, -0.9], [-0.3, -0.7]] } },
  trough: { clear: { A: [null, [-1.1, 0.3], [-1.1, 0.4], [-1.1, -0.1], [-1.3, -0.3], [-1.3, -0.6], [-1.1, -0.9]], B: [null, [-0.2, 1.2], [0.1, 1.1], [-0.1, 0.8], [-0.1, 0.9], [0.2, 0.6], [0.3, 0.5]] },
    obstructed: { A: [null, [-1.6, -0.5], [-1.2, -0.5], [-1.2, -0.6], [-1.4, -0.4], [-1.4, -0.3], [-1.2, -0.3]], B: [null, [-0.9, -0.8], [-0.6, -0.8], [-0.8, -0.8], [-0.2, -0.5], [-0.3, -0.4], [-0.3, -0.4]] } },
}
/** Fig. 27.4-7: distance from the windward edge in h, CN of cases A and B. */
export const ALONG = { clear: [[0, 1, -0.8, 0.8], [1, 2, -0.6, 0.5], [2, Infinity, -0.3, 0.3]], obstructed: [[0, 1, -1.2, 0.5], [1, 2, -0.9, 0.5], [2, Infinity, -0.6, 0.3]] }
export function freeCN(roof, flow, load, theta) {
  const table = theta < 7.5 ? FREE[roof.startsWith('mono') ? roof : 'mono0'] : FREE[roof]
  const rows = table[flow][load]
  if (theta < 7.5) return rows[0]
  return [0, 1].map(k => linear(T.slice(1).map((t, n) => [t, rows[n + 1][k]]), theta))
}
const FIG = { mono: 'Fig. 27.4-4', pitched: 'Fig. 27.4-5', trough: 'Fig. 27.4-6' }
export const freeRoof = {
  id: 'free-roof', group: 'directional', ref: 'Fig. 27.4-4…7', shape: 'mono', editions: ['7-10', '7-16', '7-22'],
  title: ['Mái tự do, nhà hở (canopy)', 'Free roofs of open buildings (canopies)'],
  scope: ['Mái không tường bao dạng một dốc, hai dốc hoặc hình máng, θ ≤ 45°, 0,25 ≤ h/L ≤ 1: gió hai chiều vuông góc đỉnh mái và gió dọc đỉnh mái.', 'Roofs without walls, monoslope, pitched or troughed, θ ≤ 45°, 0.25 ≤ h/L ≤ 1: wind both ways across the ridge and wind along the ridge.'],
  basis: BASIS('Hình 27.4-4 đến 27.4-7', 'Figs. 27.4-4 to 27.4-7'),
  sections: [{ title: ['Hình dạng mái', 'Roof geometry'], fields: [pick('roof', 'Dạng mái', 'Roof', 'mono', [['mono', 'Một dốc', 'Monoslope'], ['pitched', 'Hai dốc', 'Pitched'], ['trough', 'Hình máng', 'Troughed']]), num('D', 'Bề rộng bằng D theo phương dốc (m)', 'Horizontal width D along the slope (m)', 12), num('W', 'Chiều dài W dọc đỉnh mái (m)', 'Length W along the ridge (m)', 30), num('h', 'Chiều cao trung bình của mái h (m)', 'Mean roof height h (m)', 6), zero('theta', 'Góc dốc θ (độ)', 'Roof angle θ (deg)', 10, { max: 45 }),
    pick('flow', 'Vật cản dưới mái', 'Blockage below the roof', 'clear', [['clear', 'Thông thoáng, cản ≤ 50%', 'Clear flow, blockage ≤ 50%'], ['obstructed', 'Bị cản > 50%', 'Obstructed flow, blockage > 50%']]), zero('fascia', 'Chiều cao diềm mái (θ ≤ 5°) (m)', 'Fascia height (θ ≤ 5°) (m)', 0, { show: i => i.theta <= 5 })] }, siteSection(), gustSection()],
  run(ctx, i) {
    const hD = i.h / i.D; const shallow = i.roof === 'mono' && i.theta < 5 && hD >= 0.05 && hD < 0.25
    require((hD >= 0.25 && hD <= 1) || shallow, 'h/L ngoài phạm vi 0,25 đến 1,0 của Hình 27.4-4 đến 27.4-6.', 'h/L is outside the range 0.25 to 1.0 of Figs. 27.4-4 to 27.4-6.')
    ctx.block('Áp lực vận tốc', 'Velocity pressure'); const { q } = velocityAt(ctx, i, i.h, { name: 'h' })
    const tan = Math.tan(i.theta * Math.PI / 180); const rise = i.D * tan * (i.roof === 'mono' ? 1 : 0.5); const plan = i.D * i.W; const drawn = {}
    const cases = i.roof === 'mono' ? [['mono0', ['Gió vào phía mép cao, γ = 0°', 'Wind toward the high edge, γ = 0°'], [-1, -1]], ['mono180', ['Gió vào phía mép thấp, γ = 180°', 'Wind toward the low edge, γ = 180°'], [1, 1]]] : [[i.roof, ['Gió vuông góc đỉnh mái, γ = 0° và 180°', 'Wind normal to the ridge, γ = 0° and 180°'], i.roof === 'pitched' ? [1, -1] : [-1, 1]]]
    let G
    for (const [key, name, sign] of shallow ? [] : cases) {
      ctx.block(...name); G = gust(ctx, i, { h: i.h, B: i.W, L: i.D }).G; const rows = []
      for (const load of ['A', 'B']) {
        const CN = freeCN(key, i.flow, load, i.theta); const p = CN.map(c => q * G * c); drawn[`${key}${load}`] = p
        const V = (p[0] + p[1]) / 2 * plan; const H = (sign[0] * p[0] + sign[1] * p[1]) / 2 * plan * tan
        rows.push([load, CN[0], p[0], CN[1], p[1], V, H])
      }
      ctx.calc(['p, trường hợp A, nửa đón gió', 'p, case A, windward half'], 'q_{h}GC_{NW}', '[q] · [G] · [C]', { q, G, C: rows[0][1] }, 'kPa', 'Eq. 27.4-3')
      ctx.table(['Áp lực và hợp lực', 'Pressures and resultants'], [['Trường hợp', 'Case'], 'C_{NW}', 'p_{W} (kPa)', 'C_{NL}', 'p_{L} (kPa)', ['Đứng, + xuống (kN)', 'Vertical, + down (kN)'], ['Ngang, + theo gió (kN)', 'Horizontal, + with the wind (kN)']], rows, i.theta < 7.5 ? 'Fig. 27.4-4, θ = 0°' : FIG[i.roof], { 1: 2, 3: 2 })
      const least = ctx.calc(['Lực ngang tối thiểu', 'Minimum horizontal force'], '0.77A_{f}', '0.77 · [A]', { A: i.W * rise + (i.theta <= 5 ? i.fascia * i.W : 0) }, 'kN', '27.4.7')
      const down = Math.max(...rows.map(r => r[5])); const up = Math.min(...rows.map(r => r[5]))
      ctx.result([`${name[0]}: lực đứng lớn nhất xuống`, `${name[1]}: largest downward force`], Math.max(down, 0), 'kN'); ctx.result([`${name[0]}: lực nâng lớn nhất`, `${name[1]}: largest uplift`], Math.max(-up, 0), 'kN'); ctx.result([`${name[0]}: lực ngang lớn nhất`, `${name[1]}: largest horizontal force`], Math.max(least, ...rows.map(r => Math.abs(r[6]))), 'kN')
    }
    const along = (name, L, B) => {
      ctx.block(...name); const { G: g } = gust(ctx, i, { h: i.h, B, L }); G ??= g
      const strips = ALONG[i.flow].filter(s => s[0] * i.h < L - 1e-9).map(([a, b, A, C]) => [a * i.h, Math.min(b * i.h, L), A, C])
      ctx.table(['Áp lực theo dải', 'Pressures by strip'], [['Cách mép đón gió', 'Distance from the windward edge'], ['C_{N}, trường hợp A', 'C_{N}, case A'], 'p (kPa)', ['C_{N}, trường hợp B', 'C_{N}, case B'], 'p (kPa)'], strips.map(([a, b, A, C]) => [['', a, '–', b, ' m'], A, q * g * A, C, q * g * C]), 'Fig. 27.4-7', { 1: 2, 3: 2 })
      const total = k => strips.reduce((s, r) => s + q * g * r[k] * (r[1] - r[0]) * B, 0)
      ctx.result([`${name[0]}: lực nâng`, `${name[1]}: uplift`], ctx.given(['Lực nâng, trường hợp A', 'Uplift, case A'], -total(2), 'kN', 'Eq. 27.4-3', ['tổng (−p) × diện tích bằng', 'sum of (−p) × plan area']), 'kN'); ctx.result([`${name[0]}: lực ép xuống`, `${name[1]}: downward force`], ctx.given(['Lực ép xuống, trường hợp B', 'Downward force, case B'], total(3), 'kN', 'Eq. 27.4-3', ['tổng p × diện tích bằng', 'sum of p × plan area']), 'kN')
    }
    if (shallow) along(['Gió theo phương dốc, 0,05 ≤ h/L < 0,25', 'Wind along the slope, 0.05 ≤ h/L < 0.25'], i.D, i.W)
    along(['Gió dọc đỉnh mái, γ = 90° và 270°', 'Wind along the ridge, γ = 90° and 270°'], i.W, i.D)
    if (i.theta <= 5 && i.fascia > 0) { ctx.block('Diềm mái (tính như parapet, q_{p} = q_{h})', 'Fascia (an inverted parapet, q_{p} = q_{h})'); const a = ctx.calc(['p, diềm đón gió', 'p, windward fascia'], '1.5q_{h}', '1.5 · [q]', { q }, 'kPa', '27.4.3; 27.4.5'); const b = ctx.calc(['p, diềm khuất gió', 'p, leeward fascia'], '−1.0q_{h}', '−1 · [q]', { q }, 'kPa', '27.4.3; 27.4.5'); ctx.result(['Lực ngang lên diềm, gió theo D', 'Force on the fascias, wind along D'], ctx.calc(['Lực ngang lên hai diềm', 'Force on both fascias'], '(1.5 + 1.0)q_{h}h_{f}W', '([a] − [b]) · [f] · [W]', { a, b, f: i.fascia, W: i.W }, 'kN', '27.4.5'), 'kN') }
    ctx.note('p là áp lực thực (mặt trên và mặt dưới): dương ép xuống mặt trên, âm là hút lên. Mọi trường hợp A, B đều phải xét.', 'p is the net pressure of both faces: plus acts down on the top surface, minus is uplift. Cases A and B must both be considered.'); ctx.note(SURFACE_NOTE[0].split('. ').slice(1).join('. '), SURFACE_NOTE[1].split('. ').slice(1).join('. '))
    return { q, G, drawn, rise, key: shallow ? null : cases[0][0] }
  },
  figure(i, { geometry: { drawn, key } }, vi) {
    const f = canvas(760, 290); const k = Math.min(360 / i.D, 150 / (i.h * 1.6)); const g = 255; const x0 = 380 - i.D * k / 2; const x1 = 380 + i.D * k / 2; const y = g - i.h * k; const d = i.D * k / 2 * Math.tan(i.theta * Math.PI / 180); const half = i.roof === 'mono' ? d : d / 2
    const pts = i.roof === 'mono' ? [[x0, y - half], [380, y], [x1, y + half]] : i.roof === 'pitched' ? [[x0, y + half], [380, y - half], [x1, y + half]] : [[x0, y - half], [380, y + half], [x1, y - half]]
    f.ground(g); f.path([[(x0 + 380) / 2, g], [(x0 + 380) / 2, (pts[0][1] + pts[1][1]) / 2]], { 'stroke-width': 3 }); f.path([[(x1 + 380) / 2, g], [(x1 + 380) / 2, (pts[2][1] + pts[1][1]) / 2]], { 'stroke-width': 3 }); f.path(pts, { 'stroke-width': 4 })
    const p = key && drawn[`${key}A`]; if (p) { f.pressure(...pts[0], ...pts[1], p[0], `${local(p[0], vi)} kPa`); f.pressure(...pts[1], ...pts[2], p[1], `${local(p[1], vi)} kPa`) }
    f.wind(30, y, vi ? 'Gió' : 'Wind'); f.dimH(g + 10, x0, x1, `D = ${local(i.D, vi)} m`); f.dimV(700, g, y, `h = ${local(i.h, vi)} m`, -1)
    f.title = p ? (vi ? 'Gió vuông góc đỉnh mái, trường hợp A: áp lực thực q_{h}GC_{N}' : 'Wind normal to the ridge, case A: net pressure q_{h}GC_{N}') : (vi ? 'Hình dạng mái' : 'Roof geometry')
    return f
  },
}
