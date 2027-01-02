/** Chapter 27 Part 1: enclosed and partially enclosed buildings of all heights. */
import { SURFACE_NOTE, bandPressure, deriveSlope, enclosureSection, gust, gustSection, internalPressure, levels, profile, siteSection, slopeFields, slopeLines, velocityAt, velocityQuiet } from './common.mjs'
import { FT, any, bilinear, linear, num, pick, require, tick, zero } from './core.mjs'
import { canvas, local } from './figure.mjs'

const RATIOS = [0.25, 0.5, 1]
/** Fig. 27.4-1, roofs with wind normal to the ridge and θ ≥ 10°. The first row holds suctions, null where none is given. */
const ANGLES = [10, 15, 20, 25, 30, 35, 45, 60]
const SUCTION = [[-0.7, -0.5, -0.3, -0.2, -0.2, 0, null, null], [-0.9, -0.7, -0.4, -0.3, -0.2, -0.2, 0, null], [-1.3, -1, -0.7, -0.5, -0.3, -0.2, 0, null]]
const SECOND = [[-0.18, 0, 0.2, 0.3, 0.3, 0.4, 0.4, 0.6], [-0.18, -0.18, 0, 0.2, 0.2, 0.3, 0.4, 0.6], [-0.18, -0.18, -0.18, 0, 0.2, 0.2, 0.3, 0.6]]
const LEEWARD = [[-0.3, -0.5, -0.6], [-0.5, -0.5, -0.6], [-0.7, -0.6, -0.6]]

export const leewardWall = ratio => linear([[1, -0.5], [2, -0.3], [4, -0.2]], ratio)
const suction = (theta, ratio) => bilinear(RATIOS, ANGLES, SUCTION.map(row => row.map(v => v ?? 0)), ratio, theta)
const plus = (theta, ratio) => (theta > 80 ? 0.8 : theta >= 60 ? 0.01 * theta : bilinear(RATIOS, ANGLES, SECOND.map(row => row.map(v => Math.max(v, 0))), ratio, theta))
const minus = (theta, ratio) => bilinear(RATIOS, ANGLES, SECOND.map(row => row.map(v => Math.min(v, 0))), ratio, theta)
/** Rows of Fig. 27.4-1 that give the windward slope, one or two. Interpolation stays within one sign; a missing sign counts as zero (note 2). */
const windwardRows = (theta, ratio) => [...(suction(theta, ratio) < -1e-9 ? [suction] : []), plus(theta, ratio) > 1e-9 ? plus : minus]
export const windwardRoof = (theta, ratio) => windwardRows(theta, ratio).map(row => row(theta, ratio))
export const leewardRoof = (theta, ratio) => bilinear(RATIOS, [10, 15, 20], LEEWARD, ratio, theta)
/** Strips of a roof with θ < 10° or with wind parallel to the ridge. `factor` is the area reduction of the −1.3 value. */
export function flatRoof(h, L, factor = 1) {
  const t = Math.min(1, Math.max(0, (h / L - 0.5) / 0.5))
  return [[0, 0.5, -0.9, -1.3 * factor], [0.5, 1, -0.9, -0.7], [1, 2, -0.5, -0.7], [2, Infinity, -0.3, -0.7]].filter(s => s[0] * h < L - 1e-9)
    .map(([a, b, low, high]) => ({ from: a * h, to: Math.min(b * h, L), Cp: low + t * (high - low) }))
}
export const areaReduction = area => linear([[9.3, 1], [23.2, 0.9], [92.9, 0.8]], area)

const around = (xs, x) => { const k = xs.findIndex(v => v >= x - 1e-9); return k < 1 || Math.abs(xs[k] - x) < 1e-9 ? null : [xs[k - 1], xs[k]] }
/** Prints the interpolation of a roof coefficient in h/L; the two end values are already taken at θ. */
function roofCp(ctx, label, row, theta, ratio, angles) {
  const r = around(RATIOS, ratio); const t = around(angles, theta); const words = [[], []]; const say = (vi, en) => { words[0].push(vi); words[1].push(en) }
  if (t) say(`giữa θ = ${t[0]}° và ${t[1]}°`, `between θ = ${t[0]}° and ${t[1]}°`)
  if (r) say(`giữa h/L = ${r[0]} và ${r[1]}`, `between h/L = ${r[0]} and ${r[1]}`)
  ctx.calc(label, words[0].length ? [`nội suy ${words[0].join(', ')}`, `interpolated ${words[1].join(', ')}`] : ['đọc trực tiếp từ hình', 'read from the figure'], r ? `[a] + ([b] − [a]) · ([r] − ${r[0]}) / ${r[1] - r[0]}` : '[a]', r ? { a: row(theta, r[0]), b: row(theta, r[1]), r: ratio } : { a: row(theta, ratio) }, '', 'Fig. 27.4-1')
}

