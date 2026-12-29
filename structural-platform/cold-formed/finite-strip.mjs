/**
 * Semi-analytical finite strip elastic buckling of thin-walled prismatic members.
 *
 * Ends are simply supported (warping free) with one longitudinal half-wave, m = 1.
 * Within a strip, with s the transverse coordinate and k = pi / a:
 *   u(s,z) = linear(s)        * sin(kz)   in-plane, transverse
 *   v(s,z) = linear(s)        * cos(kz)   in-plane, longitudinal
 *   w(s,z) = cubic Hermite(s) * sin(kz)   out of plane
 * This gives plane-stress membrane plus Kirchhoff plate bending, with node-line
 * DOF {ux, uy, uz, theta}. Theory: Cheung, "Finite Strip Method in Structural
 * Analysis" (1976); Schafer and Adany, "Buckling analysis of cold-formed steel
 * members using CUFSM" (2006). Elastic buckling only: no design strength here.
 * Clause context: AISI S100-16 Appendix 2 (elastic buckling by numerical analysis).
 *
 * Units: mm, MPa. COMPRESSION IS POSITIVE in stressAtNode. The load factor
 * multiplies the supplied stress distribution. Stress varies linearly over a strip.
 */

const GAUSS = [
  [0.0694318442029737, 0.173927422568727], [0.330009478207572, 0.326072577431273],
  [0.669990521792428, 0.326072577431273], [0.930568155797026, 0.173927422568727],
];
const DOF = 4;
const DIRECTIONS = ['ux', 'uy', 'uz', 'theta'];
const LOCAL_MAX = 0.2;
const DISTORTIONAL_MIN = 0.35;
const MIN_PROMINENCE = 1e-4;

const zeros = n => Array.from({ length: n }, () => new Float64Array(n));
const fail = (status, reason) => ({ status, reason });
const positive = value => Number.isFinite(value) && value > 0;

function addOuter(target, left, right, factor) {
  for (let i = 0; i < 8; i++) {
    if (left[i] === 0) continue;
    for (let j = 0; j < 8; j++) target[i][j] += factor * left[i] * right[j];
  }
}

/** Strip matrices already in global DOF; the common factor a/2 is dropped from both. */
function stripMatrices(p, q, t, stressP, stressQ, E, nu, k) {
  const b = Math.hypot(q.x - p.x, q.y - p.y);
  const c = (q.x - p.x) / b;
  const s = (q.y - p.y) / b;
  const membrane = E * t / (1 - nu * nu);
  const shear = E * t / (2 * (1 + nu));
  const plate = E * t ** 3 / (12 * (1 - nu * nu));
  const ke = zeros(8);
  const kg = zeros(8);
  // Rows over [ux1, uy1, uz1, th1, ux2, uy2, uz2, th2].
  const inPlane = (n1, n2) => [c * n1, s * n1, 0, 0, c * n2, s * n2, 0, 0];
  const along = (n1, n2) => [0, 0, n1, 0, 0, 0, n2, 0];
  const normal = (h1, h2, h3, h4) => [-s * h1, c * h1, 0, h2, -s * h3, c * h3, 0, h4];
  const combine = (x, fx, y, fy) => x.map((value, i) => fx * value + fy * y[i]);

  for (const [r, weight] of GAUSS) {
    const dA = weight * b;
    const u = inPlane(1 - r, r);
    const du = inPlane(-1 / b, 1 / b);
    const v = along(1 - r, r);
    const dv = along(-1 / b, 1 / b);
    const w = normal(1 - 3 * r * r + 2 * r ** 3, b * (r - 2 * r * r + r ** 3),
      3 * r * r - 2 * r ** 3, b * (r ** 3 - r * r));
    const dw = normal((6 * r * r - 6 * r) / b, 1 - 4 * r + 3 * r * r,
      (6 * r - 6 * r * r) / b, 3 * r * r - 2 * r);
    const ddw = normal((12 * r - 6) / b ** 2, (6 * r - 4) / b,
      (6 - 12 * r) / b ** 2, (6 * r - 2) / b);

    const ez = v.map(value => -k * value);
    const gamma = combine(u, k, dv, 1);
    addOuter(ke, du, combine(du, 1, ez, nu), membrane * dA);
    addOuter(ke, ez, combine(ez, 1, du, nu), membrane * dA);
    addOuter(ke, gamma, gamma, shear * dA);

    const kz = w.map(value => -k * k * value);
    addOuter(ke, ddw, combine(ddw, 1, kz, nu), plate * dA);
    addOuter(ke, kz, combine(kz, 1, ddw, nu), plate * dA);
    addOuter(ke, dw, dw, 2 * plate * (1 - nu) * k * k * dA);

    const load = (stressP * (1 - r) + stressQ * r) * t * k * k * dA;
    for (const field of [u, v, w]) addOuter(kg, field, field, load);
  }
  return { ke, kg };
}

