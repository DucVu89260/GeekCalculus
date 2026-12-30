/**
 * Linear elastic Euler-Bernoulli analysis of simple, continuous and continuous
 * lapped beams bending in ONE plane. Original implementation of the classical
 * force (three-moment) method for piecewise constant EI; every internal force
 * and deflection is an exact piecewise polynomial, not a mesh approximation.
 *
 * Units: mm, N, MPa, N/mm, N·mm, rad.
 * Signs: loads positive DOWN; reactions positive UP; V = sum of upward forces
 *   left of the cut; M positive sagging; deflection positive UP (y axis up).
 * Indices are 0-based. Span i lies between supports i and i+1. x is measured
 *   from the left end of the beam, including any left overhang.
 *
 * analyzeBeam(input):
 *   scheme          'SIMPLE' | 'CONTINUOUS' | 'CONTINUOUS_LAPPED'
 *   spans           [L0, L1, ...]
 *   overhangLeft, overhangRight   default 0
 *   elasticModulus  E
 *   inertia         number, or one value per span (one member per span)
 *   deflectionInertia  optional, same form; used for the deflection group only
 *   laps            [{support, left, right, inertiaFactor?}] one per interior support
 *   lapInertiaFactor   default 1: I_lap = factor * (I_left + I_right)
 *   selfWeight      {weightPerLength} or {area, unitWeight}; values may be per span
 *   loadCases       {id: {selfWeight?: boolean, loads: [
 *                     {type:'uniform', w, x1?, x2?, span?},
 *                     {type:'trapezoidal', w1, w2, x1, x2, span?},
 *                     {type:'point', P, x, span?}]}}   (bearingLength and fastened are read by beam-check.mjs)
 *                   With `span`, positions are local to that span.
 *   combinations    {LRFD: [{id, factors:{caseId: factor}, reference?}], ASD: [...], deflection: [...]}
 *   intermediateSupports   more knife-edge supports in mm from the left end, for bending in the plane in which
 *                   brace points hold the beam. Members and laps still follow `spans`; the results then use one
 *                   zone and one reaction per actual support.
 *   divisionsPerSpan   regular output stations, default 20
 *   extraStations      more output positions in mm from the left end
 */

export const SCHEMES = Object.freeze(['SIMPLE', 'CONTINUOUS', 'CONTINUOUS_LAPPED']);
export const COMBINATION_GROUPS = Object.freeze(['LRFD', 'ASD', 'deflection']);

const REFERENCES = Object.freeze([
  Object.freeze({ topic: 'Internal forces and deflections', basis: 'Euler-Bernoulli theory: v\'\' = M/EI, dM/dx = V, dV/dx = -q; three-moment slope compatibility at interior supports' }),
  Object.freeze({ topic: 'Loads and load combinations', basis: 'AISI S100-16 Chapter B; factors are supplied by the caller with their own reference' }),
  Object.freeze({ topic: 'Serviceability', basis: 'AISI S100-16 Chapter L; the caller supplies the inertia for the service load level' }),
]);

class InputError extends Error {
  constructor(status, reason) { super(reason); this.status = status; }
}
const required = (reason) => { throw new InputError('INPUT_REQUIRED', reason); };
const unsupported = (reason) => { throw new InputError('NOT_APPLICABLE', reason); };
const finite = (v, name) => (Number.isFinite(v) ? v : required(`${name} must be a finite number`));
const positive = (v, name) => (finite(v, name) > 0 ? v : required(`${name} must be greater than zero`));
const nonNegative = (v, name) => (finite(v, name) >= 0 ? v : required(`${name} must not be negative`));
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const sum = (list) => list.reduce((a, b) => a + b, 0);

// ---- polynomials: coefficient arrays, ascending powers of local s (mm) ----
const evaluate = (p, s) => p.reduceRight((acc, c) => acc * s + c, 0);
const derivative = (p) => p.slice(1).map((c, i) => c * (i + 1));
const integral = (p, c0 = 0) => [c0, ...p.map((c, i) => c / (i + 1))];
const multiply = (p, q) => {
  const out = new Array(p.length + q.length - 1).fill(0);
  p.forEach((a, i) => q.forEach((b, j) => { out[i + j] += a * b; }));
  return out;
};

