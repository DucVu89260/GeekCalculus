/** Exposed column bases (Design Guide 1, 3rd edition) and cast-in anchor groups (ACI 318-19 Chapter 17). */
import { context, given, limit, step } from '../engine/core.mjs'
import * as A from '../engine/anchors.mjs'
import * as W from '../engine/welds.mjs'
import * as P from '../engine/plates.mjs'
import * as F from './base.mjs'
const { num, zero, pick, tick, show, fit } = F

const GRADES = [['F1554_36', 'F1554 Gr. 36', 'F1554 Gr. 36'], ['F1554_55', 'F1554 Gr. 55', 'F1554 Gr. 55'], ['F1554_105', 'F1554 Gr. 105', 'F1554 Gr. 105'], ['4.6', '4.6', '4.6'], ['5.6', '5.6', '5.6'], ['8.8', '8.8', '8.8']]
const rodFields = (hook = false, hef = 450) => [pick('rod.d', 'Đường kính neo', 'Rod diameter', 24, A.ROD_DIAMETERS.map(d => [d, `M${d}`, `M${d}`])), pick('rod.grade', 'Cấp thép neo', 'Rod grade', 'F1554_36', GRADES), pick('rod.threads', 'Ren trong mặt cắt', 'Threads in the shear plane', 'N', [['N', 'Có (N)', 'Yes (N)'], ['X', 'Không (X)', 'No (X)']]), num('rod.hef', 'Chiều sâu chôn hiệu quả h_{ef}', 'Effective embedment h_{ef}', hef),
  hook ? num('rod.eh', 'Móc: từ mặt trong thân neo đến mũi móc e_{h}', 'Hook: inner face of the shaft to the tip e_{h}', 90) : zero('rod.plate', 'Bản neo vuông, cạnh (0: đai ốc lục giác)', 'Square anchor plate, side (0: hexagon nut)')]
const factorField = num('factor', "Hệ số đưa nội lực ASD về mức LRFD cho phần bê tông (ACI 318)", 'Factor raising ASD forces to strength level for concrete (ACI 318)', 1.5, { show: f => f.method === 'ASD' })
const concrete = v => [num('conc.fc', "f'_{c} (MPa)", "f'_{c} (MPa)", 25), num('conc.N', 'Bệ móng: chiều dài theo phương uốn', 'Pedestal length in the bending direction', v?.N ?? 1000), num('conc.B', 'Bệ móng: chiều rộng', 'Pedestal width', v?.B ?? 1000), num('conc.h', 'Bệ móng: chiều cao h_{a}', 'Pedestal depth h_{a}', 900), zero('conc.grout', 'Lớp vữa rót dưới bản đế', 'Grout thickness', 40), tick('conc.cracked', 'Bê tông có nứt ở tải trọng sử dụng', 'Concrete cracked at service load', true), zero('conc.As', 'Cốt thép neo chịu kéo thay cho chóp bê tông A_{s} (mm², 0: không có)', 'Anchor reinforcement replacing the breakout cone A_{s} (mm², 0: none)'), num('conc.fy', 'Cốt thép neo f_{y} (MPa)', 'Anchor reinforcement f_{y} (MPa)', 420, { show: f => f.conc.As > 0 })]

/** ACI checks run at strength level; their results join the AISC checks. */
function strengthLevel(ctx, factor) { const aci = context({ edition: ctx.edition }); return { aci, k: ctx.lrfd ? 1 : factor, join: () => { ctx.checks.push(...aci.checks); for (const n of aci.notes) ctx.note(...n); if (!ctx.lrfd) ctx.note(`ACI 318 không có phương pháp ASD: nội lực ASD được nhân ${factor} rồi so với φR_{n} của ACI 318. Người thiết kế xác nhận hệ số này theo tổ hợp thực tế.`.replace(/(\d)\.(\d)/, '$1,$2'), `ACI 318 has no ASD method: ASD forces are multiplied by ${factor} and compared with φR_{n} of ACI 318. The designer confirms this factor for the actual combinations.`) } } }
const raised = (sym, value, k) => (k === 1 ? [] : [step(`${sym}_{u}`, `k·${sym}`, '[k] · [v]', { k, v: value }, k * value, 'kN', '')])
const ratioOf = (aci, id) => Math.max(0, ...aci.checks.filter(c => c.id === id).map(c => c.ratio))

/** Tension limit states of a group. T = total tension, Tmax = largest rod, in N at strength level. */
function anchorTension(aci, { r, x, y, hef, conc, T, Tmax, e, lead, eh, rows }) {
  const g = 'anchor'; const ids = ['aciSteel', 'breakout', 'pullout', 'blowout', 'blowoutSide', 'rebar']
  aci.check('aciSteel', g, A.steelTension(r), Tmax, lead)
  if (conc.As > 0) aci.check('rebar', g, limit(['Cốt thép neo chịu kéo', 'Anchor reinforcement in tension'], conc.As * conc.fy, 0.75, 'kN', 'ACI 318-19 17.5.2.1', [step('N_{n}', 'A_{s}f_{y}', '[A] · [f]', { A: conc.As, f: conc.fy }, conc.As * conc.fy, 'kN', 'ACI 318-19 17.5.2.1')]), T, lead)
  else aci.check('breakout', g, A.breakoutTension({ x, y, hef, fc: conc.fc, cracked: conc.cracked, e }), T, lead)
  if (conc.As > 0) aci.note('Cốt thép neo phải được neo đủ chiều dài ở cả hai phía mặt vỡ và đặt trong phạm vi 0,5h_{ef} quanh neo (ACI 318-19 17.5.2.1).', 'Anchor reinforcement must be developed on both sides of the breakout surface and lie within 0.5h_{ef} of the anchors (ACI 318-19 17.5.2.1).')
  aci.check('pullout', g, A.pullout({ r, fc: conc.fc, cracked: conc.cracked, eh }), Tmax, lead)
  if (!eh) {
    const cx = Math.min(x.a, x.b); const cy = Math.min(y.a, y.b)
    const q = A.blowout({ r, fc: conc.fc, hef, ca1: cx, n: y.n, s: y.s, ca2: cy }); if (q) aci.check('blowout', g, q, Math.min(T, y.n * Tmax), lead)
    const w = A.blowout({ r, fc: conc.fc, hef, ca1: cy, n: rows ?? x.n, s: x.s, ca2: cx }, ['Bê tông vỡ mặt bên theo phương ngang', 'Side-face blowout, transverse edge']); if (w) aci.check('blowoutSide', g, w, (rows ?? x.n) * Tmax, lead)
  }
  return () => Math.max(...ids.map(id => ratioOf(aci, id)))
}
/** Shear limit states. x along the force. front = share of V on the row next to the edge. */
function anchorShear(aci, { r, x, y, hef, conc, V, lead, n }) {
  const g = 'anchor'; const all = x.n * y.n; const One = V / all
  aci.check('aciShear', g, A.steelShear(r, conc.grout > 0), One, [...lead, step('V_{u,i}', 'V_{u}/n', '[V] / [n]', { V, n: all }, One, 'kN')])
  const base = { ha: conc.h, r, hef, fc: conc.fc, cracked: conc.cracked }
  aci.check('shearBreakout', g, A.breakoutShear({ ...base, ca1: x.a, y }, ['Bê tông vỡ do cắt, hàng neo sát mép', 'Concrete breakout in shear, row next to the edge']), V / x.n, [...lead, step('V_{u,1}', 'V_{u}/n_{r}', '[V] / [n]', { V, n: x.n }, V / x.n, 'kN', 'ACI 318-19 R17.7.2.1')])
  if (x.n > 1) aci.check('shearBreakoutBack', g, A.breakoutShear({ ...base, ca1: x.a + (x.n - 1) * x.s, y }, ['Bê tông vỡ do cắt, hàng neo xa mép', 'Concrete breakout in shear, far row']), V, lead)
  aci.check('shearBreakoutSide', g, A.breakoutShear({ ...base, ca1: Math.min(y.a, y.b), y: x, parallel: true }, ['Bê tông vỡ do cắt song song mép bên', 'Concrete breakout, shear parallel to the side edge']), V / y.n, lead)
  aci.check('pryout', g, A.pryout(A.breakoutTension({ x, y, hef, fc: conc.fc, cracked: conc.cracked }).Rn, hef), V, lead)
  return () => Math.max(...['aciShear', 'shearBreakout', 'shearBreakoutBack', 'shearBreakoutSide', 'pryout'].map(id => ratioOf(aci, id)))
}