/** Lower Cholesky factor of a symmetric positive definite matrix, or null. */
function cholesky(matrix) {
  const n = matrix.length;
  const L = zeros(n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = matrix[i][j];
      for (let m = 0; m < j; m++) sum -= L[i][m] * L[j][m];
      if (i === j) {
        if (!(sum > 0)) return null;
        L[i][i] = Math.sqrt(sum);
      } else L[i][j] = sum / L[j][j];
    }
  }
  return L;
}

/** Householder reduction to tridiagonal form. Returns diagonal, off-diagonal and reflectors. */
function tridiagonalize(source) {
  const n = source.length;
  const A = source.map(row => Float64Array.from(row));
  const diagonal = new Float64Array(n);
  const off = new Float64Array(Math.max(n - 1, 0));
  const reflectors = [];
  for (let k = 0; k < n - 2; k++) {
    let norm = 0;
    for (let i = k + 1; i < n; i++) norm = Math.hypot(norm, A[i][k]);
    if (norm === 0) continue;
    const alpha = A[k + 1][k] > 0 ? -norm : norm;
    const h = new Float64Array(n);
    for (let i = k + 1; i < n; i++) h[i] = A[i][k];
    h[k + 1] -= alpha;
    let length = 0;
    for (let i = k + 1; i < n; i++) length = Math.hypot(length, h[i]);
    for (let i = k + 1; i < n; i++) h[i] /= length;
    // With p = A h and q = p - (h'p) h: HAH = A - 2 h q' - 2 q h'.
    const q = new Float64Array(n);
    let projection = 0;
    for (let i = k + 1; i < n; i++) {
      let sum = 0;
      for (let j = k + 1; j < n; j++) sum += A[i][j] * h[j];
      q[i] = sum;
      projection += sum * h[i];
    }
    for (let i = k + 1; i < n; i++) q[i] -= projection * h[i];
    for (let i = k + 1; i < n; i++) {
      for (let j = k + 1; j < n; j++) A[i][j] -= 2 * (h[i] * q[j] + q[i] * h[j]);
    }
    A[k + 1][k] = alpha;
    reflectors.push({ start: k + 1, h });
  }
  for (let i = 0; i < n; i++) diagonal[i] = A[i][i];
  for (let i = 0; i < n - 1; i++) off[i] = A[i + 1][i];
  return { diagonal, off, reflectors };
}

/**
 * Algebraically largest eigenpair of A x = mu B x; A symmetric, B symmetric positive
 * definite. Cholesky reduction, Householder tridiagonalization, Sturm bisection and
 * inverse iteration. relativeResidual is that of the reduced standard problem.
 */