/** Sign-change and end-point zeros on [0, h]. Values within eps count as zero. */
function zeros(p, h, eps) {
  if (p.every((c, k) => Math.abs(c) * h ** k <= eps)) return []; // identically zero
  if (p.length < 2) return [];
  const cuts = [0, ...zeros(derivative(p), h, 0), h];
  const out = [];
  for (let i = 0; i < cuts.length; i += 1) {
    if (Math.abs(evaluate(p, cuts[i])) <= eps) out.push(cuts[i]);
    if (i === cuts.length - 1) break;
    let a = cuts[i];
    let b = cuts[i + 1];
    const fa = evaluate(p, a);
    const fb = evaluate(p, b);
    if (Math.abs(fa) <= eps || Math.abs(fb) <= eps || fa * fb > 0) continue;
    for (let k = 0; k < 200; k += 1) {
      const m = (a + b) / 2;
      if (m <= a || m >= b) break;
      if (evaluate(p, m) * fa > 0) a = m; else b = m;
    }
    out.push((a + b) / 2);
  }
  return out;
}

function uniqueSorted(values, tol) {
  const out = [];
  for (const v of [...values].sort((a, b) => a - b)) {
    if (!out.length || v - out[out.length - 1] > tol) out.push(v);
  }
  return out;
}

// ---- input ----
function perSpan(value, count, name) {
  if (value === undefined || value === null) required(`${name} is required`);
  const list = Array.isArray(value) ? value : new Array(count).fill(value);
  if (list.length !== count) required(`${name} needs one value per span (${count})`);
  return list.map((v, i) => positive(v, `${name}[${i}]`));
}

function readLaps(input, spans, factor) {
  const interior = spans.length - 1;
  const given = input.laps ?? [];
  if (!Array.isArray(given)) required('laps must be an array');
  if (input.scheme !== 'CONTINUOUS_LAPPED') {
    if (given.length) required(`laps are only valid for scheme CONTINUOUS_LAPPED, not ${input.scheme}`);
    return [];
  }
  const laps = new Array(interior).fill(null);
  given.forEach((lap, i) => {
    if (!isObject(lap)) required(`laps[${i}] must be an object`);
    const j = lap.support;
    if (!Number.isInteger(j) || j < 1 || j > interior) required(`laps[${i}].support must be an interior support index from 1 to ${interior}`);
    if (laps[j - 1]) required(`support ${j} has more than one lap`);
    laps[j - 1] = {
      support: j,
      left: nonNegative(lap.left, `laps[${i}].left`),
      right: nonNegative(lap.right, `laps[${i}].right`),
      inertiaFactor: positive(lap.inertiaFactor ?? factor, `laps[${i}].inertiaFactor`),
    };
  });
  laps.forEach((lap, i) => { if (!lap) required(`lap lengths are required at interior support ${i + 1}`); });
  spans.forEach((L, i) => {
    const used = (laps[i - 1]?.right ?? 0) + (laps[i]?.left ?? 0);
    if (used > L * (1 + 1e-12)) unsupported(`laps in span ${i} total ${used} mm and exceed the span ${L} mm; three or more overlapping members are not supported`);
  });
  return laps;
}

function readSelfWeight(sw, count) {
  if (sw === undefined || sw === null) return null;
  if (!isObject(sw)) required('selfWeight must be an object');
  if (sw.weightPerLength !== undefined) return perSpan(sw.weightPerLength, count, 'selfWeight.weightPerLength');
  const area = perSpan(sw.area, count, 'selfWeight.area');
  if (sw.unitWeight === undefined) required('selfWeight.unitWeight (N/mm3) is required with area');
  const gamma = positive(sw.unitWeight, 'selfWeight.unitWeight');
  return area.map((a) => a * gamma);
}

function readLoads(caseId, loadCase, supports, total, tol) {
  if (!isObject(loadCase)) required(`load case ${caseId} must be an object`);
  const loads = loadCase.loads ?? [];
  if (!Array.isArray(loads)) required(`load case ${caseId}: loads must be an array`);
  const out = { selfWeight: loadCase.selfWeight === true, lines: [], points: [] };
  loads.forEach((load, i) => {
    const name = `load case ${caseId}, load ${i}`;
    if (!isObject(load)) required(`${name} must be an object`);
    let from = 0;
    let to = total;
    if (load.span !== undefined) {
      if (!Number.isInteger(load.span) || load.span < 0 || load.span >= supports.length - 1) required(`${name}: span index does not exist`);
      from = supports[load.span];
      to = supports[load.span + 1];
    }
    const place = (v, label) => {
      const x = from + finite(v, `${name}: ${label}`);
      if (x < from - tol || x > to + tol) required(`${name}: ${label} lies outside the ${load.span === undefined ? 'beam' : 'span'}`);
      return Math.min(to, Math.max(from, x));
    };
    if (load.type === 'point') {
      out.points.push({ x: place(load.x, 'x'), P: finite(load.P, `${name}: P`) });
    } else if (load.type === 'uniform' || load.type === 'trapezoidal') {
      const uniform = load.type === 'uniform';
      const x1 = uniform && load.x1 === undefined ? from : place(load.x1, 'x1');
      const x2 = uniform && load.x2 === undefined ? to : place(load.x2, 'x2');
      if (x2 - x1 <= tol) required(`${name}: x2 must be greater than x1`);
      out.lines.push({
        x1, x2,
        w1: finite(uniform ? load.w : load.w1, `${name}: ${uniform ? 'w' : 'w1'}`),
        w2: finite(uniform ? load.w : load.w2, `${name}: ${uniform ? 'w' : 'w2'}`),
      });
    } else unsupported(`${name}: load type ${String(load.type)} is not supported`);
  });
  return out;
}