/** Bearing length and rod tension. C = axial compression (tension negative), M ≥ 0. */
export function baseForces(ctx, { N, B, f, fc, ratio }, C, M) {
  const pn = Math.min(0.85 * fc * ratio, 1.7 * fc); const fp = ctx.available(pn, 0.65); const q = fp * B; const L = f + N / 2
  const steps = [step('√(A_{2}/A_{1})', '', '[r]', { r: ratio }, ratio, '', 'AISC 360-10 J8'), step('f_{p,max}', ctx.lrfd ? "0.65·0.85f'_{c}√(A_{2}/A_{1})" : "0.85f'_{c}√(A_{2}/A_{1})/2.31", ctx.lrfd ? '0.65 · min(0.85 · [fc] · [r] ; 1.7 · [fc])' : 'min(0.85 · [fc] · [r] ; 1.7 · [fc]) / 2.31', { fc, r: ratio }, fp, 'MPa', 'Eq. J8-2, DG1 4-3')]
  const small = C > 0 && M / C <= N / 2 - C / (2 * q)
  if (C > 0 && (small || C >= q * N)) {
    const e = Math.min(M / C, N / 2 * 0.999); const Y = N - 2 * e
    steps.push(step('e', 'M/P', '[M] / [P]', { M, P: C }, M / C, 'mm', 'DG1 Eq. 4-39'), step('Y', 'N − 2e', '[N] − 2 · [e]', { N, e }, Y, 'mm', 'DG1 Eq. 4-42'), step('f_{p}', 'P/(BY)', '[P] / ([B] · [Y])', { P: C, B, Y }, C / (B * Y), 'MPa', 'DG1 Eq. 4-44'))
    return { kind: 'LOW', Y, fp: C / (B * Y), fpmax: fp, pn, T: [0, 0], steps, q }
  }
  const drive = M + C * f // moment about the tension rods
  if (drive <= 0) { const T1 = -C / 2 + M / (2 * f); const T2 = -C / 2 - M / (2 * f); return { kind: 'UPLIFT', Y: 0, fp: 0, fpmax: fp, pn, T: [T1, Math.max(0, T2)], steps: [step('T', 'P/2 + M/(2f)', '[P] / 2 + [M] / (2 · [f])', { P: -C, M, f }, T1, 'kN', 'DG1 Eq. 4-67')], q } }
  const use = 2 * drive / (q * L * L)
  if (use > 1) return { kind: 'NONE', use, steps, q, L, drive, fpmax: fp, pn }
  const Y = L - Math.sqrt(L * L - 2 * drive / q); const T = Math.max(0, q * Y - C)
  steps.push(step('q_{max}', 'f_{p,max}B', '[f] · [B]', { f: fp, B }, q, 'N/mm', 'DG1 Eq. 4-37'), step('Y', '(f + N/2) − √((f + N/2)^{2} − 2(M + Pf)/q_{max})', '([f] + [N] / 2) − √(([f] + [N] / 2)^{2} − 2 · ([M] + [P] · [f]) / [q])', { f, N, M, P: C, q }, Y, 'mm', 'DG1 Eq. 4-58'), step('T', 'q_{max}Y − P', 'max(0 ; [q] · [Y] − [P])', { q, Y, P: C }, T, 'kN', 'DG1 Eq. 4-55'))
  return { kind: 'HIGH', Y, fp, fpmax: fp, pn, T: [T, 0], steps, q, use }
}