const NAMES = { normal: ['Gió vuông góc đỉnh mái', 'Wind normal to the ridge'], parallel: ['Gió song song đỉnh mái', 'Wind parallel to the ridge'], low: ['Gió thổi vào phía mái thấp', 'Wind toward the low eave'], high: ['Gió thổi vào phía mái cao', 'Wind toward the high eave'], x: ['Gió theo phương D', 'Wind along D'], y: ['Gió theo phương W', 'Wind along W'] }
const DIRECTIONS = { gable: ['normal', 'parallel'], hip: ['normal', 'parallel'], mono: ['low', 'high', 'parallel'], flat: ['x', 'y'], mansard: ['x', 'y'] }

/** Shape of the building seen by each wind direction. Heights in m, areas in m². */
export function shape(i) {
  const flat = i.roof === 'flat'
  const theta = flat ? 0 : i.theta; const tan = Math.tan(theta * Math.PI / 180)
  const run = { flat: 0, gable: i.D / 2, hip: i.D / 2, mono: i.D, mansard: i.run }[i.roof]
  if (i.roof === 'mansard') require(2 * i.run < Math.min(i.D, i.W), 'Mái mansard: bề rộng phần dốc quá lớn so với mặt bằng.', 'Mansard roof: the sloped strips are wider than the plan.')
  if (i.roof === 'hip') require(i.W >= i.D, 'Mái bốn dốc: cần W ≥ D (đỉnh mái theo W).', 'Hip roof: W ≥ D is needed, the ridge follows W.')
  const rise = run * tan
  return { theta, rise, run, h: theta <= 10 ? i.he : i.he + rise / 2, top: i.he + rise }
}
function view(i, s, direction) {
  const across = ['parallel', 'y'].includes(direction)
  const L = across ? i.W : i.D; const B = across ? i.D : i.W
  const box = { L, B, windward: { H: i.he, gable: 0 }, leeward: { H: i.he, gable: 0 }, roofArea: 0 }
  if (i.roof === 'mono' && !across) { if (direction === 'high') box.windward.H = s.top
    else { box.leeward.H = s.top; box.roofArea = B * s.rise } } else if (across && ['gable', 'mono'].includes(i.roof)) { box.windward.gable = s.rise; box.leeward.gable = s.rise } else if (i.roof === 'gable') box.roofArea = B * s.rise
  else if (i.roof === 'hip') box.roofArea = across ? B * s.rise / 2 : (i.W + i.W - i.D) / 2 * s.rise
  else if (i.roof === 'mansard') box.roofArea = (2 * B - 2 * s.run) / 2 * s.rise
  return box
}
/** Areas and centroids of the wall strips between the given heights; a gable or sloped top narrows linearly to zero width. */
function strips(wall, B, zs) {
  const cuts = [0, ...zs]; const out = []
  for (let k = 1; k < cuts.length; k += 1) {
    for (const [a, b, width] of [[cuts[k - 1], Math.min(cuts[k], wall.H), () => B], [Math.max(cuts[k - 1], wall.H), Math.min(cuts[k], wall.H + wall.gable), z => B * (1 - (z - wall.H) / wall.gable)]]) {
      if (b - a < 1e-9) continue
      const wa = width(a); const wb = width(b); out.push({ top: cuts[k], area: (wa + wb) / 2 * (b - a), z: a + (b - a) * (wa + 2 * wb) / (3 * (wa + wb)) })
    }
  }
  return out
}

