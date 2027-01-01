/**
 * Flexural-member strengths of cold-formed C, Z and closed BOX sections bent
 * about the x axis (perpendicular to the web). AISI S100-16 with S1-18, US
 * provisions. Clause sources and confirmation status: CLAUSES.md.
 *
 * Units: mm, N, MPa, N·mm. `sign` is 'positive' (top flange in compression) or
 * 'negative' (bottom flange in compression). Strengths are NOMINAL; every limit
 * state carries its own phi (LRFD) and omega (ASD).
 *
 * Bending about y is in weak-axis.mjs. Not covered: axial force, torsion, holes,
 * inelastic reserve, cold work of forming, stiffened webs, bearing stiffeners.
 */
import { live, steels } from '../materials/library.mjs';
import { grossProperties } from './geometry.mjs';
import { signatureCurve, criticalLocalDistortional } from './finite-strip.mjs';

export const STEEL = Object.freeze({ E: 203000, G: 78000, nu: 0.3 });
export const FACTORS = Object.freeze({
  flexure: Object.freeze({ phi: 0.9, omega: 1.67 }),
  shear: Object.freeze({ phi: 0.95, omega: 1.6 }),
  bendingCrippling: Object.freeze({ phi: 0.9, omega: 1.7 }),
});
/** Nominal values of the AS 1397 sheet grades of the material library (CLAUSES.md section 2), by short name: G350, G450. */
export const MATERIAL_PRESETS = live(() => Object.fromEntries(steels.filter((s) => /^AS 1397 /.test(s.grade ?? '')).map((s) => {
  const id = s.grade.slice(8); return [id, { id, Fy: s.Fy, Fu: s.Fu }];
})));

const PI2 = Math.PI ** 2;
const positive = (v) => Number.isFinite(v) && v > 0;
const missing = (reason) => ({ status: 'INPUT_REQUIRED', reason });
const outside = (reason, clause) => ({ status: 'NOT_APPLICABLE', reason, ...(clause && { clause }) });
const plate = (E, nu) => (PI2 * E) / (12 * (1 - nu * nu));

/** Available strength in the chosen method: phi Rn or Rn / omega. */
export const available = (nominal, factor, method) => (method === 'LRFD' ? factor.phi * nominal : nominal / factor.omega);

/**
 * Design Fy and Fu under A3.1. ductilityPath:
 *   'A3.1.1'  unrestricted; needs Fu/Fy >= 1.08 and declared elongation >= 10 % in 50 mm
 *   'A3.1.2'  0.9 Fy and 0.9 Fu, elongation 3 % to < 10 %
 *   'A3.2.1'  full values on ductility test evidence, purlins and girts only
 */
export function designMaterial({ Fy, Fu, E = STEEL.E, G = STEEL.G, nu = STEEL.nu, ductilityPath } = {}) {
  if (![Fy, Fu, E, G].every(positive) || !(nu >= 0 && nu < 0.5)) return missing('Fy, Fu, E and G must be positive and nu between 0 and 0.5');
  if (Fu < Fy) return missing('Fu must not be smaller than Fy');
  const ratio = Fu / Fy;
  const path = ductilityPath ?? (ratio >= 1.08 - 1e-9 ? 'A3.1.1' : 'A3.1.2');
  if (!['A3.1.1', 'A3.1.2', 'A3.2.1'].includes(path)) return missing('ductilityPath must be A3.1.1, A3.1.2 or A3.2.1');
  if (path === 'A3.1.1' && ratio < 1.08 - 1e-9) return outside(`Fu/Fy = ${ratio.toFixed(3)} is below 1.08`, 'A3.1.1');
  const factor = path === 'A3.1.2' ? 0.9 : 1;
  if (Fy * factor >= 552) return outside('Fy must be below 552 MPa for the effective width method', 'Table B4.1-1');
  const notes = {
    'A3.1.1': 'Elongation of at least 10 % in 50 mm must be documented for the supplied steel.',
    'A3.1.2': 'Fy and Fu are reduced to 90 % because full ductility was not demonstrated.',
    'A3.2.1': 'Full Fy relies on ductility tests supplied by the user; purlins and girts only.',
  };
  return { status: 'COMPUTED', Fy: Fy * factor, Fu: Fu * factor, specifiedFy: Fy, specifiedFu: Fu, E, G, nu, ductilityPath: path, assumed: ductilityPath === undefined, note: notes[path], clause: path };
}

// ---- effective width, Appendix 1 ----
export const winter = (lambda) => (lambda <= 0.673 ? 1 : (1 - 0.22 / lambda) / lambda);
export const slenderness = (w, t, f, k, m) => Math.sqrt(f / (k * plate(m.E, m.nu) * (t / w) ** 2));

