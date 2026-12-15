import { calculateSectionProperties, type GeometryDefinition } from '../section-properties/index'
import {
  availableStrength,
  factorNotation,
  type StrengthKey,
  type DesignMethod,
} from './aisc360-10-resistance'

export interface HssInput {
  profile: 'chs' | 'shs_rhs'
  method: DesignMethod
  fabrication: 'ERW' | 'SAW'
  diameter?: number
  width?: number
  height?: number
  tn: number
  fy: number
  fu?: number
  ae?: number // externally established D3 effective net area, not E7 area
  klx: number
  kly: number
  length?: number // actual member length for round HSS torsion
  lv?: number
  n: number // kN, tension positive
  mx: number
  my: number
  vx: number
  vy: number
  torque: number
}

function positive(x: unknown, key: string): number {
  if (typeof x !== 'number' || !Number.isFinite(x) || x <= 0) throw new RangeError(key + ' > 0')
  return x
}

const E = 200000 // MPa, AISC E3
const classify = (lambda: number, compact: number, limit: number) =>
  lambda <= compact ? 'compact' : lambda <= limit ? 'noncompact' : 'slender'

// E7-18 user note permits f = Fy instead of iterative Pn/Ae. Same width in F7-4.
function effectiveWidth(b: number, t: number, root: number) {
  return Math.min(b, 1.92 * t * root * (1 - (0.38 * root * t) / b))
}