function runBase(ctx, i, load, lugged) {
  const { column: c, plate: p, conc, rod: g } = i; const V0 = Math.abs(load.V); const C = -load.N; const hss = c.shape === 'HSS'; const f = p.N / 2 - p.edge
  const arm = lugged ? conc.grout + i.lug.h / 2 : 0; const Ml = V0 * arm; const M = Math.abs(load.M ?? 0) + Ml; const r = A.rod(g); const nb = p.rods; const s = p.s
  const ratio = Math.max(1, Math.min(2, conc.N / p.N, conc.B / p.B)); const z = baseForces(ctx, { N: p.N, B: p.B, f, fc: conc.fc, ratio }, C, M)
  const extra = lugged && Ml ? [step('M', 'M + V(t_{g} + h_{sl}/2)', '[M] + [V] · ([g] + [h] / 2)', { M: Math.abs(load.M ?? 0), V: V0, g: conc.grout, h: i.lug.h }, M, 'kN·m', 'DG1 4.3.3')] : []
  // Bearing
  if (z.kind === 'NONE') { ctx.interaction('equilibrium', 'base', ['Bản đế không đủ lớn để cân bằng mô men', 'Base plate too small for moment equilibrium'], z.use, [...extra, ...z.steps, step(['Tỉ số', 'Ratio'], '2(M + Pf)/(q_{max}(f + N/2)^{2})', '2 · [D] / ([q] · [L]^{2})', { D: z.drive, q: z.q, L: z.L }, z.use, '', 'DG1 Eq. 4-59')], 'DG1 Eq. 4-59'); return { T: 0 } }
  if (z.kind === 'LOW') ctx.check('bearing', 'base', limit(['Ép mặt bê tông dưới bản đế', 'Concrete bearing under the base plate'], z.pn, 0.65, 'MPa', 'J8', [given('f_{p,n}', z.pn, 'MPa', 'Eq. J8-2')]), z.fp, [...extra, ...z.steps])
  if (z.kind === 'HIGH') ctx.interaction('equilibrium', 'base', ['Cân bằng mô men với ứng suất ép mặt lớn nhất', 'Moment equilibrium at the maximum bearing stress'], z.use, [...extra, ...z.steps, step(['Tỉ số', 'Ratio'], '2(M + Pf)/(q_{max}(f + N/2)^{2})', '2 · ([M] + [P] · [f]) / ([q] · ([f] + [N] / 2)^{2})', { M, P: C, f, q: z.q, N: p.N }, z.use, '', 'DG1 Eq. 4-59')], 'DG1 Eq. 4-59')
  // Plate at the bearing side
  const m = (p.N - 0.95 * c.d) / 2; const n = (p.B - (hss ? 0.95 : 0.8) * c.bf) / 2
  const mn = P.plateFlexure({ t: p.B, d: p.t, Fy: p.Fy }, ['Bản đế chịu uốn', 'Base plate flexure'])
  if (z.fp > 0) {
    let l = Math.max(m, n, 0); const steps = [step('m', '(N − 0.95d)/2', '([N] − 0.95 · [d]) / 2', { N: p.N, d: c.d }, m, 'mm', 'DG1 Eq. 4-10'), step('n', hss ? '(B − 0.95b)/2' : '(B − 0.8b_{f})/2', `([B] − ${hss ? '0.95' : '0.8'} · [b]) / 2`, { B: p.B, b: c.bf }, n, 'mm', 'DG1 Eq. 4-11')]
    if (!hss && M === 0) { const X = Math.min(1, 4 * c.d * c.bf / (c.d + c.bf) ** 2 * z.fp / z.fpmax); const lam = Math.min(1, 2 * Math.sqrt(X) / (1 + Math.sqrt(1 - X))); const ln = lam * Math.sqrt(c.d * c.bf) / 4; l = Math.max(l, ln); steps.push(step("λn'", '2√X/(1 + √(1 − X))·√(db_{f})/4', 'min(1 ; 2 · √([X]) / (1 + √(1 − [X]))) · √([d] · [b]) / 4', { X, d: c.d, b: c.bf }, ln, 'mm', 'DG1 Eq. 4-12')) }
    const full = z.Y >= l; const Mp = p.B * (full ? z.fp * l * l / 2 : z.fp * z.Y * (l - z.Y / 2))
    ctx.check('plateBearing', 'base', { ...mn, label: ['Bản đế chịu uốn phía ép mặt, trên bề rộng B', 'Base plate flexure at the bearing side, over width B'] }, Mp, [...z.steps, ...steps, full ? step('M_{pl}', 'f_{p}l^{2}B/2', '[f] · [l]^{2} · [B] / 2', { f: z.fp, l, B: p.B }, Mp, 'kN·m', 'DG1 Eq. 4-47') : step('M_{pl}', 'f_{p}Y(l − Y/2)B', '[f] · [Y] · ([l] − [Y] / 2) · [B]', { f: z.fp, Y: z.Y, l, B: p.B }, Mp, 'kN·m', 'DG1 Eq. 4-48')])
  }
  // Tension side
  const T = z.T[0]; const x = f - c.d / 2 + (hss ? 0 : c.tf / 2); const inside = f < c.d / 2 - c.tf; const ru = T / nb; const rodLead = [...extra, ...z.steps, step('r_{t}', 'T/n_{b}', '[T] / [n]', { T, n: nb }, ru, 'kN')]
  const weldUnit = W.filletUnit({ w: p.w, Fexx: i.weld.Fexx })
  let be = 2 * c.bf
  if (T > 0) {
    if (inside && hss) ctx.review('plateTension', 'base', ['Bản đế chịu uốn phía neo kéo', 'Base plate flexure at the tension rods'], ['Neo nằm trong lòng cột hộp: phương pháp không áp dụng.', 'Rods inside the HSS outline: the method does not apply.'])
    else if (inside) {
      const a = (s - c.tw) / 2; const b = Math.min(2 * a, 2 * f); be = b; const Mr = ru * a
      ctx.check('plateTension', 'base', P.plateFlexure({ t: b, d: p.t, Fy: p.Fy }, ['Bản đế chịu uốn quanh bụng cột do một neo', 'Base plate flexure about the web, one rod']), Mr, [...rodLead, step('a', '(g − t_{w})/2', '([g] − [t]) / 2', { g: s, t: c.tw }, a, 'mm', 'DG1 Example 4.7-3'), step('b_{eff}', 'min(2a; 2f)', 'min(2 · [a] ; 2 · [f])', { a, f }, b, 'mm', 'DG1 4.3.2'), step('M', 'r_{t}a', '[r] · [a]', { r: ru, a }, Mr, 'kN·m')])
      ctx.check('webTension', 'base', limit(['Bụng cột chịu kéo cục bộ tại neo', 'Column web tension at the rods'], c.Fy * c.tw * b, 0.9, 'kN', 'J4.1', [step('R_{n}', 'F_{y}t_{w}b_{eff}', '[Fy] · [t] · [b]', { Fy: c.Fy, t: c.tw, b }, c.Fy * c.tw * b, 'kN', 'Eq. J4-1')]), 2 * ru)
      if (nb !== 2) ctx.review('insideRods', 'base', ['Bố trí neo trong lòng cột', 'Rods inside the column'], ['Chỉ áp dụng cho 2 neo mỗi hàng, đối xứng qua bụng.', 'Applies to two rods per row, symmetric about the web.'])
    } else {
      be = Math.min(p.B, nb * 2 * x, (nb - 1) * s + 2 * x); const Mt = T * x
      ctx.check('plateTension', 'base', P.plateFlexure({ t: be, d: p.t, Fy: p.Fy }, ['Bản đế chịu uốn phía neo kéo', 'Base plate flexure at the tension rods']), Mt, [...rodLead, step('x', hss ? 'f − d/2' : 'f − d/2 + t_{f}/2', '[f] − [d] / 2 + [t] / 2', { f, d: c.d, t: hss ? 0 : c.tf }, x, 'mm', 'DG1 Eq. 4-61'), step('b_{eff}', 'min(B; 2n_{b}x; (n_{b} − 1)s + 2x)', 'min([B] ; 2 · [n] · [x] ; ([n] − 1) · [s] + 2 · [x])', { B: p.B, n: nb, x, s }, be, 'mm', 'DG1 4.3.2'), step('M_{pl}', 'T·x', '[T] · [x]', { T, x }, Mt, 'kN·m', 'DG1 Eq. 4-60')])
    }
    ctx.check('rodTension', 'anchor', limit(['Thân neo chịu kéo (AISC), một neo', 'Rod tension (AISC), one rod'], r.Fu * r.Ase, 0.75, 'kN', 'DG1 Eq. 4-22', [step('R_{n}', 'F_{u}A_{se,N}', '[Fu] · [A]', { Fu: r.Fu, A: r.Ase }, r.Fu * r.Ase, 'kN', 'DG1 Eq. 4-22')]), ru, rodLead)
  }
  // Column to plate welds
  const Ff = Math.max(0, (M - Ml) / (c.d - (hss ? c.tw : c.tf)) + load.N / 2)
  if (Ff > 0 && !(inside && !(load.M > 0))) { const len = hss ? Math.min(c.bf, be) : Math.min(2 * c.bf - c.tw, 2 * be); ctx.check('flangeWeld', 'welds', W.fillet({ w: p.wf, L: len, Fexx: i.weld.Fexx, theta: 90 }, ['Hàn cánh cột vào bản đế', 'Column flange to base plate weld']), Ff, [step('P_{f}', 'M/(d − t_{f}) + N/2', '[M] / ([d] − [t]) + [N] / 2', { M: M - Ml, d: c.d, t: hss ? c.tw : c.tf, N: load.N }, Ff, 'kN')]); W.filletRules(ctx, 'flangeWeld', ['Hàn cánh cột', 'Column flange weld'], { w: p.wf, thinner: Math.min(hss ? c.tw : c.tf, p.t) }) }
  const Lw = 2 * (c.d - 2 * (hss ? c.tw : c.tf)); const fv = V0 / Lw; const ft = inside && T > 0 ? ru / be : 0
  if (fv > 0 || ft > 0) { ctx.check('webWeld', 'welds', { ...weldUnit, label: ['Hàn bụng cột vào bản đế, trên đơn vị chiều dài', 'Column web to base plate weld, per unit length'] }, Math.hypot(fv, ft), [step('f_{v}', 'V/ΣL_{w}', '[V] / [L]', { V: V0, L: Lw }, fv, 'N/mm'), step('f_{t}', 'r_{t}/b_{eff}', '[r] / [b]', { r: ft ? ru : 0, b: be }, ft, 'N/mm', 'DG1 Example 4.7-3')]); W.filletRules(ctx, 'webWeld', ['Hàn bụng cột', 'Column web weld'], { w: p.w, thinner: Math.min(c.tw, p.t) }) }

  // Concrete side, strength level
  const { aci, k, join } = strengthLevel(ctx, i.factor); const cx = conc.N / 2 - f; const cy = (conc.B - (nb - 1) * s) / 2; const both = z.T[1] > 0
  const y = { a: cy, n: nb, s, b: cy }; let nRatio = () => 0; let vRatio = () => 0
  if (T > 0) {
    const Tt = z.T[0] + z.T[1]; const x2 = both ? { a: cx, n: 2, s: 2 * f, b: cx } : { a: cx, n: 1, s: 0, b: conc.N - cx }
    nRatio = anchorTension(aci, { r, x: x2, y, hef: g.hef, conc, T: k * Tt, Tmax: k * ru, e: both ? f * (z.T[0] - z.T[1]) / Tt : 0, eh: 0, lead: [given('T', Tt, 'kN', 'DG1', ['tổng lực kéo của các neo', 'total rod tension']), given('r_{t}', ru, 'kN'), ...raised('T', Tt, k), ...raised('r', ru, k)] })
  }
  const Vu = k * V0; const leadV = [given('V', V0, 'kN'), ...raised('V', V0, k)]
  if (V0 > 0 && lugged) {
    const { lug } = i; const he = Math.min(lug.h, 2 * lug.t); const Ae = lug.b * he; const Pu = k * C; const br = C >= 0 ? Math.min(2, 1 + 4 * Pu / (p.N * p.B * conc.fc)) : Math.max(0, 1 + Pu / (2 * nb * r.Ase * r.futa)); const Vbr = 1.7 * conc.fc * Ae * br
    aci.check('lugBearing', 'shear', limit(['Bê tông ép mặt lên chốt chịu cắt', 'Concrete bearing on the shear lug'], Vbr, 0.65, 'kN', 'ACI 318-19 17.11.2', [step('A_{ef,sl}', 'b_{sl}·min(h_{sl}; 2t_{sl})', '[b] · min([h] ; 2 · [t])', { b: lug.b, h: lug.h, t: lug.t }, Ae, 'mm²', 'ACI 318-19 17.11.2.1.1'), C >= 0 ? step('ψ_{brg,sl}', "1 + 4P_{u}/(A_{bp}f'_{c}) ≤ 2", 'min(2 ; 1 + 4 · [P] / ([N] · [B] · [fc]))', { P: Pu, N: p.N, B: p.B, fc: conc.fc }, br, '', 'ACI 318-19 17.11.2.2') : step('ψ_{brg,sl}', '1 + P_{u}/(nN_{sa})', 'max(0 ; 1 + [P] / ([n] · [A] · [f]))', { P: Pu, n: 2 * nb, A: r.Ase, f: r.futa }, br, '', 'ACI 318-19 17.11.2.2'), step('V_{brg,sl}', "1.7f'_{c}A_{ef,sl}ψ_{brg,sl}", '1.7 · [fc] · [A] · [k]', { fc: conc.fc, A: Ae, k: br }, Vbr, 'kN', 'ACI 318-19 Eq. 17.11.2.1')]), Vu, leadV)
    const c1 = (conc.N - lug.t) / 2; const side = Math.min(1.5 * c1, (conc.B - lug.b) / 2); const deep = Math.min(he + 1.5 * c1, conc.h); const Av = deep * (lug.b + 2 * side) - Ae; const Ao = 4.5 * c1 * c1; const Vb = 3.7 * Math.sqrt(conc.fc) * c1 ** 1.5; const c2 = (conc.B - lug.b) / 2; const ed = c2 >= 1.5 * c1 ? 1 : 0.7 + 0.3 * c2 / (1.5 * c1); const th = Math.max(1, Math.sqrt(1.5 * c1 / conc.h)); const cr = conc.cracked ? 1 : 1.4; const Rn = Av / Ao * ed * th * cr * Vb
    aci.check('lugBreakout', 'shear', limit(['Bê tông vỡ do chốt chịu cắt', 'Concrete breakout at the shear lug'], Rn, 0.65, 'kN', 'ACI 318-19 17.11.3', [given('c_{a1}', c1, 'mm', 'ACI 318-19 17.11.3'), step('A_{Vc}', '', '[a] · ([b] + 2 · [s]) − [Ae]', { a: deep, b: lug.b, s: side, Ae }, Av, 'mm²', 'ACI 318-19 17.11.3.1.1'), step('A_{Vco}', '4.5c_{a1}^{2}', '4.5 · [c]^{2}', { c: c1 }, Ao, 'mm²', 'ACI 318-19 Eq. 17.7.2.1.3'), step('V_{b}', "3.7√f'_{c}·c_{a1}^{1.5}", '3.7 · √([fc]) · [c]^{1.5}', { fc: conc.fc, c: c1 }, Vb, 'kN', 'ACI 318-19 Eq. 17.7.2.2.1b'), given('ψ_{ed,V}', ed, '', 'ACI 318-19 17.7.2.4'), given('ψ_{c,V}', cr, '', 'ACI 318-19 17.7.2.5'), given('ψ_{h,V}', th, '', 'ACI 318-19 17.7.2.6'), step('V_{cb,sl}', '(A_{Vc}/A_{Vco})ψ_{ed,V}ψ_{c,V}ψ_{h,V}V_{b}', '[A] / [Ao] · [a] · [b] · [c] · [V]', { A: Av, Ao, a: ed, b: cr, c: th, V: Vb }, Rn, 'kN', 'ACI 318-19 17.11.3')]), Vu, leadV)
    // Steel of the lug
    const lugM = [step('M_{sl}', 'V(t_{g} + h_{sl}/2)', '[V] · ([g] + [h] / 2)', { V: V0, g: conc.grout, h: lug.h }, Ml, 'kN·m', 'DG1 4.3.3')]
    const sy = P.shearYield({ Agv: lug.b * lug.t, Fy: lug.Fy }, ['Chốt: chảy dẻo do cắt', 'Shear lug: shear yielding']); const my = P.plateFlexure({ t: lug.b, d: lug.t, Fy: lug.Fy }, ['Chốt: chảy dẻo do uốn', 'Shear lug: flexural yielding'])
    ctx.check('lugShear', 'shear', sy, V0); ctx.check('lugRupture', 'shear', P.shearRupture({ Anv: lug.b * lug.t, Fu: lug.Fu }, ['Chốt: phá hoại do cắt', 'Shear lug: shear rupture']), V0); ctx.check('lugFlexure', 'shear', my, Ml, lugM)
    const a = ctx.available(my.Rn, my.phi); const b = ctx.available(sy.Rn, sy.phi); const u = Ml / a + (V0 / b) ** 4
    ctx.interaction('lugInteraction', 'shear', ['Chốt: uốn và cắt đồng thời', 'Shear lug: flexure with shear'], u, [step(['Tỉ số', 'Ratio'], 'M_{r}/M_{c} + (V_{r}/V_{c})^{4}', '[M] / [a] + ([V] / [b])^{4}', { M: Ml, a, V: V0, b }, u, '', 'DG1 Example 4.7-5')], 'AISC Manual Part 9')
    const wa = lug.t + 2 * lug.w / 3; const rv = V0 / (2 * lug.b); const rm = Ml / (wa * lug.b); const unit = W.filletUnit({ w: lug.w, Fexx: i.weld.Fexx })
    ctx.check('lugWeld', 'shear', { ...limit(['Hàn chốt vào bản đế, hai phía, trên đơn vị chiều dài', 'Lug to base plate fillets, both sides, per unit length'], 1.5 * unit.Rn, 0.75, 'N/mm', 'J2.4', [...unit.steps, step('1.5r_{n}', '', '1.5 · [r]', { r: unit.Rn }, 1.5 * unit.Rn, 'N/mm', 'Eq. J2-5')]) }, Math.hypot(rv, rm), [...lugM, step('r', '√((V/2b_{sl})^{2} + (M_{sl}/ab_{sl})^{2})', '√(([V] / (2 · [b]))^{2} + ([M] / (([t] + 2 · [w] / 3) · [b]))^{2})', { V: V0, b: lug.b, M: Ml, t: lug.t, w: lug.w }, Math.hypot(rv, rm), 'N/mm', 'DG1 Example 4.7-5')])
    W.filletRules(ctx, 'lugWeld', ['Hàn chốt', 'Shear lug weld'], { w: lug.w, thinner: Math.min(lug.t, p.t) })
    const near = p.N / 2 - z.Y / 2; const Mb = Ml * Math.max(f, near) / (f + near)
    ctx.check('lugPlate', 'shear', P.plateFlexure({ t: lug.b, d: p.t, Fy: p.Fy }, ['Bản đế uốn cục bộ tại chốt', 'Base plate local bending at the lug']), Mb, [...lugM, step('M', 'M_{sl}·max(f; N/2 − Y/2)/(f + N/2 − Y/2)', '[M] · max([f] ; [r]) / ([f] + [r])', { M: Ml, f, r: near }, Mb, 'kN·m', 'DG1 Example 4.7-5')])
    ctx.rule('lugThickness', ['Bản đế không mỏng hơn chốt', 'Base plate at least as thick as the lug'], p.t, lug.t, 'min', 'DG1 Example 4.7-5'); ctx.rule('lugDepth', ['h_{ef} ≥ 2,5h_{sl}', 'h_{ef} ≥ 2.5h_{sl}'], g.hef, 2.5 * lug.h, 'min', 'ACI 318-19 17.11.1.1.8'); ctx.rule('lugSpacing', ['h_{ef} ≥ 2,5c_{sl}', 'h_{ef} ≥ 2.5c_{sl}'], g.hef, 2.5 * f, 'min', 'ACI 318-19 17.11.1.1.8')
    ctx.note('Toàn bộ lực cắt truyền qua chốt; không cộng lực ma sát và lực cắt của neo. Bản đế cần lỗ thoát vữa ít nhất 25 mm ở mỗi cạnh dài của chốt (ACI 318-19 17.11.1.2).', 'The lug takes the whole shear; friction and rod shear are not added. The base plate needs an inspection hole of at least 25 mm along each long side of the lug (ACI 318-19 17.11.1.2).')
  } else if (V0 > 0 && i.shear === 'FRICTION') {
    const Ac = p.B * (z.Y || 0); const Cc = Math.max(0, k * (C + T)); const fr = Math.min(0.65 * 0.4 * Cc, 0.75 * Math.min(0.2 * conc.fc, 5.5) * Ac)
    aci.checks.push({ id: 'friction', group: 'shear', label: ['Ma sát giữa bản đế và bê tông', 'Friction between base plate and concrete'], demand: Vu, capacity: fr, unit: 'kN', ratio: fr > 0 ? Vu / fr : 99, status: Vu <= fr ? 'PASS' : 'FAIL', clause: 'DG1 Eq. 4-30', steps: [...leadV, given('C', Cc, 'kN', 'DG1', ['hợp lực ép dưới bản đế', 'compression under the base plate']), step('φV_{n}', "min(0.65μC; 0.75·min(0.2f'_{c}; 5.5)A_{c})", 'min(0.65 · 0.4 · [C] ; 0.75 · min(0.2 · [fc] ; 5.5) · [A])', { C: Cc, fc: conc.fc, A: Ac }, fr, 'kN', 'DG1 Eq. 4-30')] })
    ctx.note('Ma sát dùng μ = 0,4 với lực nén nhỏ nhất đi cùng lực cắt. Không dùng ma sát cho lực động đất nếu tiêu chuẩn không cho phép (ASCE 7 Chương 13, 15).', 'Friction uses μ = 0.4 and must be paired with the least compression acting together with the shear. Do not use friction for seismic shear where the code does not allow it (ASCE 7 Chapters 13 and 15).')
  } else if (V0 > 0) {
    const rows = Number(i.shearRows); const nv = rows * nb; const v = V0 / nv; const lever = i.washer > 0 ? (p.t + i.washer / 2) / 2 : 0; const Mr = v * lever; const Z = r.d ** 3 / 6; const fv2 = v / r.Ab
    const Fn = ctx.available(r.Fnt, 0.75); const Fv = ctx.available(r.Fnv, 0.75); const tension = T > 0 ? ru : 0; const ft = tension / r.Ab + Mr / Z; const u = Math.sqrt((ft / Fn) ** 2 + (fv2 / Fv) ** 2)
    ctx.check('rodShear', 'anchor', limit(['Thân neo chịu cắt (AISC), một neo', 'Rod shear (AISC), one rod'], r.Fnv * r.Ab, 0.75, 'kN', 'J3.6', [step('R_{n}', 'F_{nv}A_{b}', '[F] · [A]', { F: r.Fnv, A: r.Ab }, r.Fnv * r.Ab, 'kN', 'Eq. J3-1')]), v, [step('V_{i}', 'V/n', '[V] / [n]', { V: V0, n: nv }, v, 'kN')])
    ctx.interaction('rodCombined', 'anchor', ['Thân neo: kéo, uốn và cắt đồng thời', 'Rod: tension, bending and shear'], u, [step('M_{r}', 'V_{i}·(t_{p} + t_{w}/2)/2', '[V] · [e]', { V: v, e: lever }, Mr, 'kN·m', 'DG1 4.3.3'), step('f_{t}', 'r_{t}/A_{b} + 6M_{r}/d^{3}', '[r] / [A] + 6 · [M] / [d]^{3}', { r: tension, A: r.Ab, M: Mr, d: r.d }, ft, 'MPa', 'DG1 Eq. 4-28'), step('f_{v}', 'V_{i}/A_{b}', '[V] / [A]', { V: v, A: r.Ab }, fv2, 'MPa', 'DG1 Eq. 4-27'), given('F_{t}', Fn, 'MPa', 'Table J3.2', ctx.lrfd ? '0.75F_{nt}' : 'F_{nt}/2.00'), given('F_{v}', Fv, 'MPa', 'Table J3.2', ctx.lrfd ? '0.75F_{nv}' : 'F_{nv}/2.00'), step(['Tỉ số', 'Ratio'], '√((f_{t}/F_{t})^{2} + (f_{v}/F_{v})^{2})', '√(([a] / [b])^{2} + ([c] / [d])^{2})', { a: ft, b: Fn, c: fv2, d: Fv }, u, '', 'Eq. C-J3-4a')], 'J3.7')
    vRatio = anchorShear(aci, { r, x: rows === 2 ? { a: cx, n: 2, s: 2 * f, b: cx } : { a: cx, n: 1, s: 0, b: conc.N - cx }, y, hef: g.hef, conc, V: Vu, lead: leadV })
    ctx.note('Neo chịu cắt cần vòng đệm bản có lỗ tiêu chuẩn hàn vào bản đế, để các neo cùng làm việc khi lỗ bản đế lớn hơn neo (DG1 4.3.3).', 'Rods in shear need plate washers with standard holes welded to the base plate, so that they act together in the oversized holes (DG1 4.3.3).')
    if (!i.washer) ctx.note('Chưa kể mô men uốn thân neo do vòng đệm bản (chiều dày vòng đệm nhập 0).', 'Rod bending from the plate washers is not included (washer thickness entered as 0).')
  }
  A.anchorInteraction(aci, 'anchor', nRatio(), vRatio()); join()
  // Detailing
  ctx.rule('rodSpacing', ['Khoảng cách neo ≥ 4d_{a}', 'Rod spacing ≥ 4d_{a}'], Math.min(nb > 1 ? s : Infinity, 2 * f), 4 * r.d, 'min', 'ACI 318-19 17.9.2'); ctx.rule('rodEdge', ['Neo đến mép bản đế ≥ 1,5d_{a}', 'Rod to plate edge ≥ 1.5d_{a}'], Math.min(p.edge, (p.B - (nb - 1) * s) / 2), 1.5 * r.d, 'min', 'DG1 4.5')
  ctx.rule('embed', ['h_{ef} nhỏ hơn chiều cao bệ', 'h_{ef} within the pedestal depth'], g.hef, conc.h - 50, 'max', ''); ctx.rule('rodCount', ['Ít nhất 4 neo', 'At least four rods'], 2 * nb, 4, 'min', 'DG1 4.2', '')
  ctx.note('Chưa kiểm tra: neo kháng chấn (ACI 318-19 17.10), thép dọc và lực cắt của bệ, chẻ tách bê tông.', 'Not checked: seismic anchorage (ACI 318-19 17.10), pedestal reinforcement and shear, concrete splitting.')
  return { Y: z.Y, T, kind: z.kind, fp: z.fp }
}

