import { calculateSectionProperties, type GeometryDefinition } from '../section-properties/index'
import {
  availableStrength,
  factorNotation,
  type StrengthKey,
  type DesignMethod,
} from './aisc360-10-resistance'

export type OpenProfile = 'channel' | 'angle' | 'tee' | 'double_angle' | 'circle'
export interface OpenInput {
  profile: OpenProfile
  method: DesignMethod
  diameter?: number
  depth?: number
  width?: number
  thickness?: number
  web_thickness?: number
  flange_thickness?: number
  distance?: number
  fy: number
  fu?: number
  ae?: number
  klx?: number
  kly?: number
  klz?: number
  lb?: number
  length?: number
  spacing?: number
  connector?: 'snug' | 'welded'
  angleMode?: 'centroid' | 'long' | 'short'
  braced?: boolean
  reverse?: boolean
  n: number
  mx: number
  my: number
  vx: number
  vy: number
  torque: number
}
const E = 200000,
  G = 77200
const m = String.raw
function pos(v: unknown, key: string) {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) throw new RangeError(key + ' > 0')
  return v
}
const classify = (l: number, p: number, r: number) => (l <= p ? 'compact' : l <= r ? 'noncompact' : 'slender')
const euler = (k: number) => (Math.PI ** 2 * E) / k ** 2
const column = (fe: number, qfy: number) => (qfy / fe <= 2.25 ? qfy * 0.658 ** (qfy / fe) : 0.877 * fe)
// Rationalized smaller root in E4-2 and E4-5, including the zero-offset case.
function coupled(a: number, b: number, H: number) {
  return (2 * a * b) / (a + b + Math.sqrt((a - b) ** 2 + 4 * a * b * (1 - H)))
}
function angleStress(l: number, fy: number) {
  const r = l * Math.sqrt(fy / E)
  return r <= 0.54 ? Infinity : r <= 0.91 ? fy * (2.43 - 1.72 * r) : (0.71 * E) / l ** 2
}
export async function calculateOpen(raw: OpenInput) {
  const i = { ...raw }
  const { profile, method, n, mx, my, vx, vy, torque } = i
  const circle = profile === 'circle',
    ch = profile === 'channel',
    tee = profile === 'tee',
    pair = profile === 'double_angle',
    angle = profile === 'angle'
  if (!(circle || ch || tee || pair || angle)) throw new RangeError('profile')
  for (const [k, v] of Object.entries({ n, mx, my, vx, vy, torque }))
    if (!Number.isFinite(v)) throw new RangeError(k + ' · INPUT_REQUIRED')
  const fy = pos(i.fy, 'Fy'),
    root = Math.sqrt(E / fy)
  const d = pos(circle ? i.diameter : i.depth, 'd'),
    w = circle ? d : pos(i.width, 'b')
  const tw = circle ? d : pos(ch || tee ? i.web_thickness : i.thickness, 'tw')
  const tf = ch || tee ? pos(i.flange_thickness, 'tf') : tw
  const dimensions: Record<string, number> = circle
    ? { diameter: d }
    : { depth: d, width: w, ...(ch || tee ? { web_thickness: tw, flange_thickness: tf } : { thickness: tw }) }
  if (pair) {
    if (i.distance == null || !Number.isFinite(i.distance) || i.distance <= 0) throw new RangeError('gap > 0')
    dimensions.distance = i.distance
  }
  const geometry: GeometryDefinition = {
    type: profile,
    geometry_variant: circle ? 'solid' : pair ? 'back_to_back' : 'sharp_corner',
    dimensions,
  }
  const core = await calculateSectionProperties({
    profile_id: profile,
    geometry,
    units: 'mm',
    options: { include_plastic: true, include_advanced: true },
  })
  const { elastic: e, plastic, geometric: g, principal } = core.properties
  const A = pos(g.area, 'Ag'),
    Sx = Math.min(e.sx_positive, e.sx_negative),
    Sy = Math.min(e.sy_positive, e.sy_negative)
  const Zx = pos(plastic?.zx, 'Zx'),
    Zy = pos(plastic?.zy, 'Zy')
  const J = core.advanced.torsion_constant_j,
    Cw = core.advanced.warping_constant_cw,
    sc = core.advanced.shear_center
  const j = J.status === 'computed' ? J.value : null,
    cw = Cw.status === 'computed' ? Cw.value : null
  const trace: Record<string, number | null> = {
    A,
    rx: e.rx,
    ry: e.ry,
    'Ix (mm⁴)': e.ix,
    'Iy (mm⁴)': e.iy,
    'Sx (mm³)': Sx,
    'Sy (mm³)': Sy,
    'Zx (mm³)': Zx,
    'Zy (mm³)': Zy,
    'J (mm⁴)': j,
    'Cw (mm⁶)': cw,
  }
  const rows: Array<{
    id: string
    clause: string
    unit: string
    demand: number
    nominal: number | null
    available: number | null
    ratio: number | null
    status: string
    factor: string
  }> = []
  const equations: string[][] = []
  const eq = (id: string, tex: string) => equations.push([id, tex])
  function block(id: string, clause: string, demand: number, unit: string, status = 'REVIEW_REQUIRED') {
    rows.push({
      id,
      clause,
      unit,
      demand: Math.abs(demand),
      nominal: null,
      available: null,
      ratio: null,
      status,
      factor: '—',
    })
    return null
  }
  function check(id: string, clause: string, key: StrengthKey, nominal: number, load: number, unit = 'kN') {
    const f = factorNotation(method, key),
      available = pos(availableStrength(pos(nominal, id), method, key), id)
    const demand = Math.abs(load),
      ratio = demand / available
    rows.push({
      id,
      clause,
      nominal,
      available,
      unit,
      demand,
      ratio,
      factor: f.symbol + ' ' + f.value,
      status: ratio > 1 ? 'FAIL' : 'CALCULATED',
    })
    return available
  }
  if (i.fu !== undefined && pos(i.fu, 'Fu') < fy) throw new RangeError('Fu ≥ Fy')
  if (i.ae !== undefined && pos(i.ae, 'Ae') > A) throw new RangeError('Ae ≤ Ag')
  const pt = check('Pt', 'D2-1', 'TENSION_GROSS', (fy * A) / 1000, Math.max(0, n))
  const pu =
    i.ae === undefined || i.fu === undefined
      ? block('Pu', 'D2-2 · D3', Math.max(0, n), 'kN', 'INPUT_REQUIRED')
      : check('Pu', 'D2-2 · D3', 'TENSION_RUPTURE', (i.fu * i.ae) / 1000, Math.max(0, n))
  eq('D2', m`P_{n,y}=F_y A_g,\quad P_{n,u}=F_u A_e`)
  const lf = (tee ? w / 2 : w) / tf,
    lw = (ch ? d - 2 * tf : d) / tw,
    l = Math.max(d, w) / tw
  const fl = tee || ch ? 0.56 : 0.45,
    wl = ch ? 1.49 : tee ? 0.75 : 0.45
  const slender = !circle && (lf > fl * root || lw > wl * root)
  if (!circle) {
    Object.assign(trace, { 'b/t': lf, [ch ? 'h/tw' : 'd/t']: lw, 'λr,1': fl * root, 'λr,2': wl * root })
    eq('B4.1a', m`\lambda_{r,1}=${fl}\sqrt{E/F_y},\quad\lambda_{r,2}=${wl}\sqrt{E/F_y}`)
  }
  const rmin = Math.sqrt(principal.i_minor / A)
  let kx = 0,
    ky = 0,
    reason = '',
    Q = 1,
    compression = 'E3'
  if (angle) {
    trace['rz (mm)'] = rmin
    if (!['centroid', 'long', 'short'].includes(i.angleMode ?? ''))
      throw new RangeError('E5 · INPUT_REQUIRED')
    const L = pos(i.length, 'L')
    kx = ky = L / rmin
    if (i.angleMode !== 'centroid') {
      const ratio = Math.max(d, w) / Math.min(d, w)
      const vertical = d >= w === (i.angleMode === 'long')
      const s = L / (vertical ? e.ry : e.rx)
      kx = s <= 80 ? 72 + 0.75 * s : 32 + 1.25 * s
      if (i.angleMode === 'short') kx = Math.max(kx + 4 * (ratio ** 2 - 1), (0.95 * L) / rmin)
      ky = kx
      if (
        ratio > 1.7 ||
        (i.angleMode === 'short' && ratio >= 1.7) ||
        kx > 200 ||
        mx ||
        my ||
        vx ||
        vy ||
        torque
      )
        reason = 'E5(a) · H2'
      compression = s <= 80 ? 'E5-1' : 'E5-2'
      eq(compression, s <= 80 ? m`KL/r=72+0.75 L/r_x` : m`KL/r=32+1.25 L/r_x\le 200`)
      if (i.angleMode === 'short') eq('E5(a)', m`\max\{(KL/r)_o+4[(b_l/b_s)^2-1],0.95 L/r_z\}`)
    }
    if (l > 20) reason = 'E5 · E4-6 · b/t > 20'
    if (slender) {
      Q = Math.min(1, l <= 0.91 * root ? 1.34 - (0.76 * l) / root : (0.53 * E) / (fy * l * l))
      compression += ' · E7'
      eq('E7', l <= 0.91 * root ? m`Q_s=1.34-0.76(b/t)\sqrt{F_y/E}` : m`Q_s=0.53E/[F_y(b/t)^2]`)
    }
  } else {
    kx = pos(i.klx, 'KLx') / e.rx
    ky = pos(i.kly, 'KLy') / e.ry
  }
  if (pair) {
    if (!['snug', 'welded'].includes(i.connector ?? '')) throw new RangeError('E6 · INPUT_REQUIRED')
    const single = await calculateSectionProperties({
      profile_id: 'angle',
      geometry: {
        type: 'angle',
        geometry_variant: 'sharp_corner',
        dimensions: { depth: d, width: w, thickness: tw },
      },
      units: 'mm',
    })
    const ri = Math.sqrt(single.properties.principal.i_minor / single.properties.geometric.area)
    const s = pos(i.spacing, 'a') / ri
    trace['ri (mm)'] = ri
    trace['a/ri'] = s
    trace['(KL/r)o,y'] = ky
    if (s > 0.75 * Math.max(kx, ky)) reason = 'E6.2 · a/ri'
    const snug = i.connector === 'snug'
    compression = snug ? 'E6-1' : s <= 40 ? 'E6-2a' : 'E6-2b'
    ky = Math.hypot(ky, snug ? s : s <= 40 ? 0 : 0.5 * s)
    eq(
      compression,
      snug
        ? m`(KL/r)_m=\sqrt{(KL/r)_o^2+(a/r_i)^2}`
        : s <= 40
          ? m`(KL/r)_m=(KL/r)_o`
          : m`(KL/r)_m=\sqrt{(KL/r)_o^2+(0.5a/r_i)^2}`,
    )
    if (slender) reason = 'B4.1a · E7 · 2L'
  }
  if (tee || ch) {
    if (lf > 0.56 * root)
      eq('E7.1a', lf < 1.03 * root ? m`Q_f=1.415-0.74\lambda_f\sqrt{F_y/E}` : m`Q_f=0.69 E/(F_y\lambda_f^2)`)
    if (tee && lw > 0.75 * root)
      eq('E7.1d', lw <= 1.03 * root ? m`Q_w=1.908-1.22\lambda_w\sqrt{F_y/E}` : m`Q_w=0.69 E/(F_y\lambda_w^2)`)
    if (lf > 0.56 * root)
      Q = Math.min(1, lf < 1.03 * root ? 1.415 - (0.74 * lf) / root : (0.69 * E) / fy / lf ** 2)
    if (tee && lw > 0.75 * root)
      Q = Math.min(Q, lw <= 1.03 * root ? 1.908 - (1.22 * lw) / root : (0.69 * E) / fy / lw ** 2)
    if (ch && lw > 1.49 * root) reason = 'E7-17 · web'
    if (slender) compression = 'E7'
  }
  const fx = euler(kx),
    fyAxis = euler(ky)
  let Fe = Math.min(fx, fyAxis),
    Fcr = column(Fe, Q * fy)
  if (ch || tee || pair) {
    if (!j || !sc.value || sc.status !== 'computed' || (ch && !cw)) reason = 'E4 · J / SC / Cw'
    else {
      const r02 = (e.ix + e.iy) / A + sc.value.offset_x ** 2 + sc.value.offset_y ** 2
      const H = (e.ix + e.iy) / (A * r02)
      const fz = (G * j + (ch ? (Math.PI ** 2 * E * cw!) / pos(i.klz, 'KLz') ** 2 : 0)) / (A * r02)
      Object.assign(trace, { 'r₀ (mm)': Math.sqrt(r02), H, 'Fez (MPa)': fz })
      eq('E4', ch ? m`F_{ez}=\frac{\pi^2 EC_w/(K_zL)^2+GJ}{A_gr_o^2}` : m`F_{crz}=GJ/(A_g r_o^2)`)
      if (ch || slender) {
        // E4-5 uses the symmetry axis. For a channel this is our local x.
        const ft = coupled(ch ? fx : fyAxis, fz, H)
        Fe = Math.min(Fe, ft)
        Fcr = column(Fe, Q * fy)
        compression += ' · E4-5'
        eq(
          'E4-5',
          m`F_{e,FT}=\frac{F_s+F_{ez}}{2H}\left(1-\sqrt{1-\frac{4F_sF_{ez}H}{(F_s+F_{ez})^2}}\right)`,
        )
      } else {
        Fcr = Math.min(Fcr, coupled(column(fyAxis, fy), fz, H))
        compression += ' · E4-2'
        eq(
          'E4-2',
          m`F_{cr,FT}=\frac{F_{cry}+F_{crz}}{2H}\left(1-\sqrt{1-\frac{4F_{cry}F_{crz}H}{(F_{cry}+F_{crz})^2}}\right)`,
        )
      }
    }
  }
  Object.assign(trace, {
    kx,
    ky: angle ? null : ky,
    Q: reason ? null : Q,
    Fe: reason ? null : Fe,
    Fcr: reason ? null : Fcr,
  })
  const pc = reason
    ? block('Pc', reason, Math.max(0, -n), 'kN')
    : check('Pc', compression, 'COMPRESSION', (Fcr * A) / 1000, Math.max(0, -n))
  if (!reason) {
    eq('E3-4', m`F_{e,i}=\pi^2 E/(KL_i/r_i)^2`)
    eq(
      slender ? 'E7' : 'E3',
      m`F_{cr,flex}=` + ((Q * fy) / Fe <= 2.25 ? m`QF_y(0.658)^{QF_y/F_e}` : m`0.877 F_e`),
    )
    eq('Pn', m`P_n=A_g F_{cr}`)
  }
  const bend = (id: string, clause: string, mn: number, load: number) =>
    check(id, clause, 'FLEXURE', mn / 1e6, load, 'kN·m')
  let cx: number | null = null,
    cy: number | null = null
  const flange = classify(lf, 0.38 * root, root)
  if (circle) {
    cx = bend('M', 'F11-1', fy * Math.min(Zx, 1.6 * Sx), Math.hypot(mx, my))
    eq('F11-1', m`M_n=\min(F_y Z,1.6 F_y S),\quad M_r=\sqrt{M_x^2+M_y^2}`)
  } else if (ch) {
    const lb = pos(i.lb, 'Lb')
    const web = classify(lw, 3.76 * root, 5.7 * root)
    Object.assign(trace, { λpf: 0.38 * root, λrf: root, λpw: 3.76 * root, λrw: 5.7 * root })
    if (flange !== 'compact' || web !== 'compact' || !cw || !j || e.ix <= e.iy)
      block('Mx', 'F2 · compact / Ix > Iy / J / Cw', mx, 'kN·m')
    else {
      const mp = fy * Zx,
        rts = Math.sqrt(Math.sqrt(e.iy * cw) / Sx),
        a = (j * Math.sqrt(e.iy / cw)) / (2 * Sx)
      const lp = 1.76 * e.ry * root,
        lr = ((1.95 * rts * E) / (0.7 * fy)) * Math.sqrt(a + Math.sqrt(a * a + 6.76 * ((0.7 * fy) / E) ** 2))
      const critical = euler(lb / rts) * Math.sqrt(1 + 0.078 * a * (lb / rts) ** 2)
      const mn =
        lb <= lp ? mp : lb <= lr ? mp - ((mp - 0.7 * fy * Sx) * (lb - lp)) / (lr - lp) : critical * Sx
      const rule = lb <= lp ? 'F2-1' : lb <= lr ? 'F2-2' : 'F2-3'
      cx = bend('Mx', rule, Math.min(mp, mn), mx)
      Object.assign(trace, { 'Lp (mm)': lp, 'Lr (mm)': lr, 'rts (mm)': rts, Cb: 1 })
      eq(
        rule,
        lb <= lp
          ? m`M_n=F_yZ_x`
          : lb <= lr
            ? m`M_n=M_p-(M_p-0.7F_yS_x)\frac{L_b-L_p}{L_r-L_p}`
            : m`M_n=\frac{\pi^2 E S_x}{(L_b/r_{ts})^2}\sqrt{1+0.078\frac{Jc}{S_x h_o}(L_b/r_{ts})^2}\le M_p`,
      )
    }
    const mp = fy * Math.min(Zy, 1.6 * Sy)
    const mn =
      flange === 'compact'
        ? mp
        : flange === 'noncompact'
          ? mp - ((mp - 0.7 * fy * Sy) * (lf / root - 0.38)) / 0.62
          : (0.69 * E * Sy) / lf ** 2
    if (e.ix > e.iy)
      cy = bend('My', flange === 'compact' ? 'F6-1' : flange === 'noncompact' ? 'F6-2' : 'F6-3/4', mn, my)
    else block('My', 'F6 · Ix > Iy', my, 'kN·m')
    eq('F6-1', m`M_p=\min(F_yZ_y,1.6F_yS_y)`)
    if (flange !== 'compact')
      eq(
        'F6',
        flange === 'slender'
          ? m`M_n=0.69ES_y/\lambda^2`
          : m`M_n=M_p-(M_p-0.7F_yS_y)\frac{\lambda-\lambda_p}{\lambda_r-\lambda_p}`,
      )
  } else if (tee || pair) {
    const lb = pos(i.lb, 'Lb')
    if (!j) block('Mx', 'F9-4 · J', mx, 'kN·m')
    else {
      // Positive Mx compresses the top. Tee flange is above, paired toes are above.
      if (typeof i.reverse !== 'boolean') throw new RangeError('F9-5 · INPUT_REQUIRED')
      const stem = tee ? mx < 0 : mx >= 0
      const B = (((stem || i.reverse ? -1 : 1) * 2.3 * d) / lb) * Math.sqrt(e.iy / j)
      const mcr =
        ((Math.PI * Math.sqrt(E * e.iy * G * j)) / lb) *
        (B < 0 ? 1 / (Math.hypot(1, B) - B) : B + Math.hypot(1, B))
      const mp = fy * Math.min(Zx, (stem ? 1 : 1.6) * Sx)
      let local = Infinity,
        clause = stem ? 'F9-3' : 'F9-2'
      if (pair) {
        const lambda = stem ? lw : lf
        const sc = stem ? e.sx_positive : e.sx_negative
        local = Math.min(1.5 * fy * Sx, angleStress(lambda, fy) * sc)
        clause += ' · F10.3'
        eq('F10.3', m`M_{LB}\le 1.5 F_y S_x`)
      } else if (stem) {
        const r = lw / root
        local = Sx * (r <= 0.84 ? fy : r <= 1.03 ? (2.55 - 1.84 * r) * fy : (0.69 * E) / lw ** 2)
        clause += r <= 0.84 ? ' · F9-9' : r <= 1.03 ? ' · F9-10' : ' · F9-11'
        eq('F9-8', m`M_{LB}=F_{cr} S_x`)
      } else if (flange !== 'compact') {
        local =
          flange === 'slender'
            ? (0.7 * E * e.sx_positive) / lf ** 2
            : mp - ((mp - 0.7 * fy * e.sx_positive) * (lf / root - 0.38)) / 0.62
        clause += flange === 'slender' ? ' · F9-7' : ' · F9-6'
        eq(
          'F9.3',
          flange === 'slender'
            ? m`M_{LB}=0.7ES_{xc}/\lambda^2`
            : m`M_{LB}=M_p-(M_p-0.7F_yS_{xc})\frac{\lambda-\lambda_p}{\lambda_r-\lambda_p}`,
        )
      }
      Object.assign(trace, {
        B,
        'Mp (kN·m)': mp / 1e6,
        'Mcr (kN·m)': mcr / 1e6,
        'MLB (kN·m)': Number.isFinite(local) ? local / 1e6 : null,
      })
      cx = bend('Mx', clause + ' · F9-4', Math.min(mp, local, mcr), mx)
      eq('F9.1', m`M_p=\min(F_y Z_x,${stem ? '1' : '1.6'}F_y S_x)`)
      eq('F9-4', m`M_{cr}=\frac{\pi\sqrt{EI_y GJ}}{L_b}(B+\sqrt{1+B^2})`)
      eq('F9-5', m`B=\pm2.3(d/L_b)\sqrt{I_y/J}`)
    }
    if (my) block('My', 'F9 · Mx only', my, 'kN·m')
  } else {
    // F10 geometric axes with continuous restraint. The leg toes are top and right.
    function leg(axis: string, S: number, Sc: number, lambda: number, load: number, toe: boolean) {
      if (i.braced !== true && !(i.braced === false && d === w && n >= 0 && !(mx && my)))
        return block(axis, 'F10.2 · LTB', load, 'kN·m')
      const scale = i.braced ? 1 : 0.8
      const local = angleStress(lambda, fy) * Sc * scale
      const yieldMoment = fy * S * scale
      let limit = 1.5 * yieldMoment,
        ref = 'F10-1'
      if (!i.braced) {
        const lb = pos(i.lb, 'Lb')
        const z = 0.78 * ((lb * tw) / w ** 2) ** 2
        const a = Math.sqrt(1 + z) + 1
        const me = ((0.66 * E * w ** 4 * tw) / lb ** 2) * (toe ? z / a : a)
        limit =
          me <= yieldMoment
            ? (0.92 - (0.17 * me) / yieldMoment) * me
            : Math.min(limit, (1.92 - 1.17 * Math.sqrt(yieldMoment / me)) * yieldMoment)
        ref = (toe ? 'F10-6a' : 'F10-6b') + (me <= yieldMoment ? ' · F10-2' : ' · F10-3')
        trace['Me,' + axis + ' (kN·m)'] = me / 1e6
        eq(
          axis + ' · F10',
          m`M_e=\frac{0.66Eb^4t}{L_b^2}\left(\sqrt{1+0.78(L_bt/b^2)^2}${toe ? '-' : '+'}1\right)`,
        )
        eq(
          axis + ' · LTB',
          me <= yieldMoment ? m`M_n=(0.92-0.17M_e/M_y)M_e` : m`M_n=(1.92-1.17\sqrt{M_y/M_e})M_y\le1.5M_y`,
        )
      }
      return bend(axis, ref + (Number.isFinite(local) ? ' · F10.3' : ''), Math.min(limit, local), load)
    }
    // F10.3 uses the leg in compression. A reversed moment compresses the other leg.
    cx = mx >= 0 ? leg('Mx', Sx, e.sx_positive, lw, mx, true) : leg('Mx', Sx, e.sx_negative, lf, mx, false)
    cy = my >= 0 ? leg('My', Sy, e.sy_positive, lf, my, true) : leg('My', Sy, e.sy_negative, lw, my, false)
    if (!i.braced && cx) eq('F10.2', m`M_y=0.8 F_y S,\quad C_b=1`)
    if (i.braced) eq('F10-1', m`M_{n,Y}=1.5 F_y S`)
  }
  if (pair || angle) {
    eq('F10-7', m`M_{LB}=F_yS_c(2.43-1.72\lambda\sqrt{F_y/E})\quad(\lambda_p<\lambda\le\lambda_r)`)
    eq('F10-8/9', m`M_{LB}=0.71 E S_c/\lambda^2\quad(\lambda>\lambda_r)`)
  }
  function shear(id: string, clause: string, aw: number, lambda: number, kv: number, load: number) {
    const c = Math.sqrt((kv * E) / fy),
      k = lambda <= 1.1 * c ? 3 : lambda <= 1.37 * c ? 4 : 5
    const cv = k === 3 ? 1 : k === 4 ? (1.1 * c) / lambda : (1.51 * c * c) / lambda ** 2
    trace['Cv' + id[1]] = cv
    check(id, clause + ' · G2-' + k, 'SHEAR_GENERAL', (0.6 * fy * aw * cv) / 1000, load)
    eq(
      id + ' · G2-' + k,
      k === 3 ? 'C_v=1' : k === 4 ? m`C_v=1.10\sqrt{k_v E/F_y}/\lambda` : m`C_v=1.51 k_v E/(F_y\lambda^2)`,
    )
  }
  if (!circle) {
    if (angle || pair) {
      shear('Vx', 'G4', w * tw * (pair ? 2 : 1), lf, 1.2, vx)
      shear('Vy', 'G4', d * tw * (pair ? 2 : 1), lw, 1.2, vy)
    } else {
      if (lw >= 260) block('Vy', 'G2 · h/tw ≥ 260', vy, 'kN')
      else shear('Vy', 'G2', d * tw, lw, tee ? 1.2 : 5, vy)
      if (!torque && e.ix > e.iy) shear('Vx', 'G7', w * tf * (ch ? 2 : 1), lf, 1.2, vx)
      else if (vx) block('Vx', 'G7 · T = 0, Ix > Iy', vx, 'kN')
    }
    eq('G2-1', m`V_n=0.6 F_y A_w C_v`)
  } else if (vx || vy) {
    block('V', 'G · solid round', Math.hypot(vx, vy), 'kN')
  }
  if (circle && (vx || vy || torque)) {
    // Elastic stress screen only. This does not establish Chapter G resistance.
    const tauV = (4 * Math.hypot(vx, vy) * 1000) / (3 * A)
    trace['τV (MPa)'] = tauV
    eq('Elastic V', m`\tau_{V,max}=4V_r/(3A_g)`)
    if (torque && j) {
      const tauT = (Math.abs(torque) * 1e6 * d) / (2 * j)
      trace['τT (MPa)'] = tauT
      const nominal = 0.6 * fy,
        available = method === 'LRFD' ? 0.9 * nominal : nominal / 1.67
      const demand = tauT + tauV,
        ratio = demand / available
      rows.push({
        id: 'τT+V',
        clause: 'H3-8 · elastic',
        unit: 'MPa',
        nominal,
        available,
        demand,
        ratio,
        factor: method === 'LRFD' ? 'φ 0.90' : 'Ω 1.67',
        status: ratio > 1 ? 'FAIL' : 'CALCULATED',
      })
      eq('H3-8', m`\tau_{T,max}=|T|D/(2J),\qquad F_n=0.6F_y`)
    }
  }
  if (torque) block('T', 'H3.3 · H3-7/9', torque, 'kN·m')
  const axial = n > 0 ? (pu === null ? null : Math.min(pt, pu)) : pc
  const p = n === 0 ? 0 : axial ? Math.abs(n) / axial : null
  const mr = circle ? Math.hypot(mx, my) : Math.abs(mx)
  const x = mr === 0 ? 0 : cx ? mr / cx : null,
    y = circle || !my ? 0 : cy ? Math.abs(my) / cy : null
  Object.assign(trace, { p, mx: x, my: y })
  let interaction = null
  if (!torque && p !== null && x !== null && y !== null) {
    if (circle) {
      interaction = { clause: p >= 0.2 ? 'H1-1a' : 'H1-1b', ratio: p >= 0.2 ? p + (8 * x) / 9 : p / 2 + x }
      eq(interaction.clause, p >= 0.2 ? m`P_r/P_c+8M_r/(9M_c)\le1` : m`P_r/(2P_c)+M_r/M_c\le1`)
    } else if (!angle) {
      // Upper bound of the H2 signed sum by triangle inequality, not an exact point check.
      interaction = { clause: 'H2 · Σ |D/C|', ratio: p + x + y }
      eq('H2 bound', m`U_{bound}=|P_r/P_c|+|M_{rx}/M_{cx}|+|M_{ry}/M_{cy}|`)
    } else if ([n, mx, my].filter(Boolean).length <= 1)
      interaction = { clause: n ? 'D / E' : 'F10', ratio: p + x + y }
  }
  if (
    rows.some((r) => r.ratio !== null && !Number.isFinite(r.ratio)) ||
    Object.values(trace).some((v) => v !== null && !Number.isFinite(v)) ||
    (interaction && !Number.isFinite(interaction.ratio))
  )
    throw new RangeError('Non-finite')
  const status =
    rows.some((r) => r.status === 'FAIL') || (circle && interaction && interaction.ratio > 1)
      ? 'FAIL'
      : 'REVIEW_REQUIRED'
  return {
    input: i,
    geometry,
    hash: core.geometry_hash,
    trace,
    slender,
    rows,
    interaction,
    status,
    equations,
    review: [
      'C · external stability analysis',
      'D3 and connections',
      'Full H3.3 torsion verification excluded',
      ...(!circle
        ? ['Sharp corners, thin-wall J and shear center', 'H2 signed point checks not evaluated']
        : []),
      ...(pair ? ['E6 detailing, equal load share, rigid heel connection'] : []),
    ],
  }
}