export function gradientWidths(h, t, f1, f2, ratio, m) {
  // f1 > 0 compression at the compression end; f2 at the other end, compression positive.
  const psi = Math.abs(f2 / f1);
  if (f2 < 0) {
    const k = 4 + 2 * (1 + psi) ** 3 + 2 * (1 + psi);
    const be = h * winter(slenderness(h, t, f1, k, m));
    const b1 = be / (3 + psi);
    const b2 = ratio <= 4 + 1e-6 ? (psi > 0.236 ? be / 2 : be - b1) : be / (1 + psi) - b1;
    return { k, be, b1, b2, compression: h / (1 + psi) };
  }
  const k = 4 + 2 * (1 - psi) ** 3 + 2 * (1 - psi);
  const be = h * winter(slenderness(h, t, f1, k, m));
  const b1 = be / (3 - psi);
  return { k, be, b1, b2: be - b1, compression: h };
}

/** Lip in compression. fCorner at the flange end, fTip at the free end. */
function lipWidth(d, t, fCorner, fTip, m) {
  if (fTip >= 0) {
    const psi = fTip / fCorner;
    const k = 0.578 / (psi + 0.34);
    return { k, ds: d * winter(slenderness(d, t, fCorner, k, m)) };
  }
  const psi = Math.abs(fTip / fCorner);
  if (psi >= 1) return { k: null, ds: d };
  const k = 1.7 + 5 * psi + 17.1 * psi ** 2;
  const lambda = slenderness(d, t, fCorner, k, m);
  const rho = lambda <= 0.673 ? 1 : Math.min(1, ((1 - psi) * (1 - 0.22 / lambda)) / lambda + psi);
  return { k, ds: d * rho };
}

export function lippedFlange(w, t, f, D, d, theta, dsFull, m) {
  const S = 1.28 * Math.sqrt(m.E / f);
  if (w / t <= 0.328 * S) return { k: null, RI: 1, Ia: 0, S, b: w, b1: w / 2, b2: w / 2, ds: dsFull };
  const Ia = t ** 4 * Math.min(399 * (w / t / S - 0.328) ** 3, 115 * (w / t / S) + 5);
  const Is = (d ** 3 * t * Math.sin(theta) ** 2) / 12;
  const RI = Math.min(1, Is / Ia);
  const n = Math.max(1 / 3, 0.582 - w / t / (4 * S));
  const k = Math.min(4, (D / w <= 0.25 ? 3.57 : 4.82 - (5 * D) / w) * RI ** n + 0.43);
  const b = w * winter(slenderness(w, t, f, k, m));
  const b1 = (b / 2) * RI;
  return { k, RI, Ia, Is, S, b, b1, b2: b - b1, ds: dsFull * RI };
}

const arcPieces = (e) => {
  const steps = 48;
  const step = (e.sweepDeg * Math.PI) / 180 / steps;
  return Array.from({ length: steps }, (_, i) => {
    const a = (e.startDeg * Math.PI) / 180 + (i + 0.5) * step;
    return { A: Math.abs(step) * e.radius * e.thickness, y: e.cy + e.radius * Math.sin(a), own: 0 };
  });
};
/** Part of a flat from distance a to b, measured from the end nearest `fromY` or the end stated. */
const flatPiece = (e, a, b) => {
  const u = (s) => e.y1 + ((e.y2 - e.y1) * s) / e.length;
  const L = Math.max(0, b - a);
  const dy = u(b) - u(a);
  const cos2 = L ? 1 - (dy / L) ** 2 : 0;
  return { A: L * e.thickness, y: (u(a) + u(b)) / 2, own: (L * e.thickness * (dy * dy + e.thickness ** 2 * cos2)) / 12 };
};

/** Table B4.1-1: an edge-stiffened flange may exceed w/t = 60 only when the lip is stiff enough, Is >= Ia. Null when met. */
export const stiffenerLimit = (e, t, { RI }) => (e.length / t > 60 && RI < 1 - 1e-9 ? `flange w/t = ${(e.length / t).toFixed(0)} > 60 with a lip that is too small (Is < Ia)` : null);

/** B4.1 limits for the effective width method that need no stress. Returns null when all are met. */
export function widthLimits(section) {
  const { input, elements, closed } = section;
  const t = input.thickness;
  const fail = [];
  if (input.insideRadius / t > 10) fail.push('R/t > 10');
  for (const e of elements) {
    if (e.role === 'web' && e.length / t > 200) fail.push(`h/t = ${(e.length / t).toFixed(0)} > 200 for an unreinforced web`);
    if (e.role === 'flange') {
      const side = e.id.endsWith('top') ? 'Top' : 'Bottom';
      const lipped = !closed && input[`lip${side}`] > 0;
      const limit = closed ? 500 : lipped ? 90 : 60;
      if (e.length / t > limit) fail.push(`flange w/t = ${(e.length / t).toFixed(0)} > ${limit}`);
      if (lipped && input[`lip${side}`] / input[`flange${side}`] > 0.7) fail.push('lip/flange > 0.7');
    }
  }
  return fail.length ? [...new Set(fail)].join('; ') : null;
}