export async function calculateHss(raw: HssInput) {
  const i = { ...raw }
  if (!['chs', 'shs_rhs'].includes(i.profile) || !['ERW', 'SAW'].includes(i.fabrication))
    throw new RangeError('CHS / RHS · ERW / SAW')
  for (const key of ['n', 'mx', 'my', 'vx', 'vy', 'torque'] as const) {
    if (!Number.isFinite(i[key])) throw new RangeError(key + ' · INPUT_REQUIRED')
  }
  const round = i.profile === 'chs'
  const t = positive(i.tn, 't_nom') * (i.fabrication === 'ERW' ? 0.93 : 1)
  const fy = positive(i.fy, 'Fy')
  const R = E / fy,
    root = Math.sqrt(R)
  const B = round ? positive(i.diameter, 'D') : positive(i.width, 'B')
  const H = round ? B : positive(i.height, 'H')
  if (Math.min(B, H) <= (round ? 2 : 3) * t) throw new RangeError(round ? 'D > 2t' : 'min(B,H) > 3t')
  const lv = round ? positive(i.lv, 'Lv') : 0
  const geometry: GeometryDefinition = round
    ? {
        type: 'circular_hollow' as const,
        geometry_variant: 'uniform_wall' as const,
        dimensions: { diameter: B, thickness: t },
      }
    : {
        type: 'rectangular_hollow' as const,
        geometry_variant: 'sharp_corner' as const,
        dimensions: { width: B, height: H, thickness: t },
      }
  const section = await calculateSectionProperties({
    profile_id: i.profile,
    geometry,
    units: 'mm',
    options: { include_plastic: true, include_advanced: true },
  })
  const { geometric, elastic, plastic } = section.properties
  const A = positive(geometric.area, 'Ag')
  const b = B - 3 * t,
    h = H - 3 * t // B4.1(d), unknown corner radius only
  const d = B / t
  const outside = round && d >= 0.45 * R
  const slender = round ? d > 0.11 * R : Math.max(b, h) / t > 1.4 * root
  const rows: Array<{
    id: string
    clause: string
    unit: string
    nominal: number | null
    available: number | null
    demand: number
    ratio: number | null
    factor: string
    status: string
  }> = []
  function blocked(id: string, clause: string, demand: number, unit: string, status = 'REVIEW_REQUIRED') {
    rows.push({ id, clause, unit, demand, status, nominal: null, available: null, ratio: null, factor: '—' })
    return null
  }
  function check(
    id: string,
    clause: string,
    key: StrengthKey | 'HSS_TORSION',
    nominal: number,
    demand: number,
    unit = 'kN',
  ) {
    // H3.1 has its own factor pair, not the I/H web shear exception.
    const f =
      key === 'HSS_TORSION'
        ? i.method === 'LRFD'
          ? { symbol: 'φ', value: 0.9 }
          : { symbol: 'Ω', value: 1.67 }
        : factorNotation(i.method, key)
    positive(nominal, id)
    const available = positive(
      key === 'HSS_TORSION'
        ? i.method === 'LRFD'
          ? nominal * f.value
          : nominal / f.value
        : availableStrength(nominal, i.method, key),
      id,
    )
    const ratio = demand / available
    if (!Number.isFinite(ratio)) throw new RangeError(id)
    rows.push({
      id,
      clause,
      nominal,
      available,
      demand,
      unit,
      ratio,
      factor: f.symbol + ' ' + f.value,
      status: ratio > 1 ? 'FAIL' : 'CALCULATED',
    })
    return available
  }
  const tension = Math.max(i.n, 0),
    compression = Math.max(-i.n, 0)
  const yieldCapacity = check('Pt', 'D2-1', 'TENSION_GROSS', (fy * A) / 1000, tension)
  if (i.ae !== undefined && positive(i.ae, 'Ae') > A) throw new RangeError('Ae ≤ Ag')
  if (i.fu !== undefined && positive(i.fu, 'Fu') < fy) throw new RangeError('Fu ≥ Fy')
  const rupture =
    i.ae === undefined || i.fu === undefined
      ? blocked('Pu', 'D2-2 · D3', tension, 'kN', 'INPUT_REQUIRED')
      : check('Pu', 'D2-2 · D3', 'TENSION_RUPTURE', (i.fu * i.ae) / 1000, tension)

  const kx = positive(i.klx, 'KLx') / positive(elastic.rx, 'rx')
  const ky = positive(i.kly, 'KLy') / positive(elastic.ry, 'ry')
  const Fe = (Math.PI ** 2 * E) / Math.max(kx, ky) ** 2
  const lost = (w: number) => (w / t > 1.4 * root ? w - effectiveWidth(w, t, root) : 0)
  // A reduction factor above unity from rounded E7-19 coefficients is capped conservatively.
  const Q = outside
    ? null
    : !slender
      ? 1
      : round
        ? Math.min(1, (0.038 * R) / d + 2 / 3)
        : (A - 2 * t * (lost(b) + lost(h))) / A
  const inelastic = Q !== null && (Q * fy) / Fe <= 2.25
  const Fcr = Q === null ? null : inelastic ? Q * fy * 0.658 ** ((Q * fy) / Fe) : 0.877 * Fe
  const pc =
    Fcr === null
      ? blocked('Pc', 'E7-19 · D/t ≥ 0.45E/Fy', compression, 'kN')
      : check(
          'Pc',
          (slender ? (round ? 'E7-19 · E7' : 'E7-18 · E7') : 'E3') + (inelastic ? '-2' : '-3'),
          'COMPRESSION',
          (Fcr * A) / 1000,
          compression,
        )

  function bend(
    axis: 'x' | 'y',
    width: number,
    depth: number,
    S: number,
    Z: number,
    I: number,
    demand: number,
  ) {
    const flange = round ? classify(d, 0.07 * R, 0.31 * R) : classify(width / t, 1.12 * root, 1.4 * root)
    const web = round ? null : classify(depth / t, 2.42 * root, 5.7 * root)
    const Mp = fy * Z
    let Mn = Mp,
      clause = round ? 'F8-1' : 'F7-1'
    let be: number | null = null,
      Se: number | null = null
    if (round) {
      if (flange === 'noncompact') {
        Mn = Math.min(Mp, ((0.021 * E) / d + fy) * S)
        clause += ' · F8-2'
      }
      if (flange === 'slender') {
        Mn = Math.min(Mp, ((0.33 * E) / d) * S)
        clause += ' · F8-3/4'
      }
    } else {
      if (flange === 'noncompact') {
        Mn = Math.min(Mn, Mp - (Mp - fy * S) * ((3.57 * width) / t / root - 4))
        clause += ' · F7-2'
      }
      if (flange === 'slender') {
        be = effectiveWidth(width, t, root)
        // F7-3: deduct the ineffective compression strip and shift the neutral axis.
        const removed = (width - be) * t,
          c = (depth + 3 * t) / 2,
          y = c - t / 2
        const shift = (removed * y) / (A - removed)
        Se = (I - removed * ((t * t) / 12 + y * y) - (A - removed) * shift ** 2) / (c + shift)
        Mn = Math.min(Mn, fy * positive(Se, 'Se'))
        clause += ' · F7-3/4'
      }
      if (web === 'noncompact') {
        Mn = Math.min(Mn, Mp - (Mp - fy * S) * ((0.305 * depth) / t / root - 0.738))
        clause += ' · F7-5'
      }
    }
    const capacity =
      outside || web === 'slender'
        ? blocked('M' + axis, outside ? 'F8 · D/t ≥ 0.45E/Fy' : 'F7 · web λ > λr', demand, 'kN·m')
        : check('M' + axis, clause, 'FLEXURE', Mn / 1e6, demand, 'kN·m')
    return { axis, S, Z, flange, web, be, Se, capacity }
  }
  const x = bend(
    'x',
    b,
    h,
    Math.min(elastic.sx_positive, elastic.sx_negative),
    positive(plastic?.zx, 'Zx'),
    elastic.ix,
    Math.abs(i.mx),
  )
  const y = bend(
    'y',
    h,
    b,
    Math.min(elastic.sy_positive, elastic.sy_negative),
    positive(plastic?.zy, 'Zy'),
    elastic.iy,
    Math.abs(i.my),
  )
  function shear(id: string, w: number, demand: number) {
    const lambda = w / t,
      limit = Math.sqrt(5 * R)
    const branch = lambda <= 1.1 * limit ? 3 : lambda <= 1.37 * limit ? 4 : 5
    const Cv = branch === 3 ? 1 : branch === 4 ? (1.1 * limit) / lambda : (1.51 * 5 * R) / lambda ** 2
    check(
      id,
      'G5 · G2-1 / G2-' + branch,
      'SHEAR_GENERAL',
      (0.6 * fy * 2 * w * t * Cv) / 1000,
      Math.abs(demand),
    )
    return Cv
  }
  const shearTrace: Record<string, number> = {}
  if (round) {
    const a = (1.6 * E) / (Math.sqrt(lv / B) * d ** 1.25),
      c = (0.78 * E) / d ** 1.5
    const fv = Math.min(0.6 * fy, Math.max(a, c))
    Object.assign(shearTrace, { FvA: a, FvB: c, Fv: fv })
    check('V', 'G6-1/2a/2b', 'SHEAR_GENERAL', (fv * A) / 2000, Math.hypot(i.vx, i.vy))
  } else {
    shearTrace.Cvx = shear('Vx', b, i.vx)
    shearTrace.Cvy = shear('Vy', h, i.vy)
  }
  const axial = i.n > 0 ? (rupture === null ? null : Math.min(yieldCapacity, rupture)) : pc
  const p = i.n === 0 ? 0 : axial === null ? null : Math.abs(i.n) / axial
  const moment = (m: number, cap: number | null) => (m === 0 ? 0 : cap === null ? null : Math.abs(m) / cap)
  const mx = moment(i.mx, x.capacity),
    my = moment(i.my, y.capacity)
  let torsion = 0
  if (i.torque !== 0) {
    const lambda = Math.max(b, h) / t
    if (!round && lambda > 260) {
      blocked('T', 'H3-5 · h/t > 260', Math.abs(i.torque), 'kN·m')
      torsion = Infinity
    } else {
      const C = round
        ? (Math.PI * (B - t) ** 2 * t) / 2
        : 2 * (B - t) * (H - t) * t - 4.5 * (4 - Math.PI) * t ** 3
      const branch = round ? 2 : lambda <= 2.45 * root ? 3 : lambda <= 3.07 * root ? 4 : 5
      const Ft = round
        ? Math.min(
            0.6 * fy,
            Math.max((1.23 * E) / (Math.sqrt(positive(i.length, 'L') / B) * d ** 1.25), (0.6 * E) / d ** 1.5),
          )
        : branch === 3
          ? 0.6 * fy
          : branch === 4
            ? (0.6 * fy * 2.45 * root) / lambda
            : (0.458 * Math.PI ** 2 * E) / lambda ** 2
      Object.assign(shearTrace, { C, Ft })
      torsion =
        Math.abs(i.torque) /
        check('T', 'H3-1 · H3-' + branch, 'HSS_TORSION', (Ft * C) / 1e6, Math.abs(i.torque), 'kN·m')
    }
  }
  let interaction = null
  if (p !== null && mx !== null && my !== null) {
    if (torsion <= 0.2) {
      interaction = {
        clause: p >= 0.2 ? 'H1-1a' : 'H1-1b',
        ratio: p >= 0.2 ? p + (8 / 9) * (mx + my) : p / 2 + mx + my,
      }
    } else if (Number.isFinite(torsion) && !(mx && my) && (round || !(i.vx && i.vy))) {
      // H3-6 uses scalar moment and shear terms. Do not invent a biaxial rule.
      const shearRatio = rows.filter((r) => r.id.startsWith('V')).reduce((sum, r) => sum + (r.ratio ?? 0), 0)
      interaction = { clause: 'H3-6', ratio: (p + mx + my) ** 2 + (shearRatio + torsion) ** 2 }
    }
  }
  const trace = {
    t,
    A,
    bt: round ? null : b / t,
    ht: round ? null : h / t,
    b: round ? null : b,
    h: round ? null : h,
    lambda: round ? d : null,
    rx: elastic.rx,
    ry: elastic.ry,
    kx,
    ky,
    Fe,
    Q,
    Fcr,
    ...shearTrace,
    p,
    mx,
    my,
  }
  if ([...Object.values(trace), interaction?.ratio].some((v) => v != null && !Number.isFinite(v)))
    throw new RangeError('Non-finite HSS result')
  const review = [
    'C · external stability analysis',
    'E4 · torsional buckling applicability',
    'D3 · external effective net area',
    'Connections and serviceability',
  ]
  if (!round) review.push('Approximate sharp-corner properties, unknown corner radii for B4/G5')
  if (!interaction) review.push('H1/H3 · interaction not evaluated')
  return {
    input: i,
    outside,
    review,
    geometry,
    hash: section.geometry_hash,
    trace,
    slender,
    x,
    y,
    rows,
    interaction,
    status:
      rows.some((r) => r.status === 'FAIL') || (interaction && interaction.ratio > 1)
        ? 'FAIL'
        : 'REVIEW_REQUIRED',
  }
}

