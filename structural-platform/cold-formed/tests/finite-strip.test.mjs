import assert from 'node:assert/strict';
import test from 'node:test';
import {
  criticalLocalDistortional, largestGeneralizedEigenpair, signatureCurve, subdivideStrips,
} from '../finite-strip.mjs';

// Expected values are closed-form plate/column/beam theory or a cited publication,
// never output of the module under test.
const E = 203000;
const nu = 0.3;
const G = E / (2 * (1 + nu));
const near = (actual, expected, tolerance, label = '') => assert.ok(
  Math.abs(actual / expected - 1) <= tolerance, `${label} actual ${actual}, expected ${expected}`,
);
const logSpace = (from, to, count) => Array.from(
  { length: count }, (_, i) => from * (to / from) ** (i / (count - 1)),
);

/** Buckling coefficient k of a flat plate, width 100, t 1, at half-wavelength a. */
function plateK({ a, stress = [1, 1], edges = [{}, {}], strips = 12 }) {
  const b = 100;
  const mesh = subdivideStrips({
    nodes: [{ x: 0, y: 0 }, { x: b, y: 0 }], strips: [{ i: 0, j: 1, t: 1 }], stressAtNode: stress,
  }, strips);
  const [point] = signatureCurve({
    ...mesh, E, nu, halfWavelengths: [a], restraints: edges.map((edge, node) => ({ node, ...edge })),
  });
  assert.equal(point.status, 'COMPUTED');
  return point.loadFactor / (Math.PI ** 2 * E / (12 * (1 - nu ** 2)) * (1 / b) ** 2);
}
const pinned = { uy: true };
const clamped = { uy: true, theta: true };

test('plate, simply supported edges: k = (b/a + a/b)^2, minimum 4', () => {
  for (const a of [60, 100, 170]) {
    near(plateK({ a, edges: [pinned, pinned] }), (100 / a + a / 100) ** 2, 1e-3, `a=${a}`);
  }
});

test('plate, one free edge: k tends to 6(1-nu)/pi^2 = 0.4255 plus (b/a)^2', () => {
  const a = 2000;
  near(plateK({ a, edges: [pinned, {}] }), 6 * (1 - nu) / Math.PI ** 2 + (100 / a) ** 2, 0.005);
});

test('plate, pure in-plane bending: k = 23.9 at a/b = 2/3', () => {
  near(plateK({ a: 200 / 3, stress: [1, -1], edges: [pinned, pinned], strips: 16 }), 23.9, 0.005);
});

test('plate, clamped edges: minimum k = 6.97', () => {
  const k = logSpace(55, 80, 15).map(a => plateK({ a, edges: [clamped, clamped] }));
  near(Math.min(...k), 6.97, 0.005);
});

test('refining the plate mesh converges from above', () => {
  const k = [1, 2, 4, 8].map(strips => plateK({ a: 100, edges: [pinned, pinned], strips }));
  for (let i = 1; i < k.length; i++) assert.ok(k[i] <= k[i - 1] + 1e-9 && k[i] >= 4 - 1e-6);
});

// Unlipped channel with sharp midline corners: h x b x t, closed-form warping properties.
const h = 100;
const b = 50;
const t = 2;
const channel = stress => {
  const nodes = [{ x: b, y: 0 }, { x: 0, y: 0 }, { x: 0, y: h }, { x: b, y: h }];
  return subdivideStrips({
    nodes, strips: [0, 1, 2].map(i => ({ i, j: i + 1, t })), stressAtNode: nodes.map(stress),
  }, 10);
};
const area = t * (h + 2 * b);
const xBar = b * b * t / area;
const Ix = t * h ** 3 / 12 + 2 * b * t * (h / 2) ** 2;
const Iy = 2 * t * b ** 3 / 3 - area * xBar ** 2;
const J = (h + 2 * b) * t ** 3 / 3;
const Cw = t * b ** 3 * h ** 2 / 12 * (3 * b + 2 * h) / (6 * b + h);
const xo = xBar + 3 * b * b / (6 * b + h);
const roSquared = (Ix + Iy) / area + xo ** 2;

test('long column: lowest of flexural and flexural-torsional closed form', () => {
  for (const L of [1500, 4000]) {
    const px = Math.PI ** 2 * E * Ix / L ** 2;
    const py = Math.PI ** 2 * E * Iy / L ** 2;
    const pt = (G * J + Math.PI ** 2 * E * Cw / L ** 2) / roSquared;
    const beta = 1 - xo ** 2 / roSquared;
    const pft = (px + pt - Math.sqrt((px + pt) ** 2 - 4 * beta * px * pt)) / (2 * beta);
    const [point] = signatureCurve({ ...channel(() => 1), E, nu, halfWavelengths: [L] });
    near(point.loadFactor * area, Math.min(py, pft), 0.015, `L=${L}`);
  }
  // The two lengths must exercise both branches.
  const py = L => Math.PI ** 2 * E * Iy / L ** 2;
  const twist = L => (G * J + Math.PI ** 2 * E * Cw / L ** 2) / roSquared;
  assert.ok(twist(1500) < py(1500) && twist(4000) > py(4000));
});