/**
 * Effective section at extreme compression fibre stress f (Appendix 1).
 * Se refers to the extreme compression fibre, Set to the extreme tension fibre.
 */
export function effectiveSection(section, material, f, sign = 'positive') {
  if (section?.status !== 'COMPUTED') return missing('a valid section is required');
  if (!positive(f)) return missing('stress f must be positive');
  if (!['positive', 'negative'].includes(sign)) return missing('sign must be positive or negative');
  const limit = widthLimits(section);
  if (limit) return outside(limit, 'Table B4.1-1');
  const { elements, closed, input } = section;
  const t = input.thickness;
  const H = section.bounds.height;
  const up = sign === 'positive';
  const side = up ? 'top' : 'bottom';
  const Side = up ? 'Top' : 'Bottom';
  const gross = grossProperties(section);
  const flange = elements.find((e) => e.id === `flange-${side}`);
  const lip = elements.find((e) => e.id === `lip-${side}`);
  const flangeOut = closed ? input.width : input[`flange${Side}`];
  const theta = ((input.lipAngleDeg ?? 90) * Math.PI) / 180;
  if (lip) {
    const D = input[`lip${Side}`];
    if (theta < (40 * Math.PI) / 180 - 1e-9 || theta > (140 * Math.PI) / 180 + 1e-9) return outside('lip angle outside 40 to 140 degrees', '1.3');
    if (D / flange.length > 0.8) return outside('D/w > 0.8', 'Table 1.3-1');
  }
  let yc = gross.yc;
  let weakLip = null;
  let out;
  for (let i = 0; i < 200; i += 1) {
    const c = up ? H - yc : yc; // extreme compression fibre distance
    const stress = (y) => (f * (up ? y - yc : yc - y)) / c;
    const pieces = [];
    const detail = {};
    for (const e of elements) {
      if (e.kind === 'arc') { pieces.push(...arcPieces(e)); continue; }
      if (e.role === 'web') {
        const upward = e.y2 > e.y1;
        const compressionAtStart = upward !== up; // start is the compression end
        const [yC, yT] = compressionAtStart ? [e.y1, e.y2] : [e.y2, e.y1];
        const w = gradientWidths(e.length, t, stress(yC), stress(yT), H / flangeOut, material);
        const part = (a, b) => (compressionAtStart ? flatPiece(e, a, b) : flatPiece(e, e.length - b, e.length - a));
        const full = w.b1 + w.b2 >= w.compression || w.be >= e.length;
        if (full) pieces.push(part(0, e.length));
        else pieces.push(part(0, w.b1), part(w.compression - w.b2, e.length));
        detail[e.id] = { ...w, full };
        continue;
      }
      if (e !== flange && e !== lip) { pieces.push(flatPiece(e, 0, e.length)); continue; }
      if (e === flange) {
        const fe = stress(e.y1);
        if (closed) {
          const b = e.length * winter(slenderness(e.length, t, fe, 4, material));
          pieces.push(flatPiece(e, 0, b / 2), flatPiece(e, e.length - b / 2, e.length));
          detail.flange = { k: 4, b };
        } else if (!lip) {
          const b = e.length * winter(slenderness(e.length, t, fe, 0.43, material));
          pieces.push(flatPiece(e, 0, b)); // y is constant along the flange
          detail.flange = { k: 0.43, b };
        } else {
          const [yCorner, yTip] = Math.abs(lip.y1 - flange.y1) < Math.abs(lip.y2 - flange.y1) ? [lip.y1, lip.y2] : [lip.y2, lip.y1];
          const l = lipWidth(lip.length, t, stress(yCorner), stress(yTip), material);
          const r = lippedFlange(e.length, t, fe, input[`lip${Side}`], lip.length, theta, l.ds, material);
          weakLip = stiffenerLimit(e, t, r);
          pieces.push(flatPiece(e, 0, r.b1), flatPiece(e, e.length - r.b2, e.length));
          const nearStart = yCorner === lip.y1;
          pieces.push(nearStart ? flatPiece(lip, 0, r.ds) : flatPiece(lip, lip.length - r.ds, lip.length));
          detail.flange = r;
          detail.lip = { ...l, reduced: r.ds };
        }
      }
    }
    const A = pieces.reduce((s, p) => s + p.A, 0);
    const y = pieces.reduce((s, p) => s + p.A * p.y, 0) / A;
    const Ix = pieces.reduce((s, p) => s + p.own + p.A * (p.y - y) ** 2, 0);
    out = { A, yc: y, Ix, detail };
    if (Math.abs(y - yc) < 1e-9 * H) break;
    yc = y;
  }
  if (weakLip) return outside(weakLip, 'Table B4.1-1');
  const comp = up ? H - out.yc : out.yc;
  return { status: 'COMPUTED', f, sign, ...out, Se: out.Ix / comp, Set: out.Ix / (H - comp), clause: 'Appendix 1: 1.1, 1.1.2, 1.2, 1.3' };
}

