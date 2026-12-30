/**
 * Bending about the y axis (parallel to the web) of cold-formed C, Z and closed BOX
 * sections: strengths for the biaxial check H1.2-1. AISI S100-16 with S1-18, US.
 *
 * Units: mm, N, MPa, N·mm. `sign` is 'positive' (left face in compression, x = 0) or
 * 'negative' (right face in compression). A C has its web on the left; the top flange
 * of a Z points right. Stresses follow the geometric y axis: the section is held against
 * bending about x by its other supports, the same convention as strength.mjs.
 *
 * How the clauses are applied here, where S100 leaves a choice (CLAUSES.md, section 10a):
 * - web: uniformly compressed stiffened element, 1.1, at the stress of its centre line;
 * - flange with its web edge in tension: stiffened element under stress gradient, 1.1.2;
 * - flange compressed over its full width: edge-stiffened element, 1.3, at its largest stress;
 * - lip: unstiffened element, k = 0.43, at its largest stress.
 */
import { grossProperties } from './geometry.mjs';
import { FACTORS, columnCurve, elasticBucklingMoments, gradientWidths, lippedFlange, slenderness, stiffenerLimit, widthLimits, winter } from './strength.mjs';

const PI2 = Math.PI ** 2;
const missing = (reason) => ({ status: 'INPUT_REQUIRED', reason });
const outside = (reason, clause) => ({ status: 'NOT_APPLICABLE', reason, clause });

const piece = (e, a, b) => {
  const u = (s) => e.x1 + ((e.x2 - e.x1) * s) / e.length;
  const L = Math.max(0, b - a);
  const dx = u(b) - u(a);
  const sin2 = L ? 1 - (dx / L) ** 2 : 0;
  return { A: L * e.thickness, x: (u(a) + u(b)) / 2, own: (L * e.thickness * (dx * dx + e.thickness ** 2 * sin2)) / 12 };
};
const arcPieces = (e) => {
  const steps = 48;
  const step = (e.sweepDeg * Math.PI) / 180 / steps;
  return Array.from({ length: steps }, (_, i) => ({ A: Math.abs(step) * e.radius * e.thickness, x: e.cx + e.radius * Math.cos((e.startDeg * Math.PI) / 180 + (i + 0.5) * step), own: 0 }));
};

