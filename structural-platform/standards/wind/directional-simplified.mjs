/** Chapter 27 Part 2: enclosed simple diaphragm buildings with h ≤ 160 ft (48.8 m), from Tables 27.6-1 and 27.6-2. */
import { siteSection, topographic } from './common.mjs'
import { FT, PSF, linear, num, pick, require, tick } from './core.mjs'
import { canvas, local } from './figure.mjs'
import { EXPOSURE_FACTOR, ROOFS_200, ROOF_SLOPES, WALLS, WALL_SPEEDS } from './tables.mjs'

const heights = table => Object.keys(table).map(Number).sort((a, b) => a - b)
/** ph and p0 of Table 27.6-1 in psf. Heights in ft, speed in mph; below 110 mph the 110 mph row is used. */
export function wallTable(exposure, h, V, ratio) {
  const r = Math.min(2, Math.max(0.5, ratio)); const t = WALLS[exposure]
  return [0, 1].map(k => linear(heights(t).map(z => [z, linear(WALL_SPEEDS.map((v, n) => [v, linear([0.5, 1, 2].map((x, m) => [x, t[z][k][3 * n + m]]), r)]), V)]), h))
}
/** Zones 1 to 5 of Table 27.6-2 in psf at 200 mph, load cases 1 and 2. */
export function roofTable(h, theta) {
  const at = pickRow => linear(heights(ROOFS_200).map(z => [z, pickRow(ROOFS_200[z])]), h); const flat = theta < 9.46
  const slope = (row, k) => linear(ROOF_SLOPES.map((s, n) => [s, row[n][k] ?? row[n + 1][k]]), theta)
  return { case1: [...[0, 1].map(k => (flat ? null : at(r => slope(r.case1, k)))), ...[0, 1, 2].map(k => at(r => r.edge[k]))], case2: [...[0, 1].map(k => (flat ? null : at(r => slope(r.case2, k)))), 0, 0, 0] }
}
export const exposureFactor = (exposure, hft) => (exposure === 'C' ? 1 : linear(EXPOSURE_FACTOR.map(r => [r[0], r[exposure === 'B' ? 1 : 2]]), hft))