// ---- global buckling, F2 ----
/**
 * Elastic lateral-torsional buckling moment of an open section bent about x, both ends
 * simply supported and free to warp, uniform moment (F2.1.5 and Appendix 2 allow an
 * elastic analysis). Classical thin-walled beam theory with free biaxial bending:
 *   T - k beta M - M^2 / Pe = 0 (k = 1 top flange compressed, -1 bottom),  Pe = pi^2 E (Ix Iy - Ixy^2) / (Ix Ly^2),
 *   T = G J + pi^2 E Cw / Lt^2,   beta = integral(sigma/M r^2 dA) - 2 yo.
 * Verified against the finite strip module at long half-wavelengths.
 */
export function elasticLateralTorsionalTerms(section, material, { sign = 'positive', Ly, Lt = Ly }) {
  const g = grossProperties(section);
  const { E, G } = material;
  const det = g.Ix * g.Iy - g.Ixy ** 2;
  const Pe = (PI2 * E * det) / (g.Ix * Ly ** 2);
  const T = G * g.J + (PI2 * E * g.Cw) / Lt ** 2;
  const Qx = (g.betaX + 2 * g.yo) * g.Ix;
  const Qy = (g.betaY + 2 * g.xo) * g.Iy;
  const beta = (g.Iy * Qx - g.Ixy * Qy) / det - 2 * g.yo;
  const b = sign === 'positive' ? -beta : beta;
  return { Pe, T, beta, Mcr: ((b + Math.sqrt(b * b + (4 * T) / Pe)) * Pe) / 2 };
}
export const elasticLateralTorsionalMoment = (section, material, options) => elasticLateralTorsionalTerms(section, material, options).Mcr;

export function globalFlexure(section, material, { sign = 'positive', Lb = 0, Lt = Lb, Cb = 1, zEquation = 'ELASTIC' } = {}) {
  if (section?.status !== 'COMPUTED') return missing('a valid section is required');
  if (!(Lb >= 0 && Lt >= 0) || !positive(Cb)) return missing('Lb and Lt must be zero or positive and Cb positive');
  const g = grossProperties(section);
  const { Fy, E, G } = material;
  const Sf = sign === 'positive' ? g.SxTop : g.SxBottom;
  const My = Math.min(g.SxTop, g.SxBottom) * Fy;
  const done = (Fcre, Fn, clause, terms) => ({ status: 'COMPUTED', ...(terms && { terms }), Fcre, Fn: Math.min(Fn, My / Sf), Mne: Math.min(Sf * Fn, My), My, Sf, Lb, Lt, Cb, clause });
  if (Lb === 0 && Lt === 0) return done(null, Fy, 'F2 (continuously braced)');
  const { type, depth, flangeTop, flangeBottom, lipTop, lipBottom, thickness: t } = section.input;
  if (type === 'BOX') {
    const L = Math.max(Lb, Lt);
    const root = Math.PI * Math.sqrt(E * G * g.J * g.Iy);
    if (L <= (0.36 * Cb * root) / (Fy * Sf)) return done(null, Fy, 'F2.1.4-1');
    const Fcre = (Cb * root) / (L * Sf);
    return done(Fcre, columnCurve(Fcre, Fy), 'F2.1.4-2');
  }
  if (Lb === 0 || Lt === 0) return done(null, Fy, 'F2 (lateral or twist movement fully restrained)');
  const unequal = flangeTop !== flangeBottom || lipTop !== lipBottom;
  let Fcre;
  if (unequal || (type === 'Z' && zEquation === 'ELASTIC')) {
    const terms = elasticLateralTorsionalTerms(section, material, { sign, Ly: Lb, Lt });
    Fcre = (Cb * terms.Mcr) / Sf;
    return done(Fcre, columnCurve(Fcre, Fy), unequal ? 'F2.1.5, elastic analysis' : 'F2.1, Appendix 2 elastic analysis', terms);
  }
  if (type === 'Z' && zEquation === 'F2.1.3-2') {
    Fcre = (Cb * PI2 * E * depth * (g.Iy / 2)) / (2 * Sf * Lb ** 2);
  } else {
    const ey = (PI2 * E) / (Lb / g.ry) ** 2;
    const st = (G * g.J + (PI2 * E * g.Cw) / Lt ** 2) / (g.A * g.ro ** 2);
    Fcre = (Cb * g.ro * g.A * Math.sqrt(ey * st)) / Sf / (type === 'Z' ? 2 : 1);
  }
  return done(Fcre, columnCurve(Fcre, Fy), type === 'Z' ? zEquation : 'F2.1.1-1');
}
export const columnCurve = (Fcre, Fy) => {
  if (Fcre >= 2.78 * Fy) return Fy;
  return Fcre > 0.56 * Fy ? (10 / 9) * Fy * (1 - (10 * Fy) / (36 * Fcre)) : Fcre;
};