export function largestGeneralizedEigenpair(A, B) {
  const n = A.length;
  const L = cholesky(B);
  if (!L) return fail('NOT_APPLICABLE', 'Matrix B is not positive definite.');
  // C = inv(L) A inv(L)'. The first solve gives X = inv(L) A; rows of X' are then solved.
  const forward = rhs => {
    for (let i = 0; i < n; i++) {
      let sum = rhs[i];
      for (let m = 0; m < i; m++) sum -= L[i][m] * rhs[m];
      rhs[i] = sum / L[i][i];
    }
    return rhs;
  };
  const columns = A.map(row => forward(Float64Array.from(row)));
  const C = zeros(n);
  for (let i = 0; i < n; i++) C[i] = forward(Float64Array.from(columns, column => column[i]));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < i; j++) C[i][j] = C[j][i] = (C[i][j] + C[j][i]) / 2;
  }

  const { diagonal, off, reflectors } = tridiagonalize(C);
  let low = Infinity;
  let high = -Infinity;
  for (let i = 0; i < n; i++) {
    const radius = Math.abs(off[i - 1] ?? 0) + Math.abs(off[i] ?? 0);
    low = Math.min(low, diagonal[i] - radius);
    high = Math.max(high, diagonal[i] + radius);
  }
  const scale = Math.max(Math.abs(low), Math.abs(high));
  if (scale === 0) {
    return { status: 'COMPUTED', value: 0, vector: Array(n).fill(0), relativeResidual: 0 };
  }
  // T - shift I is negative definite exactly when shift exceeds every eigenvalue.
  const exceedsAll = shift => {
    let pivot = diagonal[0] - shift;
    if (!(pivot < 0)) return false;
    for (let i = 1; i < n; i++) {
      pivot = diagonal[i] - shift - off[i - 1] ** 2 / pivot;
      if (!(pivot < 0)) return false;
    }
    return true;
  };
  high += 1e-14 * scale;
  for (let step = 0; step < 200; step++) {
    const middle = (low + high) / 2;
    if (middle <= low || middle >= high) break;
    if (exceedsAll(middle)) high = middle; else low = middle;
  }

  const shift = high + 1e-14 * scale;
  let y = Float64Array.from({ length: n }, (_, i) => 1 + 0.37 * Math.sin(1.7 * i + 0.3));
  for (let pass = 0; pass < 6; pass++) {
    const pivots = new Float64Array(n);
    pivots[0] = diagonal[0] - shift;
    for (let i = 1; i < n; i++) {
      const ratio = off[i - 1] / pivots[i - 1];
      pivots[i] = diagonal[i] - shift - ratio * off[i - 1];
      y[i] -= ratio * y[i - 1];
    }
    y[n - 1] /= pivots[n - 1];
    for (let i = n - 2; i >= 0; i--) y[i] = (y[i] - off[i] * y[i + 1]) / pivots[i];
    const norm = Math.hypot(...y);
    y = y.map(value => value / norm);
  }
  for (let r = reflectors.length - 1; r >= 0; r--) {
    const { start, h } = reflectors[r];
    let dot = 0;
    for (let i = start; i < n; i++) dot += h[i] * y[i];
    for (let i = start; i < n; i++) y[i] -= 2 * dot * h[i];
  }

  const value = (low + high) / 2;
  let residual = 0;
  for (let i = 0; i < n; i++) {
    let sum = -value * y[i];
    for (let j = 0; j < n; j++) sum += C[i][j] * y[j];
    residual = Math.hypot(residual, sum);
  }
  const vector = Array.from(y);
  for (let i = n - 1; i >= 0; i--) {
    for (let m = i + 1; m < n; m++) vector[i] -= L[m][i] * vector[m];
    vector[i] /= L[i][i];
  }
  return { status: 'COMPUTED', value, vector, relativeResidual: residual / scale };
}

/** Split every strip into n equal strips, interpolating stress linearly. */
export function subdivideStrips({ nodes, strips, stressAtNode }, n) {
  const result = { nodes: nodes.map(node => ({ ...node })), strips: [], stressAtNode: [...stressAtNode] };
  for (const { i, j, t } of strips) {
    let previous = i;
    for (let part = 1; part <= n; part++) {
      let next = j;
      if (part < n) {
        const r = part / n;
        next = result.nodes.length;
        result.nodes.push({
          x: nodes[i].x + r * (nodes[j].x - nodes[i].x),
          y: nodes[i].y + r * (nodes[j].y - nodes[i].y),
        });
        result.stressAtNode.push(stressAtNode[i] + r * (stressAtNode[j] - stressAtNode[i]));
      }
      result.strips.push({ i: previous, j: next, t });
      previous = next;
    }
  }
  return result;
}

function validate({ nodes, strips, stressAtNode, E, nu, halfWavelengths, restraints }) {
  if (!Array.isArray(nodes) || nodes.length < 2 || !Array.isArray(strips) || !strips.length) {
    return 'At least two nodes and one strip are required.';
  }
  if (!nodes.every(node => Number.isFinite(node?.x) && Number.isFinite(node?.y))) {
    return 'Every node needs finite x and y.';
  }
  const isNode = index => Number.isInteger(index) && index >= 0 && index < nodes.length;
  const used = new Set();
  for (const [index, strip] of strips.entries()) {
    if (!isNode(strip?.i) || !isNode(strip?.j) || !positive(strip.t)) {
      return `Strip ${index} needs valid node indices and a positive thickness.`;
    }
    if (Math.hypot(nodes[strip.i].x - nodes[strip.j].x, nodes[strip.i].y - nodes[strip.j].y) === 0) {
      return `Strip ${index} has zero width.`;
    }
    used.add(strip.i).add(strip.j);
  }
  if (used.size !== nodes.length) return 'Every node must belong to a strip.';
  if (!Array.isArray(stressAtNode) || stressAtNode.length !== nodes.length
    || !stressAtNode.every(Number.isFinite)) return 'One finite stress per node is required.';
  if (!positive(E)) return 'E must be positive.';
  if (!Number.isFinite(nu) || nu < 0 || nu >= 0.5) return 'nu must be in the range 0 to 0.5.';
  if (!Array.isArray(halfWavelengths) || !halfWavelengths.length || !halfWavelengths.every(positive)) {
    return 'Positive half-wavelengths are required.';
  }
  if (!Array.isArray(restraints) || !restraints.every(item => isNode(item?.node))) {
    return 'Every restraint needs a valid node index.';
  }
  return null;
}