function readCombinations(groups, caseIds) {
  if (!isObject(groups)) required('combinations with LRFD, ASD and/or deflection lists are required');
  for (const key of Object.keys(groups)) if (!COMBINATION_GROUPS.includes(key)) unsupported(`combination group ${key} is not supported`);
  const out = {};
  for (const group of COMBINATION_GROUPS) {
    const list = groups[group] ?? [];
    if (!Array.isArray(list)) required(`combinations.${group} must be an array`);
    const seen = new Set();
    out[group] = list.map((combo, i) => {
      const name = `combinations.${group}[${i}]`;
      if (!isObject(combo) || typeof combo.id !== 'string' || !combo.id) required(`${name} needs a text id`);
      if (seen.has(combo.id)) required(`${name}: id ${combo.id} is repeated`);
      seen.add(combo.id);
      if (!isObject(combo.factors) || !Object.keys(combo.factors).length) required(`${name} needs load factors`);
      for (const [id, f] of Object.entries(combo.factors)) {
        if (!caseIds.includes(id)) required(`${name}: load case ${id} is not defined`);
        finite(f, `${name}: factor for ${id}`);
      }
      return { id: combo.id, factors: { ...combo.factors }, reference: combo.reference ?? null };
    });
  }
  if (!COMBINATION_GROUPS.some((g) => out[g].length)) required('at least one load combination is required');
  return out;
}

function readInput(input) {
  if (!isObject(input)) required('input object is required');
  if (input.scheme === undefined) required('scheme is required');
  if (!SCHEMES.includes(input.scheme)) unsupported(`scheme ${String(input.scheme)} is not supported`);
  if (!Array.isArray(input.spans) || !input.spans.length) required('spans are required');
  const spans = Array.from(input.spans, (L, i) => positive(L, `spans[${i}]`));
  if (input.scheme === 'SIMPLE' && spans.length !== 1) required('scheme SIMPLE needs exactly one span');
  if (input.scheme !== 'SIMPLE' && spans.length < 2) required(`scheme ${input.scheme} needs at least two spans`);
  const overhangLeft = nonNegative(input.overhangLeft ?? 0, 'overhangLeft');
  const overhangRight = nonNegative(input.overhangRight ?? 0, 'overhangRight');
  const supports = [overhangLeft];
  spans.forEach((L) => supports.push(supports[supports.length - 1] + L));
  const total = supports[supports.length - 1] + overhangRight;
  const tol = total * 1e-10;
  const E = positive(input.elasticModulus, 'elasticModulus');
  const inertia = perSpan(input.inertia, spans.length, 'inertia');
  const deflectionInertia = input.deflectionInertia === undefined ? null : perSpan(input.deflectionInertia, spans.length, 'deflectionInertia');
  const lapInertiaFactor = positive(input.lapInertiaFactor ?? 1, 'lapInertiaFactor');
  const laps = readLaps(input, spans, lapInertiaFactor);
  const selfWeight = readSelfWeight(input.selfWeight, spans.length);
  if (!isObject(input.loadCases) || !Object.keys(input.loadCases).length) required('at least one load case is required');
  const cases = Object.entries(input.loadCases).map(([id, c]) => ({ id, ...readLoads(id, c, supports, total, tol) }));
  for (const c of cases) if (c.selfWeight && !selfWeight) required(`load case ${c.id} uses self weight but selfWeight is not given`);
  const divisions = input.divisionsPerSpan ?? 20;
  const extraStations = input.extraStations ?? [];
  if (!Array.isArray(extraStations) || !extraStations.every(Number.isFinite)) required('extraStations must be an array of positions');
  if (!Number.isInteger(divisions) || divisions < 1 || divisions > 500) required('divisionsPerSpan must be an integer from 1 to 500');
  const middle = input.intermediateSupports ?? [];
  if (!Array.isArray(middle) || !middle.every((x) => Number.isFinite(x) && x >= supports[0] - tol && x <= supports.at(-1) + tol)) required('intermediateSupports must be positions between the first and the last support');
  const held = uniqueSorted([...supports, ...middle.filter((x) => supports.every((s) => Math.abs(s - x) > 1))], 1);
  return {
    // Members and laps follow memberSupports; the structure rests on `supports`.
    scheme: input.scheme, spans: held.slice(1).map((x, i) => x - held[i]), overhangLeft, overhangRight, supports: held, memberSupports: supports, total, tol, E, inertia, deflectionInertia, lapInertiaFactor,
    laps, selfWeight, cases, divisions, extraStations, combinations: readCombinations(input.combinations, cases.map((c) => c.id)),
  };
}