/** Effective section for bending about y at stress f on the extreme compression fibre. */
export function effectiveSectionY(section, material, f, sign = 'positive') {
  if (section?.status !== 'COMPUTED') return missing('a valid section is required');
  if (!(f > 0)) return missing('stress f must be positive');
  if (!['positive', 'negative'].includes(sign)) return missing('sign must be positive or negative');
  const limit = widthLimits(section);
  if (limit) return outside(limit, 'Table B4.1-1');
  const { elements, closed, input } = section;
  const t = input.thickness;
  const W = section.bounds.width;
  const left = sign === 'positive';
  const theta = ((input.lipAngleDeg ?? 90) * Math.PI) / 180;
  const flat = (w, stress, k) => (stress > 0 ? w * winter(slenderness(w, t, stress, k, material)) : w);
  const lipOf = (flange) => elements.find((e) => e.id === flange.id.replace('flange', 'lip'));
  let xc = grossProperties(section).xc;
  let weakLip = null;
  let out;
  for (let i = 0; i < 200; i += 1) {
    const c = left ? xc : W - xc;
    const stress = (x) => (f * (left ? xc - x : x - xc)) / c;
    const pieces = [];
    const detail = {};
    const lipFactor = {};
    weakLip = null;
    for (const e of elements) {
      if (e.kind === 'arc') pieces.push(...arcPieces(e));
      else if (e.role === 'web') {
        const b = flat(e.length, stress((e.x1 + e.x2) / 2), 4);
        pieces.push(piece(e, 0, b / 2), piece(e, e.length - b / 2, e.length));
        detail[e.id] = { k: 4, b, full: b >= e.length };
      } else if (e.role === 'flange') {
        const [s1, s2] = [stress(e.x1), stress(e.x2)];
        const startHigh = s1 >= s2;
        const [f1, f2] = startHigh ? [s1, s2] : [s2, s1];
        const part = (a, b) => (startHigh ? piece(e, a, b) : piece(e, e.length - b, e.length - a));
        const lip = lipOf(e);
        const w = e.length;
        if (f1 <= 0) { pieces.push(piece(e, 0, w)); continue; }
        if (!closed && !lip) {
          // One free edge: no credit for the gradient.
          const b = flat(w, f1, 0.43);
          const webX = elements.find((q) => q.role === 'web').x1;
          const webAtStart = Math.abs(e.x1 - webX) < Math.abs(e.x2 - webX);
          pieces.push(webAtStart ? piece(e, 0, b) : piece(e, w - b, w));
          detail[e.id] = { k: 0.43, b, full: b >= w };
        } else if (f2 >= 0 && !closed) {
          const D = input[e.id === 'flange-top' ? 'lipTop' : 'lipBottom'];
          if (D / w > 0.8) return outside('D/w > 0.8', 'Table 1.3-1');
          const r = lippedFlange(w, t, f1, D, lip.length, theta, lip.length, material);
          weakLip ??= stiffenerLimit(e, t, r);
          // b1 lies at the lip, b2 at the web.
          const lipAtHigh = Math.abs((startHigh ? e.x1 : e.x2) - (lip.x1 + lip.x2) / 2) < Math.abs((startHigh ? e.x2 : e.x1) - (lip.x1 + lip.x2) / 2);
          pieces.push(...(lipAtHigh ? [part(0, r.b1), part(w - r.b2, w)] : [part(0, r.b2), part(w - r.b1, w)]));
          lipFactor[lip.id] = r.RI;
          detail[e.id] = { k: r.k, RI: r.RI, b: r.b, full: r.b >= w && r.RI >= 1 };
        } else {
          const g = gradientWidths(w, t, f1, f2, 1, material);
          const full = g.b1 + g.b2 >= g.compression || g.be >= w;
          pieces.push(...(full ? [part(0, w)] : [part(0, g.b1), part(g.compression - g.b2, w)]));
          detail[e.id] = { k: g.k, b: g.be, full };
        }
      }
    }
    for (const e of elements.filter((q) => q.role === 'lip')) {
      const high = Math.max(stress(e.x1), stress(e.x2));
      const b = flat(e.length, high, 0.43) * (lipFactor[e.id] ?? 1);
      const flange = elements.find((q) => q.id === e.id.replace('lip', 'flange'));
      const away = (x, y) => Math.min(Math.hypot(x - flange.x1, y - flange.y1), Math.hypot(x - flange.x2, y - flange.y2));
      pieces.push(away(e.x1, e.y1) < away(e.x2, e.y2) ? piece(e, 0, b) : piece(e, e.length - b, e.length));
      if (high > 0) detail[e.id] = { k: 0.43, b, full: b >= e.length };
    }
    const A = pieces.reduce((s, p) => s + p.A, 0);
    const x = pieces.reduce((s, p) => s + p.A * p.x, 0) / A;
    const Iy = pieces.reduce((s, p) => s + p.own + p.A * (p.x - x) ** 2, 0);
    out = { A, xc: x, Iy, detail };
    if (Math.abs(x - xc) < 1e-9 * W) break;
    xc = x;
  }
  if (weakLip) return outside(weakLip, 'Table B4.1-1');
  const comp = left ? out.xc : W - out.xc;
  return { status: 'COMPUTED', f, sign, ...out, Se: out.Iy / comp, Set: out.Iy / (W - comp), clause: 'Appendix 1: 1.1, 1.1.2, 1.3' };
}

/** First yield on either face: the compression stress is below Fn when the tension face yields first. */
function localStrength(section, material, Fn, sign) {
  let f = Fn;
  let e;
  for (let i = 0; i < 100; i += 1) {
    e = effectiveSectionY(section, material, f, sign);
    if (e.status !== 'COMPUTED') return e;
    const next = Math.min(Fn, (material.Fy * e.Set) / e.Se);
    if (Math.abs(next - f) < 1e-7 * Fn) break;
    f = next;
  }
  return { status: 'COMPUTED', Mnl: Math.min(e.Se * f, e.Set * material.Fy), f, effective: e, clause: 'F3.1-1' };
}

/**
 * Elastic lateral-torsional moment for bending about y: sideways movement is along the web over Lx
 * and twist over Lt. M = Pex (j + sqrt(j^2 + T / Pex)), equal to F2.1.2-1 for a C (CTF = 1).
 */
export function elasticMomentY(section, material, { sign, Lx, Lt }) {
  const g = grossProperties(section);
  const { E, G } = material;
  const det = g.Ix * g.Iy - g.Ixy ** 2;
  const Pe = (PI2 * E * det) / (g.Iy * Lx ** 2);
  const T = G * g.J + (PI2 * E * g.Cw) / Lt ** 2;
  const Qx = (g.betaX + 2 * g.yo) * g.Ix;
  const Qy = (g.betaY + 2 * g.xo) * g.Iy;
  const beta = (g.Ix * Qy - g.Ixy * Qx) / det - 2 * g.xo;
  const b = sign === 'positive' ? beta : -beta;
  return { Pe, T, beta, Mcr: ((b + Math.sqrt(b * b + (4 * T) / Pe)) * Pe) / 2 };
}

/** Half-wavelengths over the flange width that bracket distortional buckling of the lipped flange. */
const HALF_WAVES = [2, 3, 3.7, 4.5, 5.5, 6.6, 8, 9.7, 11.8, 14.3, 18, 24];
const curves = new Map();
/**
 * Nominal strength for bending about y. Lx, Lt: unbraced lengths along the web and in twist, 0 = continuously held.
 * For a Z with unequal flanges S100 does not say how to share the reduction between the two directions, and other
 * software spreads it more evenly, so the lower of both directions is used for either sign.
 */