/** Nodes where adjoining strips change direction (corners, arc nodes and branches). */
function foldNodes(nodes, strips) {
  const directions = nodes.map(() => []);
  for (const { i, j } of strips) {
    const dx = nodes[j].x - nodes[i].x;
    const dy = nodes[j].y - nodes[i].y;
    const length = Math.hypot(dx, dy);
    directions[i].push([dx / length, dy / length]);
    directions[j].push([dx / length, dy / length]);
  }
  return directions.flatMap((list, node) => (
    list.some(d => Math.abs(d[0] * list[0][1] - d[1] * list[0][0]) > 1e-6) ? [node] : []
  ));
}

/**
 * Lowest positive buckling load factor at each half-wavelength.
 *
 * Optional restraints [{node, ux, uy, uz, theta}] fix the directions set to true.
 * Accuracy depends on the mesh: use at least four strips per compressed flat and
 * more under a stress gradient (see subdivideStrips).
 *
 * Each entry has {status, halfWavelength, loadFactor, modeShape, foldTranslationRatio}.
 * modeShape is one {ux, uy, uz, theta} per node, with the largest cross-section
 * translation equal to 1. foldTranslationRatio is the largest fold-line translation
 * over the largest translation of any node. Invalid input returns one
 * {status:'INPUT_REQUIRED', reason} instead of an array.
 */
export function signatureCurve(input = {}) {
  const { nodes, strips, stressAtNode, E, nu, halfWavelengths, restraints = [] } = input ?? {};
  const problem = validate({ nodes, strips, stressAtNode, E, nu, halfWavelengths, restraints });
  if (problem) return fail('INPUT_REQUIRED', problem);

  const fixed = new Set();
  for (const restraint of restraints) {
    DIRECTIONS.forEach((name, d) => { if (restraint[name]) fixed.add(DOF * restraint.node + d); });
  }
  let size = 0;
  const equation = Array.from({ length: DOF * nodes.length }, (_, dof) => (fixed.has(dof) ? -1 : size++));
  if (!size) return fail('INPUT_REQUIRED', 'Every degree of freedom is restrained.');
  const folds = foldNodes(nodes, strips);

  return halfWavelengths.map(halfWavelength => {
    const none = reason => ({
      ...fail('NOT_APPLICABLE', reason),
      halfWavelength, loadFactor: null, modeShape: null, foldTranslationRatio: null,
    });
    const K = zeros(size);
    const G = zeros(size);
    for (const { i, j, t } of strips) {
      const { ke, kg } = stripMatrices(nodes[i], nodes[j], t, stressAtNode[i], stressAtNode[j],
        E, nu, Math.PI / halfWavelength);
      const map = Array.from({ length: 8 }, (_, d) => equation[DOF * (d < DOF ? i : j) + d % DOF]);
      for (let row = 0; row < 8; row++) {
        if (map[row] < 0) continue;
        for (let col = 0; col < 8; col++) {
          if (map[col] < 0) continue;
          K[map[row]][map[col]] += ke[row][col];
          G[map[row]][map[col]] += kg[row][col];
        }
      }
    }
    // G x = mu K x with mu = 1 / loadFactor keeps an indefinite G (bending) admissible.
    const pair = largestGeneralizedEigenpair(G, K);
    if (pair.status !== 'COMPUTED') return none('Elastic stiffness is numerically singular at this half-wavelength.');
    if (!(pair.value > 0)) return none('No positive buckling load factor: no destabilizing compression.');
    if (!(pair.relativeResidual < 1e-8)) return none('Eigenvalue solution did not converge.');

    const full = equation.map(index => (index < 0 ? 0 : pair.vector[index]));
    const translation = node => Math.hypot(full[DOF * node], full[DOF * node + 1]);
    let peak = 0;
    nodes.forEach((_, node) => { if (translation(node) > translation(peak)) peak = node; });
    const lead = Math.abs(full[DOF * peak]) > Math.abs(full[DOF * peak + 1]) ? DOF * peak : DOF * peak + 1;
    const factor = Math.sign(full[lead]) / translation(peak);
    return {
      status: 'COMPUTED',
      halfWavelength,
      loadFactor: 1 / pair.value,
      modeShape: nodes.map((_, node) => Object.fromEntries(
        DIRECTIONS.map((name, d) => [name, full[DOF * node + d] * factor]),
      )),
      foldTranslationRatio: Math.max(0, ...folds.map(translation)) / translation(peak),
    };
  });
}

