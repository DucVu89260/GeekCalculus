/**
 * Anchors to ACI 318-19 Chapter 17, compared with the original document; SI coefficients from its table of SI-metric equivalents.
 * All strengths are at strength level (φ of ACI 318); ASD forces have to be raised to strength level first.
 */
import { given, limit, step } from './core.mjs'
import { isoClasses, live, rods } from '../../materials/library.mjs'

/** Cast-in rods of the material library: ASTM F1554 and other rod rows, and the ISO classes 4.6, 5.6 and 8.8. Rods with a product approval (ETA) belong to bonded anchors. */
const CLASSES = ['4.6', '5.6', '8.8']
export const RODS = live(() => Object.fromEntries([...rods.filter(r => !r.standard.startsWith('ETA')).map(r => [r.code.startsWith('rod_f1554_') ? r.code.slice(4).toUpperCase() : r.code, { name: r.grade ?? r.en, fy: r.fy, fu: r.fu }]),
  ...CLASSES.flatMap(k => { const c = isoClasses.find(q => q.key === k); return c ? [[k, { name: k, fy: c.fy, fu: c.fu }]] : [] })]))
export const ROD_DIAMETERS = [16, 20, 22, 24, 27, 30, 36, 42, 48, 56, 64]
const PITCH = { 16: 2, 20: 2.5, 22: 2.5, 24: 3, 27: 3, 30: 3.5, 36: 4, 42: 4.5, 48: 5, 56: 5.5, 64: 6 }
/** Width across flats of a heavy hexagon nut. */
export const FLATS = { 16: 24, 20: 30, 22: 34, 24: 36, 27: 41, 30: 46, 36: 55, 42: 65, 48: 75, 56: 85, 64: 95 }
/** Rod of a form: { d, grade, threads, plate } where plate is the side of a square bearing plate at the end (0: hexagon nut). */
export function rod(g) {
  const [Fy, Fu] = g.Fu ? [g.Fy, g.Fu] : [RODS[g.grade].fy, RODS[g.grade].fu]
  const Ab = Math.PI * g.d ** 2 / 4; const Ase = g.Ase ?? Math.PI / 4 * (g.d - 0.9382 * PITCH[g.d]) ** 2
  return { d: g.d, Fy, Fu, futa: Math.min(Fu, 1.9 * Fy, 860), Ab, Ase, Abrg: g.Abrg ?? (g.plate > 0 ? g.plate ** 2 : 0.866 * FLATS[g.d] ** 2) - Ab, Fnt: 0.75 * Fu, Fnv: (g.threads === 'X' ? 0.563 : 0.45) * Fu }
}
const three = (values, bound) => values.filter(v => v < bound - 1e-9).length >= 3
/** Projected length along one axis: edges on both sides and n anchors at spacing s. */
export const reach = (a, n, s, b, h) => Math.min(a, 1.5 * h) + (n - 1) * Math.min(s, 3 * h) + Math.min(b, 1.5 * h)

/** Largest f'_c of Chapter 17 for cast-in anchors, 10 000 psi (17.3.1), and k_cp of 17.7.3.1 with its limit of 2.5 in. */
export const CAST_FC = 68.9
export const kcpOf = hef => (hef < 63.5 ? 1 : 2)
/**
 * Anchors act as a group only below the critical spacing of Table 17.5.1.3.1. A line at or beyond it is cut into single
 * rows, and the row with the nearest edge stands for all of them. nx, ny: number of parts along each axis.
 */
export function separate(x, y, limit) {
  const cut = q => (q.n > 1 && q.s >= limit - 1e-9 ? { a: Math.min(q.a, q.b), n: 1, s: 0, b: Math.max(q.a, q.b) + (q.n - 1) * q.s } : null)
  const p = cut(x); const q = cut(y); return { x: p ?? x, y: q ?? y, nx: p ? x.n : 1, ny: q ? y.n : 1, parts: (p ? x.n : 1) * (q ? y.n : 1) }
}