// ---- distortional buckling, F4 with Appendix 2, 2.3.3.3 ----
export function distortionalFlexure(section, material, { sign = 'positive', Lm = Infinity, kPhi = 0, Mcrd: given } = {}) {
  if (section?.status !== 'COMPUTED') return missing('a valid section is required');
  const { input } = section;
  const Side = sign === 'positive' ? 'Top' : 'Bottom';
  if (input.type === 'BOX') return outside('closed section', 'F4');
  if (!(input[`lip${Side}`] > 0)) return outside('no edge stiffener on the compression flange', 'F4');
  if (!(Lm > 0) || !(kPhi >= 0)) return missing('Lm must be positive and kPhi zero or positive');
  const g = grossProperties(section);
  const { E, G, nu, Fy } = material;
  const Sf = sign === 'positive' ? g.SxTop : g.SxBottom;
  const My = Math.min(g.SxTop, g.SxBottom) * Fy;
  let Mcrd = given;
  let L = null;
  let Fcrd = null;
  let terms = null;
  if (Mcrd === undefined) {
    const t = input.thickness;
    const ho = input.depth;
    const angle = ((input.lipAngleDeg ?? 90) * Math.PI) / 180;
    // Mid-line flange and lip; at 90 degrees these are out-to-out less t and t/2.
    const b = input[`flange${Side}`] - t;
    const d = input[`lip${Side}`] - t / 2;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const n = 12 * (b + d);
    const Af = (b + d) * t;
    const Jf = ((b + d) * t ** 3) / 3;
    const Ixf = (t * (t * t * b * b + 4 * b * d ** 3 * s * s + t * t * b * d + d ** 4 * s * s)) / n;
    const Iyf = (t * (b ** 4 + 4 * d * b ** 3 + 6 * d * d * b * b * c + 4 * d ** 3 * b * c * c + d ** 4 * c * c)) / n;
    // Full line integral; the printed Ixyf omits the lip's own product of inertia for a sloping lip (CLAUSES.md, section 7).
    const Ixyf = (t * d * d * s * (3 * b * b + 4 * b * d * c + d * d * c)) / (12 * (b + d));
    const xo = (b * b - d * d * c) / (2 * (b + d));
    const hx = -(b * b + 2 * d * b + d * d * c) / (2 * (b + d));
    const yo = (-d * d * s) / (2 * (b + d));
    const arm = xo - hx;
    const warp = Ixf * arm ** 2 - (Ixyf ** 2 / Iyf) * arm ** 2;
    const Lcrd = (((4 * Math.PI ** 4 * ho * (1 - nu * nu)) / t ** 3) * warp + (Math.PI ** 4 * ho ** 4) / 720) ** 0.25;
    L = Math.min(Lcrd, Lm);
    const q = Math.PI / L;
    // Stress gradient on the web, from the full section.
    const far = sign === 'positive' ? g.yc / (ho - g.yc) : (ho - g.yc) / g.yc;
    const xi = 1 + far;
    const kfe = q ** 4 * E * warp + q ** 2 * G * Jf;
    const kwe = ((E * t ** 3) / (12 * (1 - nu * nu))) * (3 / ho + (q ** 2 * 19 * ho) / 60 + (q ** 4 * ho ** 3) / 240);
    const kfg = q ** 2 * (Af * (arm ** 2 * (Ixyf / Iyf) ** 2 - 2 * yo * arm * (Ixyf / Iyf) + hx * hx + yo * yo) + Ixf + Iyf);
    const r = L / ho;
    const kwg = ((ho * t * PI2) / 13440)
      * ((45360 * (1 - xi) + 62160) * r ** 2 + 448 * PI2 + (53 + 3 * (1 - xi)) * Math.PI ** 4 / r ** 2)
      / (Math.PI ** 4 + 28 * PI2 * r ** 2 + 420 * r ** 4);
    Fcrd = (kfe + kwe + kPhi) / (kfg + kwg);
    terms = { kfe, kwe, kPhi, kfg, kwg };
    Mcrd = Sf * Fcrd;
  } else if (!positive(Mcrd)) return missing('Mcrd must be positive');
  const lambda = Math.sqrt(My / Mcrd);
  const q = Math.sqrt(Mcrd / My);
  return { status: 'COMPUTED', Mnd: lambda <= 0.673 ? My : (1 - 0.22 * q) * q * My, My, Mcrd, Fcrd, lambda, L, ...(terms && { terms }), clause: given === undefined ? 'F4.1, 2.3.3.3 (beta = 1.0)' : 'F4.1, Mcrd by finite strip' };
}