test('long beam: lateral-torsional buckling closed form', () => {
  const L = 3000;
  const moment = Math.PI / L * Math.sqrt(E * Iy * G * J * (1 + Math.PI ** 2 * E * Cw / (G * J * L ** 2)));
  const [point] = signatureCurve({
    ...channel(({ y }) => (y - h / 2) / (h / 2)), E, nu, halfWavelengths: [L],
  });
  near(point.loadFactor * Ix / (h / 2), moment, 0.015);
});

test('square tube: each wall buckles with k = 4 and no distortional minimum', () => {
  const nodes = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
  const mesh = subdivideStrips({
    nodes, strips: [0, 1, 2, 3].map(i => ({ i, j: (i + 1) % 4, t: 1 })), stressAtNode: [1, 1, 1, 1],
  }, 8);
  const result = criticalLocalDistortional(signatureCurve({ ...mesh, E, nu, halfWavelengths: logSpace(40, 1000, 25) }));
  near(result.local.loadFactor, 4 * Math.PI ** 2 * E / (12 * (1 - nu ** 2)) * 1e-4, 0.005);
  near(result.local.halfWavelength, 100, 0.03);
  assert.equal(result.distortional.status, 'NOT_APPLICABLE');
  assert.equal(result.status, 'NOT_APPLICABLE');
});

/** Lipped C on its midline, from out-to-out dimensions and inside radius. */
function lippedChannel(H, B, D, thickness, insideRadius) {
  const R = insideRadius + thickness / 2;
  const height = H - thickness;
  const width = B - thickness;
  const lip = D - thickness / 2;
  const nodes = [];
  const line = (x0, y0, x1, y1, n) => {
    for (let i = nodes.length ? 1 : 0; i <= n; i++) {
      nodes.push({ x: x0 + (x1 - x0) * i / n, y: y0 + (y1 - y0) * i / n });
    }
  };
  const arc = (cx, cy, start) => {
    for (let i = 1; i <= 3; i++) {
      const angle = start - Math.PI / 2 * i / 3;
      nodes.push({ x: cx + R * Math.cos(angle), y: cy + R * Math.sin(angle) });
    }
  };
  line(width, lip, width, R, 3);
  arc(width - R, R, 0);
  line(width - R, 0, R, 0, 8);
  arc(R, R, -Math.PI / 2);
  line(0, R, 0, height - R, 16);
  arc(R, height - R, Math.PI);
  line(R, height, width - R, height, 8);
  arc(width - R, height - R, Math.PI / 2);
  line(width, height - R, width, height - lip, 3);
  return { nodes, strips: nodes.slice(1).map((_, i) => ({ i, j: i + 1, t: thickness })), height };
}

test('published benchmark: 9CS2.5x059 major-axis bending', () => {
  // CFSEI Tech Note G102-09, Example 8.1 and Figure 6: 9 x 2.5 x 0.773 x 0.059 in,
  // corner radius 0.1875 in, Fy = 55 ksi; Mcrl/My = 0.67 and Mcrd/My = 0.85 (two decimals).
  // The note does not state E or whether the radius is inside; E = 29500 ksi (AISI)
  // and an inside radius are assumed here.
  const inch = 25.4;
  const ksi = 6.894757;
  const { height, ...mesh } = lippedChannel(9 * inch, 2.5 * inch, 0.773 * inch, 0.059 * inch, 0.1875 * inch);
  const curve = signatureCurve({
    ...mesh, E: 29500 * ksi, nu, halfWavelengths: logSpace(40, 3000, 40),
    stressAtNode: mesh.nodes.map(({ y }) => 55 * ksi * (y - height / 2) / (4.5 * inch)),
  });
  const result = criticalLocalDistortional(curve);
  assert.equal(result.status, 'COMPUTED');
  assert.ok(Math.abs(result.local.loadFactor - 0.67) < 0.01, `local ${result.local.loadFactor}`);
  assert.ok(Math.abs(result.distortional.loadFactor - 0.85) < 0.01, `distortional ${result.distortional.loadFactor}`);
  assert.ok(result.local.halfWavelength < result.distortional.halfWavelength);
});