/** Interior minima, refined by a parabola through three points in ln(half-wavelength). */
function interiorMinima(points) {
  const minima = [];
  for (let i = 1; i < points.length - 1; i++) {
    const value = points[i].loadFactor;
    if (!(value < points[i - 1].loadFactor && value <= points[i + 1].loadFactor)) continue;
    // Prominence filter: ignore dips that are only numerical noise.
    const climb = step => {
      let top = value;
      for (let m = i + step; m >= 0 && m < points.length && points[m].loadFactor >= value; m += step) {
        top = Math.max(top, points[m].loadFactor);
      }
      return top;
    };
    if (Math.min(climb(-1), climb(1)) - value < MIN_PROMINENCE * value) continue;

    const x = Math.log(points[i].halfWavelength);
    const left = Math.log(points[i - 1].halfWavelength) - x;
    const right = Math.log(points[i + 1].halfWavelength) - x;
    const riseLeft = points[i - 1].loadFactor - value;
    const riseRight = points[i + 1].loadFactor - value;
    const curvature = (riseLeft / left - riseRight / right) / (left - right);
    const slope = riseLeft / left - curvature * left;
    const offset = -slope / (2 * curvature);
    minima.push({
      loadFactor: value + slope * offset / 2,
      halfWavelength: Math.exp(x + offset),
      sampledLoadFactor: value,
      sampledHalfWavelength: points[i].halfWavelength,
      foldTranslationRatio: points[i].foldTranslationRatio ?? null,
    });
  }
  return minima;
}

/**
 * Local and distortional minima of a signature curve.
 *
 * Modes are separated by fold-line movement: fold lines stay almost still in local
 * buckling and translate in distortional buckling. The limits LOCAL_MAX and
 * DISTORTIONAL_MIN are engineering heuristics of this module, not AISI values; a
 * minimum between them returns REVIEW_REQUIRED. A missing minimum is never replaced
 * by a value read elsewhere on the curve.
 */
export function criticalLocalDistortional(curve) {
  if (!Array.isArray(curve)) {
    const missing = fail('INPUT_REQUIRED', curve?.reason ?? 'A signature curve is required.');
    return { ...missing, local: missing, distortional: missing, minima: [] };
  }
  const points = curve
    .filter(point => positive(point?.loadFactor) && positive(point?.halfWavelength))
    .sort((a, b) => a.halfWavelength - b.halfWavelength);
  const gap = points.length !== curve.length;
  const duplicate = points.some((point, i) => i && point.halfWavelength === points[i - 1].halfWavelength);
  if (points.length < 3 || gap || duplicate) {
    const missing = fail('INPUT_REQUIRED', gap
      ? 'The curve has points without a computed load factor.'
      : 'At least three points at distinct half-wavelengths are required.');
    return { ...missing, local: missing, distortional: missing, minima: [] };
  }

  const minima = interiorMinima(points).map(minimum => {
    const ratio = minimum.foldTranslationRatio;
    let mode = 'UNCLASSIFIED';
    if (ratio !== null && ratio <= LOCAL_MAX) mode = 'LOCAL';
    else if (ratio !== null && ratio >= DISTORTIONAL_MIN) mode = 'DISTORTIONAL';
    return { ...minimum, mode };
  });
  const unclear = minima.some(minimum => minimum.mode === 'UNCLASSIFIED');
  const risingFromStart = points[0].loadFactor <= points[1].loadFactor;
  const pick = (mode, name) => {
    const found = minima.filter(minimum => minimum.mode === mode)
      .sort((a, b) => a.loadFactor - b.loadFactor)[0];
    if (found) {
      return { status: 'COMPUTED', ...found, reference: 'AISI S100-16 Appendix 2 (numerical elastic buckling)' };
    }
    if (unclear) {
      return fail('REVIEW_REQUIRED', `No clear ${name} minimum; the mode shape of another minimum is ambiguous.`);
    }
    if (risingFromStart) {
      return fail('INPUT_REQUIRED', `No ${name} minimum found; the curve rises from its first point, so add shorter half-wavelengths.`);
    }
    return fail('NOT_APPLICABLE', `The signature curve has no distinct ${name} minimum in the sampled range.`);
  };
  const local = pick('LOCAL', 'local');
  const distortional = pick('DISTORTIONAL', 'distortional');
  const status = [local, distortional].map(item => item.status).find(value => value !== 'COMPUTED') ?? 'COMPUTED';
  return { status, local, distortional, minima };
}