// ---- segments ----
/** Splits the beam at supports, lap ends and load discontinuities. */
function buildSegments(b) {
  const lapEnds = b.laps.flatMap((lap) => [b.memberSupports[lap.support] - lap.left, b.memberSupports[lap.support] + lap.right]);
  const loadEdges = b.cases.flatMap((c) => [...c.points.map((p) => p.x), ...c.lines.flatMap((l) => [l.x1, l.x2])]);
  // Structural points come first so a nearly coincident load edge snaps to them.
  const nodes = uniqueSorted([0, b.total, ...b.supports], b.tol);
  for (const x of [...lapEnds, ...loadEdges]) if (!nodes.some((n) => Math.abs(n - x) <= b.tol)) nodes.push(x);
  nodes.sort((p, q) => p - q);
  const segments = nodes.slice(1).map((x2, i) => {
    const x1 = nodes[i];
    const mid = (x1 + x2) / 2;
    const last = b.supports.length - 1;
    const zone = mid < b.supports[0] ? 'overhangLeft' : mid > b.supports[last] ? 'overhangRight' : b.supports.findIndex((s, j) => j < last && mid < b.supports[j + 1]);
    const held = b.memberSupports;
    const span = zone === 'overhangLeft' ? 0 : zone === 'overhangRight' ? held.length - 2 : held.findIndex((s, j) => j < held.length - 1 && mid < held[j + 1]);
    const lap = b.laps.find((l) => mid > b.memberSupports[l.support] - l.left && mid < b.memberSupports[l.support] + l.right) ?? null;
    return { x1, x2, h: x2 - x1, zone, members: lap ? [lap.support - 1, lap.support] : [span], lap };
  });
  return { nodes, segments };
}

const segmentInertia = (seg, inertia) => sum(seg.members.map((m) => inertia[m])) * (seg.lap?.inertiaFactor ?? 1);

/** q(s) = q0 + q1 s per segment and lumped P per node for one load case. */
function discretize(b, mesh, c) {
  const q = mesh.segments.map((seg) => {
    const mid = (seg.x1 + seg.x2) / 2;
    const out = [0, 0];
    if (c.selfWeight) out[0] += sum(seg.members.map((m) => b.selfWeight[m]));
    for (const l of c.lines) {
      if (mid <= l.x1 || mid >= l.x2) continue;
      const slope = (l.w2 - l.w1) / (l.x2 - l.x1);
      out[0] += l.w1 + slope * (seg.x1 - l.x1);
      out[1] += slope;
    }
    return out;
  });
  const P = mesh.nodes.map(() => 0);
  for (const p of c.points) P[mesh.nodes.findIndex((n) => Math.abs(n - p.x) <= b.tol)] += p.P;
  return { q, P };
}

// ---- one load case ----
const resultant = (q, h) => q[0] * h + q[1] * h * h / 2;
const firstMoment = (q, h) => q[0] * h * h / 2 + q[1] * h ** 3 / 3; // about the segment start

/** Statics marching from known V, M at the first node; applied node loads act inside. */
function march(mesh, load, from, to, V0, M0) {
  const out = [];
  let V = V0;
  let M = M0;
  for (let k = from; k < to; k += 1) {
    if (k > from) V -= load.P[k];
    const { h } = mesh.segments[k];
    const [q0, q1] = load.q[k];
    const m = [M, V, -q0 / 2, -q1 / 6];
    out.push(m);
    M = evaluate(m, h);
    V -= resultant(load.q[k], h);
  }
  return out;
}