test('load factor scales inversely with stress and is independent of position and rotation', () => {
  const base = channel(() => 1);
  const solve = change => signatureCurve({ ...base, ...change, E, nu, halfWavelengths: [120] })[0].loadFactor;
  const reference = solve({});
  near(solve({ stressAtNode: base.stressAtNode.map(value => 250 * value) }) * 250, reference, 1e-9);
  near(solve({ nodes: base.nodes.map(({ x, y }) => ({
    x: 30 + 0.6 * x - 0.8 * y, y: -70 + 0.8 * x + 0.6 * y,
  })) }), reference, 1e-7);
});

test('mode shape is normalized to unit cross-section translation', () => {
  const [point] = signatureCurve({ ...channel(() => 1), E, nu, halfWavelengths: [120] });
  near(Math.max(...point.modeShape.map(({ ux, uy }) => Math.hypot(ux, uy))), 1, 1e-12);
});

test('eigen solver: known eigenvalues, repeated values, and rejection of indefinite B', () => {
  // Path-graph matrix: eigenvalues 2 - 2cos(i pi / (n + 1)).
  const n = 12;
  const path = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (
    i === j ? 2 : Math.abs(i - j) === 1 ? -1 : 0)));
  const identity = path.map((row, i) => row.map((_, j) => Number(i === j)));
  near(largestGeneralizedEigenpair(path, identity).value, 2 - 2 * Math.cos(n * Math.PI / (n + 1)), 1e-12);
  // det(A - mu B) = 6 mu^2 - 5 mu - 8 for this dense pair.
  const A = [[1, 3], [3, 1]];
  const pair = largestGeneralizedEigenpair(A, [[2, 0], [0, 3]]);
  near(pair.value, (5 + Math.sqrt(217)) / 12, 1e-12);
  near(A[0][0] * pair.vector[0] + A[0][1] * pair.vector[1], pair.value * 2 * pair.vector[0], 1e-10);
  const repeated = largestGeneralizedEigenpair(identity, identity);
  near(repeated.value, 1, 1e-12);
  assert.ok(repeated.relativeResidual < 1e-10);
  assert.equal(largestGeneralizedEigenpair(A, [[1, 2], [2, 1]]).status, 'NOT_APPLICABLE');
});

test('tension gives no buckling load; invalid input is explicit', () => {
  const [tension] = signatureCurve({ ...channel(() => -1), E, nu, halfWavelengths: [120] });
  assert.equal(tension.status, 'NOT_APPLICABLE');
  assert.equal(tension.loadFactor, null);
  const valid = { ...channel(() => 1), E, nu, halfWavelengths: [120] };
  for (const change of [{ E: undefined }, { nu: 0.5 }, { halfWavelengths: [0] }, { stressAtNode: [1] },
    { strips: [{ i: 0, j: 99, t }] }, { nodes: [] }, { restraints: [{ node: -1 }] }]) {
    assert.equal(signatureCurve({ ...valid, ...change }).status, 'INPUT_REQUIRED', JSON.stringify(change));
  }
  assert.equal(signatureCurve().status, 'INPUT_REQUIRED');
});

test('minima identification: missing, ambiguous and incomplete curves stay explicit', () => {
  const curve = (values, ratio) => values.map((loadFactor, i) => ({
    loadFactor, halfWavelength: 50 * 1.5 ** i, foldTranslationRatio: ratio,
  }));
  const falling = criticalLocalDistortional(curve([5, 4, 3, 2], 0));
  assert.deepEqual([falling.local.status, falling.distortional.status], ['NOT_APPLICABLE', 'NOT_APPLICABLE']);
  assert.equal(criticalLocalDistortional(curve([2, 3, 2.5, 1], 0)).local.status, 'INPUT_REQUIRED');
  assert.equal(criticalLocalDistortional(curve([3, 2, 3, 1], 0.27)).status, 'REVIEW_REQUIRED');
  assert.equal(criticalLocalDistortional(curve([3, 2, 3, 1], undefined)).status, 'REVIEW_REQUIRED');
  assert.equal(criticalLocalDistortional(curve([3, 2], 0)).status, 'INPUT_REQUIRED');
  assert.equal(criticalLocalDistortional(curve([3, null, 2, 3], 0)).status, 'INPUT_REQUIRED');
  assert.equal(criticalLocalDistortional({ status: 'INPUT_REQUIRED', reason: 'x' }).status, 'INPUT_REQUIRED');
  const single = criticalLocalDistortional(curve([3, 2, 3, 1], 0.9));
  assert.deepEqual([single.local.status, single.distortional.status], ['NOT_APPLICABLE', 'COMPUTED']);
  near(single.distortional.loadFactor, 2, 1e-12);
});