/** Elastic local and distortional moments from the finite strip method. */
export function elasticBucklingMoments(section, material, { sign = 'positive', halfWavelengths, axis = 'x' } = {}) {
  if (section?.status !== 'COMPUTED') return missing('a valid section is required');
  const g = grossProperties(section);
  const H = section.bounds.height;
  const nodes = [];
  const add = (x, y) => (nodes.push({ x, y }), nodes.length - 1);
  const strips = [];
  let last = add(section.elements[0].x1, section.elements[0].y1);
  section.elements.forEach((e, index) => {
    const n = e.kind === 'arc' ? 3 : e.role === 'lip' ? 3 : e.role === 'web' ? 10 : 6;
    for (let k = 1; k <= n; k += 1) {
      let next;
      if (section.closed && index === section.elements.length - 1 && k === n) next = 0;
      else if (e.kind === 'arc') {
        const a = ((e.startDeg + (e.sweepDeg * k) / n) * Math.PI) / 180;
        next = add(e.cx + e.radius * Math.cos(a), e.cy + e.radius * Math.sin(a));
      } else next = add(e.x1 + ((e.x2 - e.x1) * k) / n, e.y1 + ((e.y2 - e.y1) * k) / n);
      strips.push({ i: last, j: next, t: e.thickness });
      last = next;
    }
  });
  const up = sign === 'positive';
  const weak = axis === 'y'; // positive compresses the left face, x = 0
  const c = weak ? (up ? g.xc : section.bounds.width - g.xc) : up ? H - g.yc : g.yc;
  const stressAtNode = nodes.map((p) => (weak ? (up ? g.xc - p.x : p.x - g.xc) : up ? p.y - g.yc : g.yc - p.y) / c);
  const lengths = halfWavelengths ?? Array.from({ length: 45 }, (_, i) => 0.2 * H * (75 ** (i / 44)));
  const curve = signatureCurve({ nodes, strips, stressAtNode, E: material.E, nu: material.nu, halfWavelengths: lengths });
  if (!Array.isArray(curve)) return curve;
  const S = weak ? (up ? g.SyLeft : g.SyRight) : up ? g.SxTop : g.SxBottom;
  const critical = criticalLocalDistortional(curve);
  const moment = (m) => (m?.status === 'COMPUTED' ? { ...m, stress: m.loadFactor, moment: m.loadFactor * S } : m);
  return { status: critical.status, local: moment(critical.local), distortional: moment(critical.distortional), curve: curve.map(({ halfWavelength, loadFactor }) => ({ halfWavelength, stress: loadFactor })), clause: 'Appendix 2, 2.2 (finite strip)' };
}

/** Governing nominal flexural strength: F2, F3 and F4. method: 'EWM' or 'DSM'. */
export function flexuralStrength(section, material, options = {}) {
  const { analysisMethod = 'EWM', sign = 'positive' } = options;
  if (!['EWM', 'DSM'].includes(analysisMethod)) return missing('analysisMethod must be EWM or DSM');
  const global = globalFlexure(section, material, options);
  if (global.status !== 'COMPUTED') return global;
  let local;
  let distortional;
  let Mno; // F3 at Fn = Fy, used by H2 and H3
  if (analysisMethod === 'EWM') {
    const at = (Fn) => {
      const e = effectiveSection(section, material, Fn, sign);
      return e.status === 'COMPUTED' ? { status: 'COMPUTED', Mnl: Math.min(e.Se * Fn, e.Set * material.Fy), effective: e, clause: 'F3.1-1' } : e;
    };
    local = at(global.Fn);
    if (local.status !== 'COMPUTED') return local;
    const full = at(material.Fy);
    Mno = full.Mnl;
    distortional = distortionalFlexure(section, material, options);
  } else {
    const buckling = options.buckling ?? elasticBucklingMoments(section, material, { sign });
    if (buckling.local?.status !== 'COMPUTED') return { status: 'REVIEW_REQUIRED', reason: 'no reliable local buckling minimum on the signature curve', buckling };
    const Mcrl = buckling.local.moment;
    const curve = (M) => {
      const q = (Mcrl / M) ** 0.4;
      return Math.sqrt(M / Mcrl) <= 0.776 ? M : (1 - 0.15 * q) * q * M;
    };
    local = { status: 'COMPUTED', Mnl: curve(global.Mne), Mcrl, lambda: Math.sqrt(global.Mne / Mcrl), clause: 'F3.2.1' };
    Mno = curve(global.My);
    const needs = distortionalFlexure(section, material, { sign });
    if (needs.status !== 'COMPUTED') distortional = needs;
    else if (buckling.distortional?.status === 'COMPUTED') distortional = distortionalFlexure(section, material, { sign, Mcrd: buckling.distortional.moment });
    else distortional = distortionalFlexure(section, material, options);
  }
  if (!['COMPUTED', 'NOT_APPLICABLE'].includes(distortional.status)) return distortional;
  const states = [
    { id: 'global', Mn: global.Mne, clause: global.clause },
    { id: 'local', Mn: local.Mnl, clause: local.clause },
    ...(distortional.status === 'COMPUTED' ? [{ id: 'distortional', Mn: distortional.Mnd, clause: distortional.clause }] : []),
  ];
  const governing = states.reduce((a, b) => (b.Mn < a.Mn ? b : a));
  return { status: 'COMPUTED', Mn: governing.Mn, governing: governing.id, Mno, states, global, local, distortional, factor: FACTORS.flexure, analysisMethod, clause: 'F1' };
}