function solveCase(b, mesh, inertia, c) {
  const load = discretize(b, mesh, c);
  const EI = mesh.segments.map((seg) => b.E * segmentInertia(seg, inertia));
  const node = b.supports.map((x) => mesh.nodes.findIndex((n) => Math.abs(n - x) <= b.tol));
  const last = node.length - 1;
  const lastNode = mesh.nodes.length - 1;
  const n = b.spans.length;
  const moments = new Array(mesh.segments.length);

  // Overhangs are determinate.
  const leftArm = march(mesh, load, 0, node[0], node[0] > 0 ? -load.P[0] : 0, 0);
  leftArm.forEach((m, k) => { moments[k] = m; });
  const X = new Array(n + 1).fill(0);
  if (node[0] > 0) X[0] = evaluate(leftArm[node[0] - 1], mesh.segments[node[0] - 1].h);
  let tail = 0;
  let tailMoment = 0;
  for (let k = node[last]; k < lastNode; k += 1) {
    const arm = mesh.nodes[k] - b.supports[last];
    const R = resultant(load.q[k], mesh.segments[k].h);
    tail += R + load.P[k + 1];
    tailMoment += R * arm + firstMoment(load.q[k], mesh.segments[k].h) + load.P[k + 1] * (mesh.nodes[k + 1] - b.supports[last]);
  }
  X[n] = -tailMoment;
  march(mesh, load, node[last], lastNode, tail, X[n]).forEach((m, k) => { moments[node[last] + k] = m; });

  // Primary structure: simple spans, with the flexibilities of unit end moments.
  const flex = b.spans.map((L, i) => {
    const f = { ll: 0, lr: 0, rr: 0, left: 0, right: 0 };
    let about = 0; // moment of span loads about the right support
    for (let k = node[i]; k < node[i + 1]; k += 1) {
      const toRight = b.supports[i + 1] - mesh.nodes[k];
      about += resultant(load.q[k], mesh.segments[k].h) * toRight - firstMoment(load.q[k], mesh.segments[k].h);
      if (k > node[i]) about += load.P[k] * toRight;
    }
    const primary = march(mesh, load, node[i], node[i + 1], about / L, 0);
    primary.forEach((m, j) => {
      const k = node[i] + j;
      const { h } = mesh.segments[k];
      const a = (mesh.nodes[k] - b.supports[i]) / L;
      const nr = [a, 1 / L];
      const nl = [1 - a, -1 / L];
      const int = (p, r) => evaluate(integral(multiply(p, r)), h) / EI[k];
      f.ll += int(nl, nl); f.lr += int(nl, nr); f.rr += int(nr, nr);
      f.left += int(m, nl); f.right += int(m, nr);
      moments[k] = m;
    });
    return f;
  });

  // Slope continuity at interior supports: tridiagonal, positive definite.
  const diag = [];
  const rhs = [];
  for (let j = 1; j < n; j += 1) {
    let d = flex[j - 1].rr + flex[j].ll;
    let r = -(flex[j - 1].right + flex[j].left);
    if (j === 1) r -= flex[0].lr * X[0];
    if (j === n - 1) r -= flex[n - 1].lr * X[n];
    if (j > 1) {
      const m = flex[j - 1].lr / diag[j - 2];
      d -= m * flex[j - 1].lr;
      r -= m * rhs[j - 2];
    }
    diag.push(d); rhs.push(r);
  }
  for (let j = n - 1; j >= 1; j -= 1) X[j] = (rhs[j - 1] - (j < n - 1 ? flex[j].lr * X[j + 1] : 0)) / diag[j - 1];

  const slopeAtLeft = b.spans.map((L, i) => -(flex[i].left + flex[i].ll * X[i] + flex[i].lr * X[i + 1]));
  b.spans.forEach((L, i) => {
    for (let k = node[i]; k < node[i + 1]; k += 1) {
      const a = (mesh.nodes[k] - b.supports[i]) / L;
      const m = [...moments[k]];
      m[0] += X[i] * (1 - a) + X[i + 1] * a;
      m[1] += (X[i + 1] - X[i]) / L;
      moments[k] = m;
    }
  });

  // Integrate curvature; each zone starts from a known slope and level.
  const slopes = new Array(moments.length);
  const deflections = new Array(moments.length);
  const integrate = (from, to, theta0, v0) => {
    let theta = theta0;
    let v = v0;
    for (let k = from; k < to; k += 1) {
      slopes[k] = integral(moments[k].map((m) => m / EI[k]), theta);
      deflections[k] = integral(slopes[k], v);
      theta = evaluate(slopes[k], mesh.segments[k].h);
      v = evaluate(deflections[k], mesh.segments[k].h);
    }
    return { theta, v };
  };
  let end;
  b.spans.forEach((L, i) => { end = integrate(node[i], node[i + 1], slopeAtLeft[i], 0); });
  integrate(node[last], lastNode, end.theta, 0);
  if (node[0] > 0) {
    const free = integrate(0, node[0], 0, 0);
    const theta0 = slopeAtLeft[0] - free.theta;
    integrate(0, node[0], theta0, -free.v - theta0 * b.supports[0]);
  }
  return { q: load.q, P: load.P, M: moments, slope: slopes, v: deflections };
}