function baseFigure(i, r, vi, lugged) {
  const f = F.canvas(760, 390); const { column: c, plate: p, conc } = i; const k = fit(Math.min(conc.N, p.N * 1.7), 700, 360, 330); const hef = Math.min(i.rod.hef, 420 / k * 0.45); const v = f.view(215, 120, k); const w = Math.min(conc.N, p.N * 1.7) / 2; const e = p.N / 2 - p.edge; const y1 = p.t + conc.grout; const hss = c.shape === 'HSS'
  v.rect(-w, y1, 2 * w, 250 / k - y1, F.CONCRETE); v.rect(-p.N / 2, p.t, p.N, conc.grout, '#f3efe4'); v.rect(-c.d / 2, -95 / k, c.d, 95 / k, F.LIGHT); const tf = hss ? c.tw : c.tf; v.rect(-c.d / 2, -95 / k, tf, 95 / k); v.rect(c.d / 2 - tf, -95 / k, tf, 95 / k); v.rect(-p.N / 2, 0, p.N, p.t, F.PLATE)
  for (const s of [-1, 1]) { v.line(s * e, -28 / k, s * e, y1 + hef, F.BOLT, 3); v.line(s * e - 9 / k, y1 + hef, s * e + 9 / k, y1 + hef, F.BOLT, 4) }
  if (lugged) v.rect(-i.lug.t / 2, p.t, i.lug.t, conc.grout + i.lug.h, F.PLATE)
  v.text(e, y1 + hef + 16 / k, `hef = ${show(i.rod.hef)}`)
  const K = fit(Math.min(conc.N, p.N * 1.4), Math.min(conc.B, p.B * 1.4), 290, 290); const q = f.view(585, 175, K); const a = Math.min(conc.N, p.N * 1.4) / 2; const b = Math.min(conc.B, p.B * 1.4) / 2
  q.rect(-a, -b, 2 * a, 2 * b, F.CONCRETE); q.rect(-p.N / 2, -p.B / 2, p.N, p.B, F.LIGHT)
  if (r?.geometry?.Y > 0) q.rect(p.N / 2 - Math.min(p.N, r.geometry.Y), -p.B / 2, Math.min(p.N, r.geometry.Y), p.B, '#d9c9a8')
  q.rect(-c.d / 2, -c.bf / 2, tf, c.bf); q.rect(c.d / 2 - tf, -c.bf / 2, tf, c.bf)
  if (hss) for (const y of [-c.bf / 2, c.bf / 2 - c.tw]) q.rect(-c.d / 2, y, c.d, c.tw); else q.rect(-c.d / 2, -c.tw / 2, c.d, c.tw)
  for (const s of [-1, 1]) for (let n = 0; n < p.rods; n++) q.bolt(s * e, (n - (p.rods - 1) / 2) * p.s, i.rod.d)
  if (lugged) q.rect(-i.lug.t / 2, -i.lug.b / 2, i.lug.t, i.lug.b, F.PLATE)
  f.text(585, 345, `${show(p.N)} × ${show(p.B)} × ${show(p.t)}, ${2 * p.rods} M${i.rod.d}`); f.text(585, 362, vi ? 'Mặt bằng (phần tô: vùng ép mặt)' : 'Plan (shaded: bearing area)'); f.text(215, 385, vi ? 'Mặt đứng' : 'Elevation')
  return f
}
const columnBase = [pick('column.shape', 'Tiết diện cột', 'Column shape', 'I', [['I', 'I, H', 'I, H'], ['HSS', 'Hộp chữ nhật (HSS)', 'Rectangular HSS']]), num('column.d', 'Chiều cao d', 'Depth d', 300), num('column.bf', 'Bề rộng b_{f}', 'Width b_{f}', 300), num('column.tf', 'Dày cánh t_{f}', 'Flange thickness t_{f}', 15, { show: f => f.column.shape === 'I' }), num('column.tw', 'Dày bụng (thành) t_{w}', 'Web (wall) thickness t_{w}', 10), num('column.Fy', 'F_{y} (MPa)', 'F_{y} (MPa)', 345)]
const plateBase = v => [num('plate.N', 'Chiều dài N (theo phương uốn)', 'Length N (bending direction)', v.N), num('plate.B', 'Bề rộng B', 'Width B', v.B), num('plate.t', 'Dày t_{p}', 'Thickness t_{p}', v.t), ...F.steelFields('plate').slice(0, 1), num('plate.rods', 'Số neo mỗi hàng (hai hàng)', 'Rods per row (two rows)', 2, { integer: true, min: 1, max: 8 }), num('plate.s', 'Khoảng cách neo trong hàng', 'Rod spacing in a row', v.s), num('plate.edge', 'Từ tâm neo đến mép bản theo phương N', 'Rod centre to plate edge along N', v.edge ?? 60), F.weldField('plate.wf', 'Chân hàn cánh cột', 'Column flange fillet', 10), F.weldField('plate.w', 'Chân hàn bụng cột, hai phía', 'Column web fillet, both sides', 8), F.fexx()]
const shearFields = [pick('shear', 'Truyền lực cắt', 'Shear transfer', 'RODS', [['RODS', 'Neo chịu cắt', 'Anchor rods'], ['FRICTION', 'Ma sát', 'Friction']]), pick('shearRows', 'Số hàng neo chịu cắt', 'Rod rows in shear', '2', [['1', 'Một hàng sát mép', 'One row, next to the edge'], ['2', 'Hai hàng', 'Two rows']], { show: f => f.shear === 'RODS' }), zero('washer', 'Vòng đệm bản hàn: chiều dày', 'Welded plate washer thickness', 10, { show: f => f.shear === 'RODS' })]
const errors = i => [...(i.plate.N / 2 - i.plate.edge <= 0 ? ['plate.edge'] : []), ...((i.plate.rods - 1) * i.plate.s >= i.plate.B ? ['plate.s'] : []), ...(i.plate.N < i.column.d ? ['plate.N'] : []), ...(i.plate.B < i.column.bf ? ['plate.B'] : []), ...(i.conc.N < i.plate.N ? ['conc.N'] : []), ...(i.conc.B < i.plate.B ? ['conc.B'] : [])]
const basis = ['AISC Design Guide 1, ấn bản 3 (2024), ký hiệu DG1; AISC 360-10 J2, J3, J4, J8; phần neo trong bê tông theo ACI 318-19 Chương 17 như DG1 trình bày.', 'AISC Design Guide 1, 3rd edition (2024), cited as DG1; AISC 360-10 J2, J3, J4 and J8; anchorage to concrete by ACI 318-19 Chapter 17 as presented in DG1.']
const makeBase = ({ id, title, scope, v, loads, cases, lugged = false, conc }) => ({
  id, title, scope, basis, loads, cases,
  sections: [{ title: ['Cột', 'Column'], fields: columnBase }, { title: ['Bản đế', 'Base plate'], fields: plateBase(v) }, { title: ['Bu lông neo', 'Anchor rods'], fields: [...rodFields(false, lugged ? 500 : 450), ...(lugged ? [] : shearFields), factorField] }, ...(lugged ? [{ title: ['Chốt chịu cắt', 'Shear lug'], fields: [num('lug.b', 'Bề rộng b_{sl}', 'Width b_{sl}', 250), num('lug.h', 'Chiều sâu trong bê tông h_{sl}', 'Depth in the concrete h_{sl}', 80), num('lug.t', 'Dày t_{sl}', 'Thickness t_{sl}', 40), F.weldField('lug.w', 'Chân hàn, hai phía', 'Fillet leg, both sides', 14), ...F.steelFields('lug')] }] : []), { title: ['Bê tông', 'Concrete'], fields: concrete(conc) }],
  geometryErrors: errors, run: (ctx, i, load) => runBase(ctx, i, load, lugged), figure: (i, r, vi) => baseFigure(i, r, vi, lugged),
})
export const simpleBase = makeBase({ id: 'simple_base', title: ['Chân cột khớp', 'Simple column base'], scope: ['Bản đế chịu nén hoặc kéo đúng tâm và lực cắt theo phương N. Không gồm uốn, bản đế có sườn, neo khoan cấy.', 'Base plate under concentric compression or uplift and shear along N. Bending, stiffened base plates and post-installed anchors are not covered.'], v: { N: 420, B: 420, t: 30, s: 120, edge: 150 }, loads: [F.LOAD.N, F.LOAD.V], cases: [{ N: -1500, V: 30 }, { N: 120, V: 20 }] })
export const momentBase = makeBase({ id: 'moment_base', title: ['Chân cột chịu mô men', 'Moment column base'], scope: ['Bản đế chịu N, M và V theo phương N, hai hàng neo ngoài cánh cột. Ứng suất ép mặt phân bố đều. Không gồm uốn hai phương, bản đế có sườn, neo khoan cấy, kháng chấn.', 'Base plate under N, M and V along N with two rod rows outside the flanges. Uniform bearing stress. Biaxial bending, stiffened plates, post-installed anchors and seismic design are not covered.'], v: { N: 550, B: 500, t: 45, s: 300 }, loads: [F.LOAD.N, F.LOAD.M, F.LOAD.V], cases: [{ N: -600, M: 150, V: 30 }, { N: -100, M: 60, V: 30 }], conc: { N: 1300, B: 1300 } })
export const shearLug = makeBase({ id: 'shear_lug', lugged: true, title: ['Chân cột có chốt chịu cắt', 'Column base with shear lug'], scope: ['Bản đế chịu N, M và V; toàn bộ V truyền qua một chốt bản thép ở giữa bản đế. Mô men do lệch tâm của chốt được cộng vào bản đế và neo.', 'Base plate under N, M and V; the whole V passes through one plate lug at the centre of the base. The moment of the lug eccentricity is added to the base plate and rods.'], v: { N: 500, B: 450, t: 45, s: 300 }, loads: [F.LOAD.N, F.LOAD.V, F.LOAD.M], cases: [{ N: -600, V: 90 }], conc: { N: 1200, B: 1200 } })