export function weakAxisStrength(section, material, options = {}) {
  const own = oneDirection(section, material, options);
  const { type, flangeTop, flangeBottom, lipTop, lipBottom } = section?.input ?? {};
  if (own.status !== 'COMPUTED' || type !== 'Z' || (flangeTop === flangeBottom && lipTop === lipBottom)) return own;
  const other = oneDirection(section, material, { ...options, sign: options.sign === 'negative' ? 'positive' : 'negative' });
  if (other.status !== 'COMPUTED') return other;
  return { ...(other.Mn < own.Mn ? other : own), Mno: Math.min(own.Mno, other.Mno), lowerOfBothDirections: true };
}

function oneDirection(section, material, { sign = 'positive', Lx = 0, Lt = 0 }) {
  if (section?.status !== 'COMPUTED') return missing('a valid section is required');
  if (!(Lx >= 0 && Lt >= 0)) return missing('Lx and Lt must be zero or positive');
  const g = grossProperties(section);
  const { Fy } = material;
  const Sf = sign === 'positive' ? g.SyLeft : g.SyRight;
  const My = g.Sy * Fy;
  let Fn = Fy;
  let Fcre = null;
  let clause = 'F2 (yielding)';
  if (section.closed) clause = 'F2.1.4 (Iy < Ix, no lateral-torsional buckling)';
  else if (Lx > 0 && Lt > 0) {
    Fcre = elasticMomentY(section, material, { sign, Lx, Lt }).Mcr / Sf;
    Fn = columnCurve(Fcre, Fy);
    clause = section.input.type === 'C' ? 'F2.1.2-1' : 'F2.1, Appendix 2 elastic analysis';
  }
  const local = localStrength(section, material, Fn, sign);
  if (local.status !== 'COMPUTED') return local;
  const full = Fn === Fy ? local : localStrength(section, material, Fy, sign);
  const states = [{ id: 'global', Mn: Math.min(Sf * Fn, My), clause }, { id: 'local', Mn: local.Mnl, clause: local.clause }];
  // F4: only when a lip is on the compressed face. Fcrd by finite strip, no sheeting restraint counted.
  const lips = section.closed ? [] : section.elements.filter((e) => e.role === 'lip');
  const xs = (e) => (e.x1 + e.x2) / 2;
  let distortional = null;
  if (lips.some((e) => (sign === 'positive' ? xs(e) < g.xc : xs(e) > g.xc))) {
    const key = JSON.stringify([section.input, sign, material.E, material.nu]);
    if (!curves.has(key)) {
      if (curves.size > 200) curves.clear();
      const { flangeTop, flangeBottom } = section.input;
      const b = Math.max(flangeTop, flangeBottom);
      const { distortional: found, curve } = elasticBucklingMoments(section, material, { sign, axis: 'y', halfWavelengths: HALF_WAVES.map((k) => k * b) });
      // No clear minimum: the lowest point of the range stands in for it, on the safe side.
      const low = curve.reduce((p, q) => (q.stress < p.stress ? q : p));
      curves.set(key, found.status === 'COMPUTED' ? found : { status: 'COMPUTED', moment: low.stress * Sf, halfWavelength: low.halfWavelength });
    }
    const d = curves.get(key);
    const q = Math.sqrt(d.moment / My);
    distortional = { Mnd: 1 / q <= 0.673 ? My : (1 - 0.22 * q) * q * My, Mcrd: d.moment, Fcrd: d.moment / Sf, halfWavelength: d.halfWavelength };
    states.push({ id: 'distortional', Mn: distortional.Mnd, clause: 'F4.1, Mcrd by finite strip' });
  }
  const governing = states.reduce((a, b) => (b.Mn < a.Mn ? b : a));
  return { status: 'COMPUTED', Mn: governing.Mn, governing: governing.id, clause: governing.clause, Mno: full.Mnl, states, Fcre, Fn, My, Sf, local, distortional, factor: FACTORS.flexure };
}

/** Shear along the flanges, G2.1 with kv = 5.34 for each flange flat. */
export function flangeShearStrength(section, material) {
  if (section?.status !== 'COMPUTED') return missing('a valid section is required');
  const t = section.input.thickness;
  const each = section.elements.filter((e) => e.role === 'flange').map((e) => {
    const Aw = e.length * t;
    const Vy = 0.6 * Aw * material.Fy;
    const Vcr = (Aw * 5.34 * PI2 * material.E) / (12 * (1 - material.nu ** 2) * (e.length / t) ** 2);
    const lambda = Math.sqrt(Vy / Vcr);
    return lambda <= 0.815 ? Vy : lambda <= 1.227 ? 0.815 * Math.sqrt(Vcr * Vy) : Vcr;
  });
  return { status: 'COMPUTED', Vn: each.reduce((a, b) => a + b, 0), factor: FACTORS.shear, clause: 'G2.1' };
}