/** Breakout in tension, 17.6.2. x and y: { a, n, s, b } = edge, anchors, spacing, opposite edge. hooked: L or J bolt, outside Eq. 17.6.2.2.3. post = { kc, psi, cac, phi } for a post-installed anchor. */
export function breakoutTension({ x, y, hef, fc, cracked = true, e = 0, post = null, hooked = false, phi = null }, label = ['Bê tông vỡ chóp do kéo', 'Concrete breakout in tension']) {
  const edges = [x.a, x.b, y.a, y.b]; const steps = []
  let h = hef
  if (three(edges, 1.5 * hef)) {
    const far = Math.max(...edges.filter(v => v < 1.5 * hef)); const s = Math.max(x.n > 1 ? x.s : 0, y.n > 1 ? y.s : 0)
    h = Math.min(hef, Math.max(far / 1.5, s / 3)); steps.push(step("h'_{ef}", 'max(c_{a,max}/1.5; s/3)', 'min([h] ; max([c] / 1.5 ; [s] / 3))', { h: hef, c: far, s }, h, 'mm', 'ACI 318-19 17.6.2.1.2'))
  }
  const Lx = reach(x.a, x.n, x.s, x.b, h); const Ly = reach(y.a, y.n, y.s, y.b, h); const n = x.n * y.n
  const Ao = 9 * h * h; const A = Math.min(n * Ao, Lx * Ly); const c = Math.min(...edges)
  const big = !post && !hooked && h >= 280 && h <= 635; const kc = post?.kc ?? 10
  const Nb = big ? Math.max(10 * Math.sqrt(fc) * h ** 1.5, 3.9 * Math.sqrt(fc) * h ** (5 / 3)) : kc * Math.sqrt(fc) * h ** 1.5
  const ec = 1 / (1 + e / (1.5 * h)); const ed = c >= 1.5 * h ? 1 : 0.7 + 0.3 * c / (1.5 * h); const cr = cracked ? 1 : post?.psi ?? 1.25
  // Splitting, 17.6.2.6: post-installed anchors in uncracked concrete closer to an edge than the critical distance. The actual h_ef is used, not h'_ef.
  const cp = post && !cracked && post.cac > 0 && c < post.cac ? Math.min(1, Math.max(c / post.cac, 1.5 * hef / post.cac)) : 1
  const Rn = A / Ao * ec * ed * cr * cp * Nb; const sym = n > 1 ? 'N_{cbg}' : 'N_{cb}'; const ex = n > 1 ? 'ψ_{ec,N}' : ''; const eq = `ACI 318-19 Eq. 17.6.2.1${n > 1 ? 'b' : 'a'}`
  steps.push(step('A_{Nc}', 'L_{x}L_{y} ≤ nA_{Nco}', 'min([x] · [y] ; [n] · 9 · [h]^{2})', { x: Lx, y: Ly, n, h }, A, 'mm²', 'ACI 318-19 17.6.2.1'), step('A_{Nco}', '9h_{ef}^{2}', '9 · [h]^{2}', { h }, Ao, 'mm²', 'ACI 318-19 Eq. 17.6.2.1.4'),
    big ? step('N_{b}', "max(10√f'_{c}·h_{ef}^{1.5}; 3.9√f'_{c}·h_{ef}^{5/3})", 'max(10 · √([fc]) · [h]^{1.5} ; 3.9 · √([fc]) · [h]^{5 / 3})', { fc, h }, Nb, 'kN', 'ACI 318-19 Eq. 17.6.2.2.1, 17.6.2.2.3') : post ? step('N_{b}', "k_{c}√f'_{c}·h_{ef}^{1.5}", '[k] · √([fc]) · [h]^{1.5}', { k: kc, fc, h }, Nb, 'kN', 'ACI 318-19 Eq. 17.6.2.2.1') : step('N_{b}', "10√f'_{c}·h_{ef}^{1.5}", '10 · √([fc]) · [h]^{1.5}', { fc, h }, Nb, 'kN', 'ACI 318-19 Eq. 17.6.2.2.1'),
    step('ψ_{ec,N}', "1/(1 + e'_{N}/1.5h_{ef})", '1 / (1 + [e] / (1.5 · [h]))', { e, h }, ec, '', 'ACI 318-19 17.6.2.3'), step('ψ_{ed,N}', '0.7 + 0.3c_{a,min}/1.5h_{ef} ≤ 1', 'min(1 ; 0.7 + 0.3 · [c] / (1.5 · [h]))', { c, h }, ed, '', 'ACI 318-19 17.6.2.4'), given('ψ_{c,N}', cr, '', 'ACI 318-19 17.6.2.5'),
    ...(post ? [post.cac > 0 && !cracked ? step('ψ_{cp,N}', 'max(c_{a,min}/c_{ac}; 1.5h_{ef}/c_{ac}) ≤ 1', 'min(1 ; max([c] / [cac] ; 1.5 · [h] / [cac]))', { c, cac: post.cac, h: hef }, cp, '', 'ACI 318-19 17.6.2.6') : given('ψ_{cp,N}', cp, '', 'ACI 318-19 17.6.2.6'),
      step(sym, `(A_{Nc}/A_{Nco})${ex}ψ_{ed,N}ψ_{c,N}ψ_{cp,N}N_{b}`, '[A] / [Ao] · [a] · [b] · [c] · [p] · [Nb]', { A, Ao, a: ec, b: ed, c: cr, p: cp, Nb }, Rn, 'kN', eq)]
      : [step(sym, `(A_{Nc}/A_{Nco})${ex}ψ_{ed,N}ψ_{c,N}N_{b}`, '[A] / [Ao] · [a] · [b] · [c] · [Nb]', { A, Ao, a: ec, b: ed, c: cr, Nb }, Rn, 'kN', eq)]))
  return limit(label, Rn, phi ?? post?.phi ?? 0.7, 'kN', 'ACI 318-19 17.6.2', steps)
}
/** Pullout of one headed or hooked anchor, 17.6.3. */
export function pullout({ r, fc, cracked = true, eh = 0 }, label = ['Tuột neo, một bu lông', 'Pullout, one anchor']) {
  const k = cracked ? 1 : 1.4
  if (eh) { const e = Math.min(eh, 4.5 * r.d); const Rn = k * 0.9 * fc * e * r.d; return limit(label, Rn, 0.7, 'kN', 'ACI 318-19 17.6.3', [step('N_{pn}', "ψ_{c,P}·0.9f'_{c}e_{h}d_{a}", '[k] · 0.9 · [fc] · min([e] ; 4.5 · [d]) · [d]', { k, fc, e: eh, d: r.d }, Rn, 'kN', 'ACI 318-19 Eq. 17.6.3.2.2b')]) }
  const Rn = k * 8 * r.Abrg * fc
  return limit(label, Rn, 0.7, 'kN', 'ACI 318-19 17.6.3', [given('A_{brg}', r.Abrg, 'mm²', 'DG1 4.3.2'), step('N_{pn}', "ψ_{c,P}·8A_{brg}f'_{c}", '[k] · 8 · [A] · [fc]', { k, A: r.Abrg, fc }, Rn, 'kN', 'ACI 318-19 Eq. 17.6.3.2.2a')])
}
/** Side-face blowout of n anchors along an edge at ca1, 17.6.4. Returns null where it does not apply. At s ≥ 6c_a1 the anchors act singly: `one` is true and the strength is that of the corner anchor. */
export function blowout({ r, fc, hef, ca1, n = 1, s = 0, ca2 = Infinity }, label = ['Bê tông vỡ mặt bên cạnh đầu neo', 'Side-face blowout']) {
  if (hef <= 2.5 * ca1) return null
  const single = 13 * ca1 * Math.sqrt(r.Abrg) * Math.sqrt(fc); const span = (n - 1) * s; const one = n === 1 || s >= 6 * ca1
  const k = !one ? 1 + span / (6 * ca1) : ca2 < 3 * ca1 ? (1 + Math.max(1, ca2 / ca1)) / 4 : 1; const at = `ACI 318-19 ${one ? '17.6.4.1.1' : 'Eq. 17.6.4.2'}`
  return { one, ...limit(label, k * single, 0.7, 'kN', 'ACI 318-19 17.6.4', [step('N_{sb}', "13c_{a1}√A_{brg}·√f'_{c}", '13 · [c] · √([A]) · √([fc])', { c: ca1, A: r.Abrg, fc }, single, 'kN', 'ACI 318-19 Eq. 17.6.4.1'), given('k', k, '', at, one ? ['hệ số góc của một neo', 'corner factor of one anchor'] : ['hệ số nhóm', 'group factor']), step(one ? 'N_{sb}' : 'N_{sbg}', 'k·N_{sb}', '[k] · [N]', { k, N: single }, k * single, 'kN', at)]) }
}
/** Breakout in shear towards the edge at ca1, 17.7.2. edgeBar: bar of No. 4 or larger between the anchors and the edge, Table 17.7.2.5.1. y: edges and anchors across the force; parallel: force along the edge. */
export function breakoutShear({ ca1, y, ha, r, hef, fc, cracked = true, parallel = false, le: bearing = null, phi = 0.7, edgeBar = false }, label = ['Bê tông vỡ do cắt', 'Concrete breakout in shear']) {
  const steps = []; let c1 = ca1
  if (Math.max(y.a, y.b) < 1.5 * ca1 && ha < 1.5 * ca1) { c1 = Math.min(ca1, Math.max(Math.max(y.a, y.b) / 1.5, ha / 1.5, y.n > 1 ? y.s / 3 : 0)); steps.push(step("c'_{a1}", 'min(c_{a1}; max(c_{a2}/1.5; h_{a}/1.5; s/3))', 'min([e] ; max([c] / 1.5 ; [h] / 1.5 ; [s] / 3))', { e: ca1, c: Math.max(y.a, y.b), h: ha, s: y.n > 1 ? y.s : 0 }, c1, 'mm', 'ACI 318-19 17.7.2.1.2')) }
  const wide = reach(y.a, y.n, y.s, y.b, c1); const Ao = 4.5 * c1 ** 2; const A = Math.min(y.n * Ao, wide * Math.min(1.5 * c1, ha))
  const le = Math.min(bearing ?? hef, 8 * r.d); const V1 = 0.6 * (le / r.d) ** 0.2 * Math.sqrt(r.d) * Math.sqrt(fc) * c1 ** 1.5; const V2 = 3.7 * Math.sqrt(fc) * c1 ** 1.5; const Vb = Math.min(V1, V2)
  const c2 = Math.min(y.a, y.b); const ed = parallel || c2 >= 1.5 * c1 ? 1 : 0.7 + 0.3 * c2 / (1.5 * c1); const th = Math.max(1, Math.sqrt(1.5 * c1 / ha)); const cr = !cracked ? 1.4 : edgeBar ? 1.2 : 1; const p = parallel ? 2 : 1
  const Rn = p * A / Ao * ed * cr * th * Vb
  steps.push(given('c_{a1}', c1, 'mm', 'ACI 318-19 17.7.2'), step('A_{Vc}', 'b_{Vc}·min(1.5c_{a1}; h_{a}) ≤ nA_{Vco}', 'min([n] · 4.5 · [c]^{2} ; [b] · min(1.5 · [c] ; [h]))', { n: y.n, c: c1, b: wide, h: ha }, A, 'mm²', 'ACI 318-19 17.7.2.1'), step('A_{Vco}', '4.5c_{a1}^{2}', '4.5 · [c]^{2}', { c: c1 }, Ao, 'mm²', 'ACI 318-19 Eq. 17.7.2.1.3'),
    step('V_{b}', "min(0.6(l_{e}/d_{a})^{0.2}√d_{a}; 3.7)√f'_{c}·c_{a1}^{1.5}", 'min(0.6 · ([l] / [d])^{0.2} · √([d]) ; 3.7) · √([fc]) · [c]^{1.5}', { l: le, d: r.d, fc, c: c1 }, Vb, 'kN', 'ACI 318-19 17.7.2.2'), given('ψ_{ed,V}', ed, '', 'ACI 318-19 17.7.2.4'), given('ψ_{c,V}', cr, '', 'ACI 318-19 17.7.2.5'), given('ψ_{h,V}', th, '', 'ACI 318-19 17.7.2.6'),
    step(y.n > 1 ? 'V_{cbg}' : 'V_{cb}', `${parallel ? '2·' : ''}(A_{Vc}/A_{Vco})ψ_{ed,V}ψ_{c,V}ψ_{h,V}V_{b}`, '[p] · [A] / [Ao] · [a] · [b] · [c] · [Vb]', { p, A, Ao, a: ed, b: cr, c: th, Vb }, Rn, 'kN', `ACI 318-19 Eq. 17.7.2.1${y.n > 1 ? 'b' : 'a'}${parallel ? ', 17.7.2.1(c)' : ''}`))
  return limit(label, Rn, phi, 'kN', 'ACI 318-19 17.7.2', steps)
}
/** Pryout, 17.7.3, from the breakout strength in tension of the anchors in shear. */
export const pryout = (Ncbg, hef, label = ['Bê tông bật ngược do cắt (pryout)', 'Concrete pryout'], kcp = null, n = 2) => { const k = kcp ?? kcpOf(hef); return limit(label, k * Ncbg, 0.7, 'kN', 'ACI 318-19 17.7.3', [n > 1 ? step('V_{cpg}', 'k_{cp}N_{cpg}', '[k] · [N]', { k, N: Ncbg }, k * Ncbg, 'kN', 'ACI 318-19 Eq. 17.7.3.1b') : step('V_{cp}', 'k_{cp}N_{cp}', '[k] · [N]', { k, N: Ncbg }, k * Ncbg, 'kN', 'ACI 318-19 Eq. 17.7.3.1a')]) }
export const steelTension = (r, label = ['Thân neo chịu kéo, một bu lông', 'Anchor steel in tension, one anchor'], phi = 0.75) => limit(label, r.Ase * r.futa, phi, 'kN', 'ACI 318-19 17.6.1', [step('N_{sa}', 'A_{se,N}f_{uta}', '[A] · [f]', { A: r.Ase, f: r.futa }, r.Ase * r.futa, 'kN', 'ACI 318-19 Eq. 17.6.1.2')])
export const steelShear = (r, grout, label = ['Thân neo chịu cắt, một bu lông', 'Anchor steel in shear, one anchor'], phi = 0.65) => { const g = grout ? 0.8 : 1; const Rn = g * 0.6 * r.Ase * r.futa; return limit(label, Rn, phi, 'kN', 'ACI 318-19 17.7.1', [step('V_{sa}', `${grout ? '0.80·' : ''}0.6A_{se,V}f_{uta}`, '[g] · 0.6 · [A] · [f]', { g, A: r.Ase, f: r.futa }, Rn, 'kN', 'ACI 318-19 Eq. 17.7.1.2b')]) }
/** Interaction of tension and shear, 17.8, from the largest ratios of each. */
export function anchorInteraction(ctx, group, N, V) {
  if (N <= 0.2 || V <= 0.2) { ctx.note('ACI 318-19 17.8: tỉ số kéo hoặc cắt không quá 0,2 thì không cần kiểm tra tương tác.', 'ACI 318-19 17.8: no interaction check is needed when the tension or shear ratio is at most 0.2.'); return }
  ctx.interaction('anchorInteraction', group, ['Neo: kéo và cắt đồng thời', 'Anchors: tension and shear interaction'], (N + V) / 1.2, [step('N_{u}/φN_{n}', '', '[N]', { N }, N), step('V_{u}/φV_{n}', '', '[V]', { V }, V), step(['Tỉ số', 'Ratio'], '(N_{u}/φN_{n} + V_{u}/φV_{n})/1.2', '([N] + [V]) / 1.2', { N, V }, (N + V) / 1.2, '', 'ACI 318-19 Eq. 17.8.3')], 'ACI 318-19 17.8')
}