const anchorGroup = hooked => ({
  id: hooked ? 'hooked_anchor' : 'headed_anchor', title: hooked ? ['Neo chữ L, J', 'Hooked cast-in anchors'] : ['Neo chôn sẵn có mũ', 'Headed cast-in anchors'],
  scope: hooked ? ['Nhóm neo L, J chôn sẵn chịu kéo, cắt và mô men. Móc thường không phát huy hết cường độ kéo của neo; DG1 khuyến nghị chỉ dùng cho chân cột chịu nén.', 'Cast-in L or J anchors in tension, shear and moment. A hook usually cannot develop the rod; DG1 recommends it only for bases in compression.'] : ['Nhóm neo chôn sẵn có đai ốc hoặc bản neo, chịu kéo N, cắt V theo phương x và mô men M trong mặt phẳng x. Bản thép coi là cứng.', 'Cast-in anchors with nuts or anchor plates under tension N, shear V along x and moment M in the x plane. The attachment is taken as rigid.'],
  basis: ['ACI 318-19 Chương 17 (dạng SI) như AISC Design Guide 1, ấn bản 3, trình bày. Hệ số φ khi không có cốt thép bổ sung.', 'ACI 318-19 Chapter 17 (SI form) as presented in AISC Design Guide 1, 3rd edition. φ factors without supplementary reinforcement.'],
  sections: [{ title: ['Neo', 'Anchors'], fields: [...rodFields(hooked), num('nx', 'Số hàng theo phương x (phương V)', 'Rows along x (direction of V)', 2, { integer: true, min: 1, max: 6 }), num('sx', 'Khoảng cách theo x', 'Spacing along x', 200, { show: f => f.nx > 1 }), num('ny', 'Số neo mỗi hàng theo y', 'Anchors per row along y', 2, { integer: true, min: 1, max: 6 }), num('sy', 'Khoảng cách theo y', 'Spacing along y', 200, { show: f => f.ny > 1 }), factorField] },
    { title: ['Bê tông', 'Concrete'], fields: [num('conc.fc', "f'_{c} (MPa)", "f'_{c} (MPa)", 25), num('cx1', 'Mép theo chiều V: hàng ngoài đến mép', 'Edge ahead of V: outer row to edge', 400), num('cx2', 'Mép phía sau', 'Edge behind', 400), num('cy1', 'Mép bên 1', 'Side edge 1', 400), num('cy2', 'Mép bên 2', 'Side edge 2', 400), ...concrete().slice(3)] }],
  loads: [F.LOAD.N, F.LOAD.V, F.LOAD.M], cases: [hooked ? { N: 60, V: 40 } : { N: 150, V: 30 }],
  geometryErrors: () => [],
  run(ctx, i, load) {
    const r = A.rod(i.rod); const { aci, k, join } = strengthLevel(ctx, i.factor); const n = i.nx * i.ny; const M = Math.abs(load.M); const xs = Array.from({ length: i.nx }, (_, q) => (q - (i.nx - 1) / 2) * i.sx); const I = i.ny * xs.reduce((a, x) => a + x * x, 0); const V = Math.abs(load.V)
    if (M > 0 && !I) { ctx.review('moment', 'anchor', ['Neo chịu mô men', 'Anchors in bending'], ['Cần ít nhất hai hàng neo theo phương x.', 'At least two rows along x are needed.']); return {} }
    const all = xs.map(x => load.N / n + (I ? M * x / I : 0)); const pulled = all.filter(t => t > 1e-9); let nr = () => 0; let vr = () => 0; const y = { a: i.cy1, n: i.ny, s: i.sy, b: i.cy2 }
    if (pulled.length) {
      const T = i.ny * pulled.reduce((a, b) => a + b, 0); const top = Math.max(...pulled); const m = pulled.length; const first = i.nx - m; const mean = xs.slice(first).reduce((a, x) => a + x, 0) / m; const e = Math.abs(i.ny * all.slice(first).reduce((a, t, q) => a + t * xs[first + q], 0) / T - mean)
      const x = { a: i.cx1, n: m, s: i.sx, b: i.cx2 + first * i.sx }
      nr = anchorTension(aci, { r, x, y, hef: i.rod.hef, conc: i.conc, T: k * T, Tmax: k * top, e, eh: hooked ? i.rod.eh : 0, lead: [step('r_{t}', 'N/n + M·x/Σx^{2}', '[N] / [n] + [M] · [x] / [I]', { N: load.N, n, M, x: Math.max(...xs), I: I || 1 }, top, 'kN'), given('T', T, 'kN', '', ['tổng lực kéo của nhóm', 'tension of the group']), ...raised('T', T, k)] })
    }
    if (V > 0) vr = anchorShear(aci, { r, x: { a: i.cx1, n: i.nx, s: i.sx, b: i.cx2 }, y, hef: i.rod.hef, conc: i.conc, V: k * V, lead: [given('V', V, 'kN'), ...raised('V', V, k)] })
    if (!aci.checks.length) aci.checks.push({ id: 'none', group: 'anchor', label: ['Neo không chịu kéo hoặc cắt', 'No tension or shear in the anchors'], demand: 0, capacity: 1, unit: '', ratio: 0, status: 'PASS', clause: '', steps: [] })
    A.anchorInteraction(aci, 'anchor', nr(), vr()); join()
    ctx.rule('spacing', ['Khoảng cách neo ≥ 4d_{a}', 'Anchor spacing ≥ 4d_{a}'], Math.min(i.nx > 1 ? i.sx : 1e4, i.ny > 1 ? i.sy : 1e4), 4 * r.d, 'min', 'ACI 318-19 17.9.2'); ctx.rule('embed', ['h_{ef} nhỏ hơn chiều cao cấu kiện', 'h_{ef} within the member depth'], i.rod.hef, i.conc.h - 50, 'max', '')
    if (hooked) { ctx.rule('hookMin', ['e_{h} ≥ 3d_{a}', 'e_{h} ≥ 3d_{a}'], i.rod.eh, 3 * r.d, 'min', 'ACI 318-19 17.6.3.2.2'); ctx.rule('hookMax', ['e_{h} ≤ 4,5d_{a}', 'e_{h} ≤ 4.5d_{a}'], i.rod.eh, 4.5 * r.d, 'max', 'ACI 318-19 17.6.3.2.2') }
    ctx.note('Trục trung hòa của mô men lấy qua trọng tâm nhóm neo. Chưa kiểm tra: động đất (ACI 318-19 17.10), chẻ tách, bản thép.', 'The neutral axis for the moment passes through the centroid of the group. Not checked: seismic design (ACI 318-19 17.10), splitting, the attachment plate.')
    return {}
  },
  figure(i, r, vi) {
    const f = F.canvas(760, 360); const Lx = i.cx1 + i.cx2 + (i.nx - 1) * i.sx; const Ly = i.cy1 + i.cy2 + (i.ny - 1) * i.sy; const k = fit(Lx, Ly, 330, 280); const v = f.view(40, 30, k)
    v.rect(0, 0, Lx, Ly, F.CONCRETE); for (let a = 0; a < i.nx; a++) for (let b = 0; b < i.ny; b++) v.bolt(Lx - i.cx1 - a * i.sx, i.cy1 + b * i.sy, i.rod.d)
    v.dimH(Ly + 6 / k, Lx - i.cx1, Lx, show(i.cx1)); f.text(40 + Lx * k / 2, 350, vi ? 'Mặt bằng, V hướng sang phải' : 'Plan, V acts to the right')
    const K = fit(500, i.conc.h, 230, 270); const q = f.view(610, 50, K); q.rect(-230, 0, 460, i.conc.h, F.CONCRETE); q.line(0, -30, 0, i.rod.hef, F.BOLT, 4); if (hooked) q.line(0, i.rod.hef, i.rod.eh + i.rod.d, i.rod.hef, F.BOLT, 4); else q.line(-i.rod.d, i.rod.hef, i.rod.d, i.rod.hef, F.BOLT, 6); q.dimV(150, 0, i.rod.hef, show(i.rod.hef)); f.text(610, 350, `M${i.rod.d}`)
    return f
  },
})
export const headedAnchor = anchorGroup(false)
export const hookedAnchor = anchorGroup(true)