export const directional = {
  id: 'directional-building', group: 'directional', ref: 'Fig. 27.4-1', shape: 'gable', editions: ['7-10', '7-16', '7-22'],
  title: ['Nhà kín, kín một phần, mọi chiều cao', 'Enclosed and partially enclosed buildings of all heights'],
  scope: ['Hệ chịu lực chính (MWFRS) của nhà mái bằng, hai dốc, bốn dốc, một dốc hoặc mansard: áp lực tường, mái, tường chắn mái, mái đua, lực đáy và bốn trường hợp tải.', 'Main wind force resisting system of buildings with flat, gable, hip, monoslope or mansard roofs: wall, roof, parapet and overhang pressures, base forces and the four load cases.'],
  basis: ['ASCE/SEI 7-10, Chương 26 và Chương 27 Phần 1 (phương pháp hướng gió).', 'ASCE/SEI 7-10, Chapter 26 and Chapter 27 Part 1 (Directional Procedure).'],
  sections: [
    { title: ['Hình dạng nhà', 'Building geometry'], fields: [
      pick('roof', 'Dạng mái', 'Roof', 'gable', [['gable', 'Hai dốc', 'Gable'], ['hip', 'Bốn dốc', 'Hip'], ['mono', 'Một dốc', 'Monoslope'], ['flat', 'Bằng', 'Flat'], ['mansard', 'Mansard', 'Mansard']]),
      num('D', 'Bề rộng D, vuông góc đỉnh mái (m)', 'Width D, normal to the ridge (m)', 24), num('W', 'Chiều dài W, dọc đỉnh mái (m)', 'Length W, along the ridge (m)', 48),
      num('he', 'Chiều cao mép mái (thấp) h_{e} (m)', 'Eave height (low side) h_{e} (m)', 9), ...slopeFields(num('theta', 'Góc dốc mái θ (độ)', 'Roof angle θ (deg)', 15, { max: 85 }), { show: i => i.roof !== 'flat' }),
      num('run', 'Bề rộng ngang của phần dốc (m)', 'Horizontal width of the sloped strips (m)', 4, { show: i => i.roof === 'mansard' }),
      tick('hasParapet', 'Có tường chắn mái (parapet)', 'Parapet', false, { show: i => ['flat', 'gable', 'hip'].includes(i.roof) }), num('hp', 'Cao độ đỉnh parapet h_{p} (m)', 'Height to the top of the parapet h_{p} (m)', 10, { show: i => i.hasParapet && ['flat', 'gable', 'hip'].includes(i.roof) }),
      tick('overhang', 'Có mái đua phía đón gió', 'Windward roof overhang', false), tick('reduce', 'Giảm C_{p} = −1,3 theo diện tích', 'Reduce C_{p} = −1.3 with area', false)] },
    siteSection(), gustSection(), enclosureSection(),
    { title: ['Trường hợp tải', 'Load cases'], fields: [any('eR', 'e_{R}, tâm cứng tới tâm khối lượng (m), công trình mềm', 'e_{R}, shear centre to mass centre (m), flexible buildings', 0, { show: i => i.gust === 'flexible' })] },
  ],
  derive: deriveSlope,
  run(ctx, i) {
    const s = shape(i); const parapet = i.hasParapet && ['flat', 'gable', 'hip'].includes(i.roof)
    if (parapet) require(i.hp >= i.he, 'Đỉnh parapet phải cao hơn mép mái.', 'The top of the parapet must be above the eave.')
    ctx.block('Áp lực vận tốc và áp lực trong', 'Velocity pressure and internal pressure')
    if (i.roof !== 'flat') slopeLines(ctx, i)
    if (s.theta > 10) ctx.calc('h', ['h_{e} + chiều cao mái/2', 'h_{e} + rise/2'], '[e] + [r] / 2', { e: i.he, r: s.rise }, 'm', '26.2')
    else ctx.given('h', s.h, 'm', '26.2', ['cao độ mép mái (θ ≤ 10°)', 'eave height (θ ≤ 10°)'])
    const { q: qh } = velocityAt(ctx, i, s.h, { name: 'h' })
    const wallTop = Math.max(s.h, i.roof === 'mono' || i.roof === 'gable' ? s.top : i.he)
    profile(ctx, i, wallTop)
    const { GCpi, kind } = internalPressure(ctx, i)
    const qi = ctx.calc('q_{i}GC_{pi}', '± q_{h}GC_{pi}', '[q] · [g]', { q: qh, g: GCpi }, 'kPa', 'Eq. 27.4-1')
    if (kind === 'partial') ctx.note('q_{i} lấy bằng q_{h} cho cả áp lực trong dương, thiên về an toàn (27.4.1).', 'q_{i} is taken as q_{h} for positive internal pressure too, which is conservative (27.4.1).')
    let pp = 0
    if (parapet) {
      const { q } = velocityAt(ctx, i, i.hp, { name: 'p' })
      pp = q
      ctx.calc('p_{p}', ['q_{p}GC_{pn}, parapet đón gió', 'q_{p}GC_{pn}, windward parapet'], '[q] · 1.5', { q }, 'kPa', 'Eq. 27.4-4'); ctx.calc('p_{p}', ['q_{p}GC_{pn}, parapet khuất gió', 'q_{p}GC_{pn}, leeward parapet'], '−1 · [q]', { q }, 'kPa', 'Eq. 27.4-4')
    }
    const totals = {}; const drawn = {}
    for (const d of DIRECTIONS[i.roof]) {
      const v = view(i, s, d); const { L, B } = v
      ctx.block(...NAMES[d])
      ctx.given('L', L, 'm', '', ['kích thước dọc hướng gió', 'plan dimension along the wind']); ctx.given('B', B, 'm', '', ['kích thước vuông góc hướng gió', 'plan dimension normal to the wind'])
      const g = gust(ctx, i, { h: s.h, B, L }); const { G } = g
      const LB = ctx.calc('L/B', '', '[L] / [B]', { L, B }, '', 'Fig. 27.4-1'); const hL = ctx.calc('h/L', '', '[h] / [L]', { h: s.h, L }, '', 'Fig. 27.4-1')
      const rows = []; const surfaces = []
      const surface = (name, zone, q, Cp, more = {}) => { const e = q * G * Cp; surfaces.push({ e, Cp, ...more }); rows.push([name, zone, q, Cp, e, e - qi, e + qi]); return e }
      const zs = levels(v.windward.H + v.windward.gable); const wind = zs.map((z, k) => bandPressure(i, k ? zs[k - 1] : 0, z))
      wind.forEach((w, k) => surface(k ? ['', ''] : ['Tường đón gió', 'Windward wall'], ['z ≤ ', w.z, ' m'], w.q, 0.8))
      const lee = surface(['Tường khuất gió', 'Leeward wall'], '', qh, leewardWall(LB))
      surface(['Tường bên', 'Side walls'], '', qh, -0.7)
      const sloped = s.theta >= 10 && !['parallel'].includes(d)
      let up = 0; let lift = []; let roofPush = 0
      if (sloped) {
        const ww = i.roof === 'mono' && d === 'high' ? [] : windwardRoof(s.theta, hL); const lw = leewardRoof(s.theta, hL)
        const area = i.roof === 'mansard' ? { ww: s.run * (B - s.run), top: L * B - 2 * s.run * (B - s.run), lw: s.run * (B - s.run) } : i.roof === 'mono' ? { ww: d === 'low' ? L * B : 0, top: 0, lw: d === 'high' ? L * B : 0 } : { ww: L * B / 2, top: 0, lw: L * B / 2 }
        ww.forEach((Cp, k) => roofCp(ctx, [`C_{p}, mái đón gió${ww.length > 1 ? `, trường hợp ${k + 1}` : ''}`, `C_{p}, windward roof${ww.length > 1 ? `, case ${k + 1}` : ''}`], windwardRows(s.theta, hL)[k], s.theta, hL, ANGLES))
        if (i.roof !== 'mono' || d === 'high') roofCp(ctx, ['C_{p}, mái khuất gió', 'C_{p}, leeward roof'], leewardRoof, s.theta, hL, [10, 15, 20])
        ww.forEach((Cp, k) => surface(k ? ['', ''] : ['Mái đón gió', 'Windward roof'], ww.length > 1 ? [`trường hợp ${k + 1}`, `case ${k + 1}`] : '', qh, Cp))
        let pl = 0
        if (i.roof !== 'mono' || d === 'high') { if (i.roof === 'mansard') surface(['Mái phẳng phía trên', 'Flat top'], '', qh, lw); pl = surface(['Mái khuất gió', 'Leeward roof'], '', qh, lw) }
        const pw = ww.map(Cp => qh * G * Cp)
        lift = [[Math.min(...pw), area.ww], [pl, area.top + area.lw]].filter(k => k[1] > 0)
        // Horizontal component: vertical projection of a slope × its pressure. Suction on the leeward slope acts along the wind.
        roofPush = i.roof === 'mono' && d === 'high' ? -pl * B * s.rise : (Math.max(...pw) - pl) * v.roofArea
        drawn[d] = { ww: pw[0], lw: pl }
      } else {
        const probe = flatRoof(s.h, L); const factor = i.reduce ? ctx.calc(['hệ số giảm của −1.3', 'reduction of −1.3'], ['theo diện tích dải 0 đến h/2', 'area of the strip 0 to h/2'], '[f]', { f: areaReduction(probe[0].to * B) }, '', 'Fig. 27.4-1') : 1
        const zones = flatRoof(s.h, L, factor)
        zones.forEach((z, k) => surface(k ? ['', ''] : ['Mái, cách mép đón gió', 'Roof, distance from the windward edge'], ['', z.from, '–', z.to, ' m'], qh, z.Cp))
        surface(['', ''], ['toàn mái, trường hợp 2', 'whole roof, case 2'], qh, -0.18)
        lift = zones.map(z => [qh * G * z.Cp, (z.to - z.from) * B]); if (hL > 0.5 && hL < 1) ctx.text('C_{p} của các dải mái nội suy tuyến tính giữa h/L = 0.5 và 1.', 'C_{p} of the roof strips is interpolated between h/L = 0.5 and 1.')
        drawn[d] = { flat: qh * G * zones[0].Cp }
      }
      if (i.overhang) rows.push([['Mặt dưới mái đua đón gió', 'Underside of the windward overhang'], 'C_{p} = 0.8, 27.4.4', qh, 0.8, qh * G * 0.8, null, null])
      ctx.calc('p', ['tường đón gió tại đỉnh, áp lực trong âm: qGC_{p} + q_{h}GC_{pi}', 'windward wall at the top, negative internal pressure: qGC_{p} + q_{h}GC_{pi}'], '[q] · [G] · 0.8 + [i]', { q: wind.at(-1).q, G, i: qi }, 'kPa', g.flexible ? 'Eq. 27.4-2' : 'Eq. 27.4-1')
      ctx.calc('p', ['tường khuất gió, áp lực trong dương: q_{h}GC_{p} − q_{h}GC_{pi}', 'leeward wall, positive internal pressure: q_{h}GC_{p} − q_{h}GC_{pi}'], '[q] · [G] · [C] − [i]', { q: qh, G, C: leewardWall(LB), i: qi }, 'kPa', g.flexible ? 'Eq. 27.4-2' : 'Eq. 27.4-1')
      ctx.table(['Áp lực thiết kế (kPa)', 'Design pressures (kPa)'], [['Bề mặt', 'Surface'], ['Vùng', 'Zone'], 'q', 'C_{p}', 'qGC_{p}', ['p, trong dương', 'p, +GC_{pi}'], ['p, trong âm', 'p, −GC_{pi}']], rows, 'Fig. 27.4-1; Eq. 27.4-1', { 3: 3 })
      // Base forces from external pressure; the internal pressure cancels in the horizontal direction.
      const ws = strips(v.windward, B, zs).map(k => ({ F: wind[zs.indexOf(k.top)].q * G * 0.8 * k.area, z: k.z })); const ls = strips(v.leeward, B, [v.leeward.H + v.leeward.gable]).map(k => ({ F: -lee * k.area, z: k.z }))
      const sum = list => list.reduce((a, k) => a + k.F, 0); const lever = list => list.reduce((a, k) => a + k.F * k.z, 0)
      const Fw = sum(ws); const Fl = sum(ls); const zr = i.he + s.rise / 2
      const Fp = parapet ? 2.5 * pp * (i.hp - i.he) * B : 0; const zp = (i.hp + i.he) / 2
      const F1 = ctx.calc('F', ['tường đón gió + tường khuất gió + mái + parapet', 'windward + leeward walls + roof + parapets'], '[w] + [l] + [r] + [p]', { w: Fw, l: Fl, r: roofPush, p: Fp }, 'kN', 'Eq. 27.4-1')
      const F2 = ctx.calc('F', ['bỏ qua lực ngang trên mái', 'neglecting the roof'], '[w] + [l] + [p]', { w: Fw, l: Fl, p: Fp }, 'kN', ['Fig. 27.4-1, chú thích 9', 'Fig. 27.4-1, note 9'])
      const Aw = B * Math.max(v.windward.H, v.leeward.H) + (v.windward.gable ? B * v.windward.gable / 2 : 0) - (i.roof === 'mono' && d === 'low' ? B * s.rise : 0) + (parapet ? B * (i.hp - i.he) : 0)
      const F3 = ctx.calc(['F tối thiểu', 'F, minimum'], '0.77A_{w} + 0.38A_{r}', '0.77 · [w] + 0.38 · [r]', { w: Aw, r: v.roofArea }, 'kN', '27.4.7')
      const F = ctx.calc(['F thiết kế', 'F, design'], ['giá trị lớn nhất', 'largest value'], 'max([a]; [b]; [c])', { a: F1, b: F2, c: F3 }, 'kN')
      const arms = [[Fw, lever(ws) / Fw], [Fl, lever(ls) / Fl], ...(roofPush > 0 ? [[roofPush, zr]] : []), ...(Fp ? [[Fp, zp]] : [])]
      const M = ctx.calc(['M tại chân', 'M at the base'], ['ΣF_{i}z_{i}, nhân tỉ lệ F thiết kế / ΣF_{i}', 'ΣF_{i}z_{i}, scaled by design F / ΣF_{i}'], `(${arms.map((_, k) => `[f${k}] · [z${k}]`).join(' + ')}) · [F] / [s]`, { ...Object.fromEntries(arms.flatMap(([f, z], k) => [[`f${k}`, f], [`z${k}`, z]])), F, s: Fw + Fl + Math.max(0, roofPush) + Fp }, 'kN·m')
      up = ctx.calc(['Lực nâng mái', 'Roof uplift'], ['Σ(q_{h}GC_{pi} − q_{h}GC_{p}) × diện tích bằng, áp lực trong dương', 'Σ(q_{h}GC_{pi} − q_{h}GC_{p}) × plan area, +GC_{pi}'], lift.map((_, k) => `([i] − [p${k}]) · [A${k}]`).join(' + '), { i: qi, ...Object.fromEntries(lift.flatMap(([p, A], k) => [[`p${k}`, p], [`A${k}`, A]])) }, 'kN', 'Eq. 27.4-1'); const U = up
      totals[d] = { F, M, U, B, L, g, least: F3 }
      ctx.result([`${NAMES[d][0]}: F`, `${NAMES[d][1]}: F`], F, 'kN'); ctx.result([`${NAMES[d][0]}: M`, `${NAMES[d][1]}: M`], M, 'kN·m'); ctx.result([`${NAMES[d][0]}: lực nâng`, `${NAMES[d][1]}: uplift`], U, 'kN')
    }
    ctx.block('Các trường hợp tải thiết kế', 'Design wind load cases')
    const first = DIRECTIONS[i.roof].filter(d => !['parallel', 'y'].includes(d)).reduce((a, b) => (totals[b].F > totals[a].F ? b : a)); const other = ['parallel', 'y'].find(d => totals[d])
    const eccentric = (t, name) => {
      const e = ctx.calc(`e_{${name}}`, '0.15B', '0.15 · [B]', { B: t.B }, 'm', 'Fig. 27.4-8')
      if (!t.g.flexible) return e
      return ctx.calc(`e_{${name}}`, ['công trình mềm, theo e_{Q}, e_{R}', 'flexible building, from e_{Q} and e_{R}'], '([e] + 1.7 · [I] · √((3.4 · [Q] · [e])^{2} + ([g] · [R] · [r])^{2})) / (1 + 1.7 · [I] · √((3.4 · [Q])^{2} + ([g] · [R])^{2}))', { e, I: t.g.I, Q: t.g.Q, g: t.g.gR, R: t.g.R, r: Math.abs(i.eR) }, 'm', 'Eq. 27.4-5')
    }
    const low = t => t[0].toLowerCase() + t.slice(1); const X = totals[first]; const Y = totals[other]; const ex = eccentric(X, 'Y'); const ey = eccentric(Y, 'X')
    ctx.text(`Gió X: ${low(NAMES[other][0])}. Gió Y: ${low(NAMES[first][0])}. Trục X dọc theo W, trục Y dọc theo D, như bảng tải SAP2000. M_{T} đổi dấu theo dấu của e; mỗi trường hợp xét cả hai chiều gió.`, `Wind X: ${low(NAMES[other][1])}. Wind Y: ${low(NAMES[first][1])}. X runs along W and Y along D, as in the SAP2000 loads. M_{T} takes the sign of e; reverse the wind in every case.`)
    ctx.table(['Lực đáy của các trường hợp tải', 'Base forces of the load cases'], [['Trường hợp', 'Case'], 'F_{X} (kN)', 'F_{Y} (kN)', 'M_{T} (kN·m)'], [
      ['1, X', Y.F, 0, 0], ['1, Y', 0, X.F, 0], ['2, X', 0.75 * Y.F, 0, 0.75 * Y.F * ey], ['2, Y', 0, 0.75 * X.F, 0.75 * X.F * ex], ['3', 0.75 * Y.F, 0.75 * X.F, 0], ['4', 0.563 * Y.F, 0.563 * X.F, 0.563 * (X.F * ex + Y.F * ey)]], 'Fig. 27.4-8', { 1: 1, 2: 1, 3: 1 })
    { const d = i.edition === '7-22' ? 'D.1' : 'D1.1'; ctx.note(`Nhà thỏa mục ${d} của Phụ lục D chỉ cần trường hợp 1 và 3.`, `Buildings that meet Section ${d} of Appendix D need cases 1 and 3 only.`) }
    ctx.note(...SURFACE_NOTE)
    if (i.roof === 'hip') ctx.note('Mái bốn dốc, gió dọc đỉnh mái: áp lực mái lấy theo dòng "song song đỉnh mái"; lực ngang trên hai mặt dốc đầu hồi ngược chiều gió nên bỏ qua, thiên về an toàn.', 'Hip roof with wind along the ridge: roof pressures follow the "parallel to ridge" rows; the net horizontal force on the two hip ends acts against the wind and is neglected, which is conservative.')
    return { h: s.h, s, qh, qi, drawn, first, totals, e: { Y: ex, X: ey } }
  },
  figure(i, result, vi) {
    const { s, drawn, qh } = result.geometry; const f = canvas(760, 330); const k = Math.min(330 / i.D, 150 / s.top); const x0 = 380 - i.D * k / 2; const x1 = x0 + i.D * k; const g = 280; const eave = g - i.he * k; const top = g - s.top * k; const mid = (x0 + x1) / 2
    f.ground(g)
    const roof = { flat: [], gable: [[mid, top]], hip: [[mid, top]], mono: [], mansard: [[x0 + s.run * k, top], [x1 - s.run * k, top]] }[i.roof]; const right = i.roof === 'mono' ? top : eave
    f.poly([[x0, g], [x0, eave], ...roof, [x1, right], [x1, g]])
    if (i.roof === 'hip') f.path([[x0, eave], [x1, eave]], { stroke: '#50627a' })
    if (i.hasParapet && ['flat', 'gable', 'hip'].includes(i.roof)) { f.path([[x0, eave], [x0, g - i.hp * k]], { 'stroke-width': 3 }); f.path([[x1, eave], [x1, g - i.hp * k]], { 'stroke-width': 3 }) }
    const d = result.geometry.first; const p = drawn[d]; const t = result.geometry.totals[d]; const G = t.g.G; const n = v => `${local(v, vi)} kPa`
    f.pressure(x0, g, x0, eave, 1, n(velocityQuiet(i, Math.max(i.he, 1)).q * G * 0.8)); f.pressure(x1, right, x1, g, -1, n(qh * G * leewardWall(t.L / t.B)))
    if (p.flat !== undefined) f.pressure(x0, eave, ...(roof[0] ?? [x1, right]), p.flat, n(p.flat))
    else { if (p.ww !== undefined) f.pressure(x0, eave, ...(roof[0] ?? [x1, right]), p.ww, n(p.ww)); if (p.lw) f.pressure(...(roof.at(-1) ?? [x0, eave]), x1, right, p.lw, n(p.lw)) }
    f.wind(30, g - 60, vi ? 'Gió' : 'Wind'); f.dimH(g + 12, x0, x1, `D = ${local(i.D, vi)} m`); f.dimV(700, g, g - s.h * k, `h = ${local(s.h, vi)} m`, -1)
    f.title = vi ? `${NAMES[d][0]}: áp lực ngoài qGC_{p}, chưa kể áp lực trong` : `${NAMES[d][1]}: external pressure qGC_{p}, internal pressure not included`
    return f
  },
}