/** Linear superposition of solved cases that share one mesh. */
function superpose(cases, factors) {
  const terms = Object.entries(factors).map(([id, f]) => [cases[id], f]);
  const poly = (key) => terms[0][0][key].map((p, k) => p.map((_, i) => sum(terms.map(([c, f]) => f * c[key][k][i]))));
  return { q: poly('q'), P: terms[0][0].P.map((_, k) => sum(terms.map(([c, f]) => f * c.P[k]))), M: poly('M'), slope: poly('slope'), v: poly('v') };
}

// ---- results for one solved state ----
function describe(b, mesh, state) {
  const { nodes, segments } = mesh;
  const shear = state.M.map(derivative);
  const scale = { M: 0, V: 0, v: 0 };
  segments.forEach((seg, k) => {
    for (const s of [0, seg.h / 2, seg.h]) {
      scale.M = Math.max(scale.M, Math.abs(evaluate(state.M[k], s)));
      scale.V = Math.max(scale.V, Math.abs(evaluate(shear[k], s)));
      scale.v = Math.max(scale.v, Math.abs(evaluate(state.v[k], s)));
    }
  });
  const forces = (k, s) => {
    const M = evaluate(state.M[k], s);
    const V = evaluate(shear[k], s);
    return { M, V, members: segments[k].members.map((member) => ({ member, share: mesh.shares[k][member], M: M * mesh.shares[k][member], V: V * mesh.shares[k][member] })) };
  };
  const outside = { M: 0, V: 0, members: [] };
  const nodeAt = (x) => nodes.findIndex((n) => Math.abs(n - x) <= b.tol);
  const at = (x) => {
    const n = nodeAt(x);
    if (n >= 0) {
      const left = n > 0 ? forces(n - 1, segments[n - 1].h) : outside;
      const right = n < segments.length ? forces(n, 0) : outside;
      const k = Math.min(n, segments.length - 1);
      const s = n < segments.length ? 0 : segments[k].h;
      return { left, right, deflection: evaluate(state.v[k], s), slope: evaluate(state.slope[k], s) };
    }
    const k = segments.findIndex((seg) => x > seg.x1 && x < seg.x2);
    const f = forces(k, x - segments[k].x1);
    return { left: f, right: f, deflection: evaluate(state.v[k], x - segments[k].x1), slope: evaluate(state.slope[k], x - segments[k].x1) };
  };

  // Candidate positions: segment ends plus interior stationary points.
  const candidates = segments.flatMap((seg, k) => {
    const pick = (roots) => [...new Set([0, ...roots, seg.h])];
    return [
      ...pick(zeros(shear[k], seg.h, scale.V * 1e-12)).map((s) => ({ kind: 'M', k, s, value: evaluate(state.M[k], s) })),
      ...pick(zeros(state.q[k], seg.h, 0)).map((s) => ({ kind: 'V', k, s, value: evaluate(shear[k], s) })),
      ...pick(zeros(state.slope[k], seg.h, 0)).map((s) => ({ kind: 'deflection', k, s, value: evaluate(state.v[k], s) })),
    ];
  });
  const extreme = (kind, inZone) => {
    const list = candidates.filter((c) => c.kind === kind && (inZone === undefined || segments[c.k].zone === inZone));
    const wrap = (c) => {
      const x = segments[c.k].x1 + c.s;
      const side = c.s === 0 ? 'right' : c.s === segments[c.k].h ? 'left' : 'both';
      if (kind === 'deflection') return { value: c.value, x };
      const f = forces(c.k, c.s);
      return { value: c.value, x, side, M: f.M, V: f.V };
    };
    return { max: wrap(list.reduce((a, c) => (c.value > a.value ? c : a))), min: wrap(list.reduce((a, c) => (c.value < a.value ? c : a))) };
  };

  // Inflection: M changes sign across a zero. Zeros without a sign change are dropped.
  const tolM = scale.M * 1e-9;
  const cuts = uniqueSorted([0, b.total, ...segments.flatMap((seg, k) => zeros(state.M[k], seg.h, tolM * 1e-3).map((s) => seg.x1 + s))], b.tol * 10);
  const signs = cuts.slice(1).map((x, i) => {
    const M = at((x + cuts[i]) / 2).right.M;
    return Math.abs(M) <= tolM ? 0 : Math.sign(M);
  });
  const inflectionPoints = cuts.slice(1, -1).filter((x, i) => signs[i] * signs[i + 1] < 0);

  const reactions = b.supports.map((x, support) => {
    const f = at(x);
    return { support, x, R: f.right.V - f.left.V + state.P[nodeAt(x)], M: f.right.M || f.left.M, Vleft: f.left.V, Vright: f.right.V };
  });
  const zones = [...(b.overhangLeft > 0 ? ['overhangLeft'] : []), ...b.spans.keys(), ...(b.overhangRight > 0 ? ['overhangRight'] : [])];
  const zoneResults = zones.map((zone) => {
    const length = typeof zone === 'number' ? b.spans[zone] : b[zone];
    const deflection = extreme('deflection', zone);
    const peak = Math.max(Math.abs(deflection.max.value), Math.abs(deflection.min.value));
    return { zone, length, M: extreme('M', zone), V: extreme('V', zone), deflection, lengthOverDeflection: peak > 0 ? length / peak : null };
  });
  const totalLoad = sum(state.P) + sum(segments.map((seg, k) => resultant(state.q[k], seg.h)));
  const loadMoment = sum(state.P.map((P, k) => P * nodes[k])) + sum(segments.map((seg, k) => resultant(state.q[k], seg.h) * seg.x1 + firstMoment(state.q[k], seg.h)));
  return {
    at,
    positions: [...candidates.map((c) => segments[c.k].x1 + c.s), ...inflectionPoints],
    result: {
      reactions,
      extrema: { M: extreme('M'), V: extreme('V'), deflection: extreme('deflection') },
      zones: zoneResults,
      inflectionPoints,
      equilibrium: { totalLoad, forceResidual: sum(reactions.map((r) => r.R)) - totalLoad, momentResidual: sum(reactions.map((r) => r.R * r.x)) - loadMoment },
    },
  };
}