export const directionalSimplified = {
  id: 'directional-simplified', group: 'directional', ref: 'Table 27.6-1', shape: 'gable', editions: ['7-10'],
  title: ['Nhà có tấm cứng, h ≤ 48,8 m, phương pháp đơn giản', 'Simple diaphragm buildings, h ≤ 48.8 m, simplified method'],
  scope: ['Nhà kín truyền lực gió qua sàn, mái, loại 1 (h ≤ 18,3 m) hoặc loại 2 (đến 48,8 m), mái bằng, hai dốc, bốn dốc, một dốc hoặc mansard, θ ≤ 45°.', 'Enclosed simple diaphragm buildings of Class 1 (h ≤ 18.3 m) or Class 2 (up to 48.8 m) with flat, gable, hip, monoslope or mansard roofs, θ ≤ 45°.'],
  basis: ['ASCE/SEI 7-10, Chương 27 Phần 2, Bảng 27.6-1 và 27.6-2.', 'ASCE/SEI 7-10, Chapter 27 Part 2, Tables 27.6-1 and 27.6-2.'],
  sections: [{ title: ['Hình dạng nhà', 'Building geometry'], fields: [
    pick('roof', 'Dạng mái', 'Roof', 'flat', [['flat', 'Bằng', 'Flat'], ['gable', 'Hai dốc', 'Gable'], ['hip', 'Bốn dốc', 'Hip'], ['mono', 'Một dốc', 'Monoslope'], ['mansard', 'Mansard', 'Mansard']]), num('D', 'Bề rộng D, vuông góc đỉnh mái (m)', 'Width D, normal to the ridge (m)', 24), num('W', 'Chiều dài W, dọc đỉnh mái (m)', 'Length W, along the ridge (m)', 36), num('h', 'Chiều cao trung bình của mái h (m)', 'Mean roof height h (m)', 30), num('theta', 'Góc dốc mái θ (độ)', 'Roof angle θ (deg)', 18.4, { max: 45, show: i => i.roof !== 'flat' }),
    num('n1', 'Tần số riêng n_{1} (Hz), khi h > 18,3 m', 'Natural frequency n_{1} (Hz), for h > 18.3 m', 1, { show: i => !(i.h <= 60 * FT) }), tick('hasParapet', 'Có tường chắn mái (parapet)', 'Parapet', false), num('hp', 'Cao độ đỉnh tường chắn mái h_{p} (m)', 'Height to the top of the parapet h_{p} (m)', 31, { show: i => i.hasParapet }), tick('overhang', 'Có mái đua phía đón gió', 'Windward roof overhang', false)] }, siteSection({ kdNote: ['đã gồm trong bảng', 'included in the table'] })],
  run(ctx, i) {
    require(Math.abs(i.Kd - 0.85) < 1e-9, 'Bảng 27.6-1 lập với K_{d} = 0,85.', 'Table 27.6-1 is based on K_{d} = 0.85.'); ctx.limit(['Chiều cao h', 'Height h'], i.h, '≤', 160 * FT + 0.05, 'm', '27.5.2', 'h > 48,8 m: dùng Phần 1.', 'h > 48.8 m: use Part 1.')
    const tall = i.h > 60 * FT; const theta = i.roof === 'flat' ? 0 : i.theta
    require(theta < 9.46 || theta >= 14, 'Bảng 27.6-2 không có giá trị vùng 1, 2 cho góc dốc từ 9,5° đến 14°; dùng Phần 1.', 'Table 27.6-2 has no zone 1 and 2 values between 9.5° and 14°; use Part 1.')
    const ratio = i.D / i.W; const [lo, hi] = tall ? [0.5, 2] : [0.2, 5]
    ctx.checks.push({ label: ['Tỉ số L/B', 'Ratio L/B'], value: Math.max(ratio, 1 / ratio), op: '≤', bound: hi, unit: '', clause: '27.5.2' }); require(ratio >= lo - 1e-9 && ratio <= hi + 1e-9 && 1 / ratio >= lo - 1e-9 && 1 / ratio <= hi + 1e-9, `L/B phải từ ${tall ? '0,5 đến 2' : '0,2 đến 5'} (27.5.2).`, `L/B must be from ${tall ? '0.5 to 2' : '0.2 to 5'} (27.5.2).`)
    ctx.block('Điều kiện áp dụng và số liệu tra bảng', 'Applicability and table entries')
    if (tall) { const limit = ctx.calc(['n_{1} nhỏ nhất', 'least n_{1}'], '75/h[ft]', '75 / ([h] / 0.3048)', { h: i.h }, 'Hz', '27.5.2'); ctx.limit(['Tần số riêng n_{1}', 'Natural frequency n_{1}'], i.n1, '≥', limit, 'Hz', '27.5.2', 'n_{1} < 75/h: không được dùng Phần 2.', 'n_{1} < 75/h: Part 2 may not be used.') }
    const hft = ctx.calc('h', '', '[h] / 0.3048', { h: i.h }, 'ft'); const V = ctx.calc('V', '', '[V] / 0.44704', { V: i.V }, 'mph'); require(V <= 200, 'V > 200 mph nằm ngoài bảng.', 'V > 200 mph is outside the tables.')
    const S = V < 110 ? ctx.calc(['hệ số quy đổi V', 'speed factor'], '(V/110)^{2}', '([V] / 110)^{2}', { V }, '', 'Table 27.6-1') : 1; const K3 = i.topography === 'none' ? 1 : topographic(ctx, i, 0.33 * i.h)
    if (i.topography !== 'none') ctx.given('K_{zt}', K3, '', '27.5.2', ['tại z = 0.33h', 'at z = 0.33h'])
    if (V < 110) ctx.note('V nhỏ hơn 110 mph (49,2 m/s): áp lực tường lấy từ cột 110 mph nhân (V/110)^{2}, thiên về an toàn vì phần cộng hưởng trong bảng giảm theo V.', 'V is below 110 mph (49.2 m/s): wall pressures use the 110 mph column times (V/110)^{2}, which is conservative because the resonant part of the table falls with V.')
    const k = S * K3 * PSF; const out = {}
    for (const [name, L, B] of [[['Gió theo phương D', 'Wind along D'], i.D, i.W], [['Gió theo phương W', 'Wind along W'], i.W, i.D]]) {
      ctx.block(`${name[0]}: tường`, `${name[1]}: walls`); const r = ctx.calc('L/B', '', '[L] / [B]', { L, B }, '', '27.6.1'); const [th, t0] = wallTable(i.exposure, hft, Math.max(V, 110), r)
      const ph = ctx.calc('p_{h}', ['áp lực thực tại đỉnh tường', 'net pressure at the top'], '[t] · [S] · [K] · 0.04788', { t: th, S, K: K3 }, 'kPa', 'Table 27.6-1'); const p0 = ctx.calc('p_{0}', ['áp lực thực tại chân tường', 'net pressure at the base'], '[t] · [S] · [K] · 0.04788', { t: t0, S, K: K3 }, 'kPa', 'Table 27.6-1')
      const side = linear([[1, 0.54], [2, 0.64]], r); const lee = linear([[1, 0.38], [2, 0.27]], r)
      ctx.calc(['Tường bên', 'Side walls'], ['hút, tỉ lệ của p_{h}', 'suction, share of p_{h}'], '−[s] · [p]', { s: side, p: ph }, 'kPa', ['Bảng 27.6-1, chú thích 2', 'Table 27.6-1, note 2']); const pl = ctx.calc(['Tường khuất gió', 'Leeward wall'], ['hút, tỉ lệ của p_{h}', 'suction, share of p_{h}'], '−[s] · [p]', { s: lee, p: ph }, 'kPa', ['Bảng 27.6-1, chú thích 4', 'Table 27.6-1, note 4'])
      ctx.calc(['Tường đón gió, đỉnh', 'Windward wall, top'], ['phần còn lại', 'remainder'], '[p] + [l]', { p: ph, l: pl }, 'kPa', ['Bảng 27.6-1, chú thích 4', 'Table 27.6-1, note 4']); ctx.calc(['Tường đón gió, chân', 'Windward wall, base'], ['phần còn lại', 'remainder'], '[p] + [l]', { p: p0, l: pl }, 'kPa', ['Bảng 27.6-1, chú thích 4', 'Table 27.6-1, note 4'])
      let Fp = 0
      if (i.hasParapet) { require(i.hp >= i.h && i.hp <= 160 * FT + 0.05, 'Đỉnh tường chắn mái phải từ h đến 48,8 m.', 'The top of the parapet must be between h and 48.8 m.'); const pp = ctx.calc(['p_{p}, parapet', 'p_{p}, parapets'], '2.25p_{h}(L/B = 1, h_{p})', '2.25 · [t] · [S] · [K] · 0.04788', { t: wallTable(i.exposure, i.hp / FT, Math.max(V, 110), 1)[0], S, K: K3 }, 'kPa', '27.6.2'); Fp = pp * (i.hp - i.h) * B }
      const F = ctx.calc(['F, tường và tường chắn mái', 'F, walls and parapets'], '(p_{h} + p_{0})hB/2 + F_{p}', '([a] + [b]) · [h] · [B] / 2 + [f]', { a: ph, b: p0, h: i.h, B, f: Fp }, 'kN', 'Table 27.6-1'); const min = ctx.calc(['F tối thiểu', 'F, minimum'], '0.77A_{w}', '0.77 · ([h] · [B] + [p])', { h: i.h, B, p: i.hasParapet ? (i.hp - i.h) * B : 0 }, 'kN', '27.4.7')
      ctx.result([`${name[0]}: lực ngang F`, `${name[1]}: horizontal force F`], Math.max(F, min), 'kN'); const M = ctx.calc(['M tại chân', 'M at the base'], 'Bh^{2}(p_{h}/3 + p_{0}/6) + F_{p}z', '[B] · [h]^{2} · ([a] / 3 + [b] / 6) + [f] · [z]', { B, h: i.h, a: ph, b: p0, f: Fp, z: i.hasParapet ? (i.h + i.hp) / 2 : 0 }, 'kN·m'); ctx.result([`${name[0]}: M`, `${name[1]}: M`], M, 'kN·m'); out[name[1]] ??= { ph, p0, pl }
    }
    ctx.block('Áp lực mái', 'Roof pressures'); const EAF = ctx.given('EAF', exposureFactor(i.exposure, hft), '', 'Table 27.6-2', ['nội suy theo h', 'interpolated in h']); const S2 = ctx.calc('(V/200)^{2}', '', '([V] / 200)^{2}', { V }, '', 'Table 27.6-2')
    const roof = roofTable(hft, theta); const f = EAF * S2 * K3 * PSF
    ctx.calc(['p, vùng 3', 'p, zone 3'], 'p_{table}·EAF·K_{zt}', '[t] · [E] · [S] · [K] · 0.04788', { t: roof.case1[2], E: EAF, S: S2, K: K3 }, 'kPa', 'Table 27.6-2')
    ctx.table(['Áp lực mái theo vùng', 'Roof pressures by zone'], [['Trường hợp', 'Case'], ['Vùng', 'Zone'], ['Bảng tại 200 mph, Exp. C (psf)', 'Table at 200 mph, Exp. C (psf)'], 'p (kPa)'], [['1', roof.case1], ['2', roof.case2]].flatMap(([c, row]) => row.map((t, n) => (t === null ? null : [n === (theta < 9.46 ? 2 : 0) ? c : '', String(n + 1), t, t * f])).filter(Boolean)), 'Table 27.6-2', { 2: 1 })
    if (i.overhang) ctx.calc(['Mặt dưới mái đua đón gió', 'Underside of the windward overhang'], ['0.75p mép mái (vùng 1 hoặc 3)', '0.75 of the edge pressure (zone 1 or 3)'], '0.75 · abs(min([a]; [b]))', { a: (roof.case1[0] ?? 0) * f, b: roof.case1[2] * f }, 'kPa', '27.6.3')
    ctx.result(['Hút mái lớn nhất', 'Largest roof suction'], Math.min(...roof.case1.filter(v => v !== null)) * f, 'kPa')
    ctx.note('Bảng 27.6-2 tỉ lệ đúng với V^{2}; mô-đun dùng cột 200 mph nhân (V/200)^{2}. Cách này tránh các ô in sai của bảng (ví dụ V = 150 mph, h = 90 đến 120 ft in lại giá trị của 110 mph).', 'Table 27.6-2 is proportional to V^{2}; the module uses the 200 mph column times (V/200)^{2}. This avoids misprinted cells (for example, V = 150 mph with h = 90 to 120 ft repeats the 110 mph values).')
    ctx.note('Các trường hợp tải của Hình 27.4-8 áp dụng cho F ở trên; nhà thỏa mục Phụ lục D được miễn trường hợp xoắn (27.6.1).', 'The load cases of Fig. 27.4-8 apply to F above; buildings that meet Appendix D are exempt from torsion (27.6.1).'); ctx.note('Người thiết kế phải xác nhận nhà truyền lực gió qua sàn, mái cứng (simple diaphragm), kín và đều đặn (27.5.2). W ở mức tới hạn: 1,0W với LRFD, 0,6W với ASD.', 'The designer must confirm an enclosed, regular simple diaphragm building (27.5.2). W is strength level: 1.0W in LRFD, 0.6W in ASD.')
    return { walls: out['Wind along D'], roof: roof.case1[2] * f }
  },
  figure(i, { geometry: g }, vi) {
    const f = canvas(760, 320); const k = Math.min(260 / i.D, 210 / i.h); const G = 285; const x0 = 400 - i.D * k / 2; const x1 = 400 + i.D * k / 2; const y = G - i.h * k; const w = 60 / g.walls.ph; const n = v => `${local(v, vi)} kPa`
    f.ground(G); f.rect(x0, y, i.D * k, i.h * k); f.poly([[x0 - 6, G], [x0 - 6, y], [x0 - 6 - g.walls.ph * w, y], [x0 - 6 - g.walls.p0 * w, G]], '#f6dcd8', { stroke: '#c0392b' }); f.text(x0 - 40, y - 8, `p_{h} = ${n(g.walls.ph)}`); f.text(x0 - 75 - 10, G - 8, `p_{0} = ${n(g.walls.p0)}`, { 'text-anchor': 'end' }); f.pressure(x0, y, x1, y, g.roof, `${vi ? 'Vùng 3' : 'Zone 3'}: ${n(g.roof)}`)
    f.wind(60, G - 80, vi ? 'Gió' : 'Wind'); f.dimH(G + 8, x0, x1, `D = ${local(i.D, vi)} m`); f.dimV(690, G, y, `h = ${local(i.h, vi)} m`, -1); f.title = vi ? 'Gió theo phương D: áp lực thực lên hình chiếu tường' : 'Wind along D: net pressure on the projected wall'
    return f
  },
}