// Display only. Values for the report come from the same returned result.
export function hssEquations(r: Awaited<ReturnType<typeof calculateHss>>) {
  const m = String.raw
  const chs = r.input.profile === 'chs'
  const equations = [
    ['B4.2', r.input.fabrication === 'ERW' ? m`t=0.93t_{nom}` : m`t=t_{nom}`],
    [
      'B4.1a',
      chs ? m`\lambda=D/t,\quad\lambda_r=0.11E/F_y` : m`b=B-3t,\ h=H-3t,\quad\lambda_r=1.40\sqrt{E/F_y}`,
    ],
    [
      'B4.1b',
      chs
        ? m`(\lambda_p,\lambda_r)=(0.07,0.31)E/F_y`
        : m`(\lambda_{pf},\lambda_{rf})=(1.12,1.40)\sqrt{E/F_y}`,
    ],
    ['D2', m`P_{n,y}=F_y A_g,\qquad P_{n,u}=F_u A_e`],
    ['E3-4', m`F_e=\frac{\pi^2 E}{\max(KL_x/r_x,KL_y/r_y)^2}`],
  ]
  if (!chs) equations.push(['B4.1b', m`(\lambda_{pw},\lambda_{rw})=(2.42,5.70)\sqrt{E/F_y}`])
  if (!chs && (r.slender || r.x.be || r.y.be))
    equations.push(['E7-18 / F7-4', m`b_e=1.92t\sqrt{E/F_y}\left(1-\frac{0.38}{b/t}\sqrt{E/F_y}\right)\le b`])
  if (r.slender && r.trace.Q !== null)
    equations.push(
      chs
        ? ['E7-19', m`Q=\frac{0.038E}{F_y(D/t)}+\frac23\quad(Q\le1)`]
        : ['E7-16', m`Q=A_{eff}/A_g\quad(f=F_y)`],
    )
  if (r.trace.Q !== null)
    equations.push([
      r.slender ? 'E7' : 'E3',
      m`P_n=F_{cr} A_g,\quad F_{cr}=` +
        ((r.trace.Q * r.input.fy) / r.trace.Fe <= 2.25 ? m`Q F_y\,(0.658)^{QF_y/F_e}` : m`0.877 F_e`),
    ])
  const used = (key: string) => r.rows.some((row) => row.clause.includes(key))
  if (used('F7-1') || used('F8-1')) equations.push([chs ? 'F8-1' : 'F7-1', m`M_p=F_y Z`])
  if (used('F8-2')) equations.push(['F8-2', m`M_{n,LB}=\left(\frac{0.021E}{D/t}+F_y\right)S`])
  if (used('F8-3')) equations.push(['F8-3/4', m`M_{n,LB}=\frac{0.33E}{D/t}S`])
  if (used('F7-2')) equations.push(['F7-2', m`M_{n,f}=M_p-(M_p-F_y S)(3.57\frac bt\sqrt{F_y/E}-4)\le M_p`])
  if (used('F7-3')) equations.push(['F7-3', m`M_{n,f}=F_y S_e`])
  if (used('F7-5'))
    equations.push(['F7-5', m`M_{n,w}=M_p-(M_p-F_y S)(0.305\frac ht\sqrt{F_y/E}-0.738)\le M_p`])
  if (chs)
    equations.push(
      ['G6-2', m`F_a=\frac{1.60E}{\sqrt{L_v/D}(D/t)^{5/4}},\quad F_b=\frac{0.78E}{(D/t)^{3/2}}`],
      ['G6-1', m`V_n=\min(0.6F_y,\max(F_a,F_b))\frac{A_g}{2}`],
    )
  else {
    equations.push(['G5', m`V_n=0.6F_y(2ht)C_v,\quad k_v=5`])
    if (used('G2-3')) equations.push(['G2-3', 'C_v=1'])
    if (used('G2-4')) equations.push(['G2-4', m`C_v=\frac{1.10\sqrt{k_v E/F_y}}{h/t}`])
    if (used('G2-5')) equations.push(['G2-5', m`C_v=\frac{1.51k_v E}{(h/t)^2 F_y}`])
  }
  if (used('H3-1')) {
    equations.push([
      'H3-1',
      chs ? m`T_n=F_{cr,T} C,\quad C=\pi(D-t)^2t/2` : m`T_n=F_{cr,T} C,\quad C=2(B-t)(H-t)t-4.5(4-\pi)t^3`,
    ])
    if (chs)
      equations.push([
        'H3-2',
        m`F_{cr,T}=\min\left(0.6 F_y,\max\left(\frac{1.23E}{\sqrt{L/D}(D/t)^{5/4}},\frac{0.60E}{(D/t)^{3/2}}\right)\right)`,
      ])
    if (used('H3-3')) equations.push(['H3-3', m`F_{cr,T}=0.6F_y`])
    if (used('H3-4')) equations.push(['H3-4', m`F_{cr,T}=0.6F_y\frac{2.45\sqrt{E/F_y}}{h/t}`])
    if (used('H3-5')) equations.push(['H3-5', m`F_{cr,T}=\frac{0.458\pi^2E}{(h/t)^2}`])
  }
  if (r.interaction?.clause === 'H3-6')
    equations.push([
      'H3-6',
      m`\left(\frac{P_r}{P_c}+\frac{M_r}{M_c}\right)^2+\left(\frac{V_r}{V_c}+\frac{T_r}{T_c}\right)^2\le1`,
    ])
  else if (r.interaction)
    equations.push([
      r.interaction.clause,
      r.interaction.clause === 'H1-1a'
        ? m`\frac{P_r}{P_c}+\frac89\left(\frac{M_{rx}}{M_{cx}}+\frac{M_{ry}}{M_{cy}}\right)\le1`
        : m`\frac{P_r}{2P_c}+\frac{M_{rx}}{M_{cx}}+\frac{M_{ry}}{M_{cy}}\le1`,
    ])
  return equations
}