/** M and V acting together, at every place where a combined check can govern. */
function concurrentPairs(b, mesh, described) {
  const { M, V } = described.result.extrema;
  const places = [
    ...b.supports.map((x, i) => ({ x, location: `support ${i}` })),
    ...b.laps.flatMap((l) => [
      { x: b.memberSupports[l.support] - l.left, location: `lap end, left of support ${l.support}` },
      { x: b.memberSupports[l.support] + l.right, location: `lap end, right of support ${l.support}` }]),
    { x: M.max.x, location: 'maximum M' }, { x: M.min.x, location: 'minimum M' },
    { x: V.max.x, location: 'maximum V' }, { x: V.min.x, location: 'minimum V' },
  ];
  return places.flatMap(({ x, location }) => {
    const f = described.at(x);
    return ['left', 'right'].filter((side) => f[side].members.length).map((side) => ({ x, location, side, M: f[side].M, V: f[side].V, members: f[side].members }));
  });
}

function envelopeOf(positions, runs) {
  const pick = (entries, better) => entries.reduce((a, e) => (better(e.value, a.value) ? e : a));
  const pair = (entries) => ({ max: pick(entries, (p, q) => p > q), min: pick(entries, (p, q) => p < q) });
  const stations = positions.map((x, i) => {
    const sides = runs.flatMap(({ id, stations: list }) => ['left', 'right'].filter((side) => list[i][side].members.length)
      .map((side) => ({ combination: id, side, M: list[i][side].M, V: list[i][side].V })));
    return {
      x,
      M: pair(sides.map((e) => ({ value: e.M, ...e }))),
      V: pair(sides.map((e) => ({ value: e.V, ...e }))),
      deflection: pair(runs.map(({ id, stations: list }) => ({ value: list[i].deflection, combination: id }))),
    };
  });
  const overall = {};
  for (const key of ['M', 'V', 'deflection']) {
    overall[key] = {
      max: pick(runs.map((r) => ({ ...r.extrema[key].max, combination: r.id })), (p, q) => p > q),
      min: pick(runs.map((r) => ({ ...r.extrema[key].min, combination: r.id })), (p, q) => p < q),
    };
  }
  const reactions = runs[0].reactions.map(({ support, x }, j) => ({
    support, x,
    ...pair(runs.map((r) => ({ value: r.reactions[j].R, combination: r.id, M: r.reactions[j].M }))),
  }));
  return { stations, extrema: overall, reactions };
}