// ---- shear, G2 ----
export function shearStrength(section, material) {
  if (section?.status !== 'COMPUTED') return missing('a valid section is required');
  const webs = section.elements.filter((e) => e.role === 'web');
  const t = section.input.thickness;
  const h = webs[0].length;
  if (h / t > 200) return outside(`h/t = ${(h / t).toFixed(0)} > 200 for an unreinforced web`, 'Table B4.1-1');
  const Aw = h * t;
  const Vy = 0.6 * Aw * material.Fy;
  const Vcr = (Aw * plate(material.E, material.nu) * 5.34) / (h / t) ** 2;
  const lambda = Math.sqrt(Vy / Vcr);
  const one = lambda <= 0.815 ? Vy : lambda <= 1.227 ? 0.815 * Math.sqrt(Vcr * Vy) : Vcr;
  return { status: 'COMPUTED', Vn: webs.length * one, perWeb: one, webs: webs.length, Vy, Vcr, lambda, h, kv: 5.34, factor: FACTORS.shear, clause: 'G2.1' };
}

// ---- web crippling, G5: [C, CR, CN, Ch, omega, phi, max R/t] ----
const UNLIPPED = { EOF: [4, 0.4, 0.6, 0.03, 1.8, 0.85, 2], IOF: [13, 0.32, 0.1, 0.01, 1.8, 0.85, 1], ETF: [2, 0.11, 0.37, 0.01, 2, 0.75, 1], ITF: [13, 0.47, 0.25, 0.04, 1.9, 0.8, 1] };
const CRIPPLING = Object.freeze({
  C: {
    fastened: { EOF: [4, 0.14, 0.35, 0.02, 1.75, 0.85, 9], IOF: [13, 0.23, 0.14, 0.01, 1.65, 0.9, 5], ETF: [7.5, 0.08, 0.12, 0.048, 1.75, 0.85, 12], ITF: [20, 0.1, 0.08, 0.031, 1.75, 0.85, 12] },
    unfastened: { EOF: [4, 0.14, 0.35, 0.02, 1.85, 0.8, 5], IOF: [13, 0.23, 0.14, 0.01, 1.65, 0.9, 5], ETF: [13, 0.32, 0.05, 0.04, 1.65, 0.9, 3], ITF: [24, 0.52, 0.15, 0.001, 1.9, 0.8, 3] },
  },
  Z: {
    fastened: { EOF: [4, 0.14, 0.35, 0.02, 1.75, 0.85, 9], IOF: [13, 0.23, 0.14, 0.01, 1.65, 0.9, 5.5], ETF: [9, 0.05, 0.16, 0.052, 1.75, 0.85, 12], ITF: [24, 0.07, 0.07, 0.04, 1.85, 0.8, 12] },
    unfastened: { EOF: [5, 0.09, 0.02, 0.001, 1.8, 0.85, 5], IOF: [13, 0.23, 0.14, 0.01, 1.65, 0.9, 5], ETF: [13, 0.32, 0.05, 0.04, 1.65, 0.9, 3], ITF: [24, 0.52, 0.15, 0.001, 1.9, 0.8, 3] },
  },
});

/**
 * overhang: length from the edge of the bearing to the end of the member, for G5-2 on an EOF reaction of a C or Z.
 * loadCase EOF, IOF, ETF or ITF. BOX needs boxAsSingleWebs: true (an assumption, not a G5 row). */
export function webCripplingStrength(section, material, { loadCase, bearingLength: N, fastened, flange = 'bottom', boxAsSingleWebs = false, overhang = 0 } = {}) {
  if (section?.status !== 'COMPUTED') return missing('a valid section is required');
  if (!['EOF', 'IOF', 'ETF', 'ITF'].includes(loadCase)) return missing('loadCase must be EOF, IOF, ETF or ITF');
  if (typeof fastened !== 'boolean') return missing('state whether the flange is fastened to the support');
  if (!positive(N)) return missing('bearing length is required');
  if (N < 19) return outside('bearing length below 19 mm', 'G5');
  const { type, thickness: t, insideRadius: R, depth } = section.input;
  const webs = section.elements.filter((e) => e.role === 'web');
  const h = webs[0].length;
  let row;
  let assumption;
  if (type === 'BOX') {
    if (!boxAsSingleWebs) return outside('Tables G5-1 to G5-5 have no closed box; an engineer must accept a rational analysis', 'A1.2(c)');
    const [C, CR, CN, Ch, omega, phi, limit] = CRIPPLING.C[fastened ? 'fastened' : 'unfastened'][loadCase];
    row = [C, CR, CN, Ch, Math.max(omega, 2), Math.min(phi, 0.8), limit];
    assumption = 'Each box web is treated as a single C web with the A1.2(c) factors.';
  } else if (section.input[flange === 'top' ? 'lipTop' : 'lipBottom'] > 0) {
    row = CRIPPLING[type][fastened ? 'fastened' : 'unfastened'][loadCase];
  } else {
    if (fastened) return outside('no fastened row for unlipped flanges', `Table G5-${type === 'C' ? 2 : 3}`);
    row = UNLIPPED[loadCase];
  }
  const [C, CR, CN, Ch, omega, phi, limit] = row;
  const table = type === 'Z' ? 'Table G5-3' : 'Table G5-2';
  const bad = [];
  if (R / t > limit) bad.push(`R/t = ${(R / t).toFixed(2)} > ${limit}`);
  if (h / t > 200) bad.push('h/t > 200');
  if (N / t > 210) bad.push('N/t > 210');
  if (N / h > 2) bad.push('N/h > 2');
  if (type !== 'Z' && fastened && loadCase === 'ITF' && depth < 110) bad.push('depth < 110 mm');
  if (bad.length) return outside(bad.join('; '), table);
  const perWeb = C * t * t * material.Fy * (1 - CR * Math.sqrt(R / t)) * (1 + CN * Math.sqrt(N / t)) * (1 - Ch * Math.sqrt(h / t));
  // G5-2: an overhang raises the end strength, never above the interior one.
  const ratio = overhang / h;
  if (loadCase === 'EOF' && type !== 'BOX' && ratio >= 0.5 && ratio <= 1.5 + 1e-9 && h / t <= 154) {
    const alpha = (1.34 * ratio ** 0.26) / (0.009 * (h / t) + 0.3);
    const interior = webCripplingStrength(section, material, { loadCase: 'IOF', bearingLength: N, fastened, flange });
    const Pnc = interior.status === 'COMPUTED' ? Math.min(alpha * perWeb, interior.Pn) : 0;
    if (Pnc > perWeb) return { status: 'COMPUTED', Pn: Pnc, perWeb: Pnc, webs: 1, loadCase, fastened, coefficients: { C, CR, CN, Ch }, overhang: { length: overhang, alpha, base: perWeb, capped: Pnc < alpha * perWeb - 1e-9 }, factor: { phi, omega }, clause: `G5-2, ${table}` };
  }
  return { status: 'COMPUTED', Pn: perWeb * webs.length, perWeb, webs: webs.length, loadCase, fastened, coefficients: { C, CR, CN, Ch }, factor: { phi, omega }, clause: `G5-1, ${table}`, ...(assumption && { assumption }) };
}

// ---- interaction, Chapter H ----
/** H2-1, unreinforced web. M, V are required strengths for `method`. */
export function bendingShear({ M, V, Mno, Vn, method }) {
  const ratio = Math.hypot(M / available(Mno, FACTORS.flexure, method), V / available(Vn, FACTORS.shear, method));
  return { status: 'COMPUTED', ratio, clause: 'H2-1' };
}
/** H1.2-1 without axial force. Mx, My are required and Max, May available strengths. */
export function biaxialBending({ Mx, My, Max, May }) {
  return { status: 'COMPUTED', ratio: Math.abs(Mx) / Max + Math.abs(My) / May, clause: 'H1.2-1' };
}
/** H3-1 single web, H3-3 two nested Z. Ratios use NOMINAL strengths; result is normalised to 1. */
export function bendingCrippling({ M, P, Mno, Pn, method, nestedZ = false }) {
  const [a, b] = nestedZ ? [0.86, 1.65] : [0.91, 1.33];
  const limit = available(b, FACTORS.bendingCrippling, method);
  const value = (a * Math.abs(P)) / Pn + Math.abs(M) / Mno;
  return { status: 'COMPUTED', value, limit, ratio: value / limit, clause: nestedZ ? 'H3-3' : 'H3-1' };
}