function runGroup(b, mesh, solved, combos) {
  const described = combos.map((combo) => ({ combo, d: describe(b, mesh, superpose(solved, combo.factors)) }));
  const zoneEnds = [...new Set([0, ...b.supports, b.total])];
  const grid = zoneEnds.slice(1).flatMap((x2, i) => Array.from({ length: b.divisions + 1 }, (_, k) => zoneEnds[i] + (x2 - zoneEnds[i]) * k / b.divisions));
  // Mesh nodes win over computed positions that differ only by rounding.
  const positions = [...mesh.nodes];
  for (const x of uniqueSorted([...grid, ...b.extraStations.filter((x) => x > 0 && x < b.total), ...described.flatMap(({ d }) => d.positions)], b.tol)) {
    if (!mesh.nodes.some((n) => Math.abs(n - x) <= b.tol)) positions.push(x);
  }
  positions.sort((p, q) => p - q);
  const runs = described.map(({ combo, d }) => ({
    ...combo, ...d.result,
    stations: positions.map((x) => ({ x, ...d.at(x) })),
    concurrentPairs: concurrentPairs(b, mesh, d),
  }));
  return { status: 'COMPUTED', combinations: runs, envelope: envelopeOf(positions, runs) };
}

function solveModel(b, mesh, inertia) {
  const shares = mesh.segments.map((seg) => Object.fromEntries(seg.members.map((m) => [m, inertia[m] / sum(seg.members.map((i) => inertia[i]))])));
  return { mesh: { ...mesh, shares }, solved: Object.fromEntries(b.cases.map((c) => [c.id, solveCase(b, mesh, inertia, c)])) };
}

function warningsFor(b) {
  const out = [];
  for (const lap of b.laps) {
    if (lap.left === 0 || lap.right === 0) out.push(`Support ${lap.support}: a zero lap length on one or both sides; the analysis still assumes full moment continuity, which needs a designed splice.`);
    if (lap.inertiaFactor > 1) out.push(`Support ${lap.support}: lap inertia factor ${lap.inertiaFactor} exceeds the sum of the two member inertias.`);
  }
  if (!b.laps.length && new Set(b.inertia).size > 1) out.push('Different inertias in adjacent spans without laps: full moment continuity at the supports is assumed.');
  return out;
}

export function analyzeBeam(input) {
  let b;
  try {
    b = readInput(input);
  } catch (error) {
    if (error instanceof InputError) return { status: error.status, reason: error.message };
    throw error;
  }
  const base = buildSegments(b);
  const strength = solveModel(b, base, b.inertia);
  const service = b.deflectionInertia ? solveModel(b, base, b.deflectionInertia) : strength;
  const groups = {};
  for (const name of COMBINATION_GROUPS) {
    const combos = b.combinations[name];
    const model = name === 'deflection' ? service : strength;
    groups[name] = combos.length ? runGroup(b, model.mesh, model.solved, combos)
      : { status: 'INPUT_REQUIRED', reason: `no ${name} combinations were given`, combinations: [], envelope: null };
  }
  const describeSegments = (inertia) => base.segments.map((seg) => ({ x1: seg.x1, x2: seg.x2, zone: seg.zone, members: seg.members, lapSupport: seg.lap?.support ?? null, inertia: segmentInertia(seg, inertia) }));
  return {
    status: 'COMPUTED',
    units: { length: 'mm', force: 'N', moment: 'N·mm', stress: 'MPa', inertia: 'mm4', lineLoad: 'N/mm', slope: 'rad' },
    signs: { load: 'positive down', reaction: 'positive up', V: 'positive when the net force left of the cut is up', M: 'positive sagging', deflection: 'positive up' },
    geometry: { scheme: b.scheme, length: b.total, spans: b.spans, supports: b.supports, memberSupports: b.memberSupports, overhangLeft: b.overhangLeft, overhangRight: b.overhangRight, laps: b.laps },
    segments: describeSegments(b.inertia),
    deflectionSegments: describeSegments(b.deflectionInertia ?? b.inertia),
    loadCases: Object.fromEntries(b.cases.map((c) => [c.id, describe(b, strength.mesh, strength.solved[c.id]).result])),
    LRFD: groups.LRFD,
    ASD: groups.ASD,
    deflection: groups.deflection,
    assumptions: {
      lapStiffness: { rule: 'I_lap = factor * (I_left + I_right)', defaultFactor: b.lapInertiaFactor, perLap: b.laps.map(({ support, inertiaFactor }) => ({ support, factor: inertiaFactor })) },
      lapForceShare: 'In a lap, M and V are shared in proportion to the member inertias (equal curvature). The connection must be able to transfer these forces at the lap ends; this module does not check it.',
      lapSelfWeight: 'Self weight of both members acts over the lap length.',
      supports: 'Unyielding knife-edge supports, free to rotate. All supports resist uplift as well as gravity.',
      behaviour: 'Linear elastic, small displacement, one bending plane, no shear deformation, torsion or axial force.',
      deflectionInertia: b.deflectionInertia ? 'The deflection group uses deflectionInertia for both redistribution and deflection.' : 'The deflection group uses the same inertia as the strength groups.',
    },
    warnings: warningsFor(b),
    references: REFERENCES,
  };
}
