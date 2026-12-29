import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeBeam } from '../beam-analysis.mjs';

const E = 200000;
const I = 5e6;
const EI = E * I;
const near = (actual, expected, rel = 1e-9, abs = 1e-7) => assert.ok(
  Math.abs(actual - expected) <= Math.max(abs, Math.abs(expected) * rel), `${actual} != ${expected}`);
const U = (loads, extra = {}) => ({ // one unit-factor LRFD combination
  elasticModulus: E, inertia: I, loadCases: { L: { loads } }, combinations: { LRFD: [{ id: 'U', factors: { L: 1 } }] }, ...extra,
});
const run = (input) => {
  const r = analyzeBeam(input);
  assert.equal(r.status, 'COMPUTED', r.reason);
  return r;
};
const first = (input) => run(input).LRFD.combinations[0];
const station = (c, x) => c.stations.find((s) => Math.abs(s.x - x) < 1e-5);

/** Independent oracle: direct stiffness with a uniform mesh, uniform load only. */
function stiffnessOracle({ length, supports, inertiaAt, w, size }) {
  const n = Math.round(length / size);
  const N = 2 * (n + 1);
  const K = Array.from({ length: N }, () => new Float64Array(N));
  const F = new Float64Array(N);
  for (let e = 0; e < n; e += 1) {
    const k = E * inertiaAt((e + 0.5) * size) / size; // rotations scaled by size
    const ke = [[12, 6, -12, 6], [6, 4, -6, 2], [-12, -6, 12, -6], [6, 2, -6, 4]];
    const fe = [-w * size / 2, -w * size / 12, -w * size / 2, w * size / 12];
    for (let i = 0; i < 4; i += 1) {
      F[2 * e + i] += fe[i];
      for (let j = 0; j < 4; j += 1) K[2 * e + i][2 * e + j] += ke[i][j] * k / size ** 2;
    }
  }
  const fixed = new Set(supports.map((x) => 2 * Math.round(x / size)));
  const free = [...Array(N).keys()].filter((i) => !fixed.has(i));
  const A = free.map((i) => [...free.map((j) => K[i][j]), F[i]]);
  for (let c = 0; c < free.length; c += 1) {
    for (let r = c + 1; r < Math.min(free.length, c + 5); r += 1) {
      const m = A[r][c] / A[c][c];
      if (m) for (let j = c; j <= free.length; j += 1) A[r][j] -= m * A[c][j];
    }
  }
  const u = new Float64Array(N);
  for (let c = free.length - 1; c >= 0; c -= 1) {
    let v = A[c][free.length];
    for (let j = c + 1; j < free.length; j += 1) v -= A[c][j] * u[free[j]];
    u[free[c]] = v / A[c][c];
  }
  return {
    deflection: (x) => u[2 * Math.round(x / size)],
    reactions: supports.map((x) => { const i = 2 * Math.round(x / size); return K[i].reduce((s, k, j) => s + k * u[j], 0) - F[i]; }),
  };
}

test('simple beam, uniform load: closed form', () => {
  const L = 6000; const w = 2;
  const c = first(U([{ type: 'uniform', w }], { scheme: 'SIMPLE', spans: [L] }));
  near(c.reactions[0].R, w * L / 2); near(c.reactions[1].R, w * L / 2);
  near(c.extrema.M.max.value, w * L ** 2 / 8); near(c.extrema.M.max.x, L / 2);
  near(c.extrema.V.max.value, w * L / 2); near(c.extrema.V.min.value, -w * L / 2);
  near(c.extrema.deflection.min.value, -5 * w * L ** 4 / (384 * EI));
  near(c.zones[0].lengthOverDeflection, L / (5 * w * L ** 4 / (384 * EI)));
  assert.deepEqual(c.inflectionPoints, []);
});

test('simple beam, eccentric point load: closed form and shear jump', () => {
  const L = 6000; const P = 9000; const a = 4000; const b = L - a;
  const c = first(U([{ type: 'point', P, x: a }], { scheme: 'SIMPLE', spans: [L] }));
  near(c.extrema.M.max.value, P * a * b / L);
  const s = station(c, a);
  near(s.left.V, P * b / L); near(s.right.V, -P * a / L); near(s.left.M, s.right.M);
  near(s.deflection, -P * a * a * b * b / (3 * EI * L));
  const x = Math.sqrt((L * L - b * b) / 3); // maximum lies in the longer part a
  near(c.extrema.deflection.min.x, x, 1e-7);
  near(c.extrema.deflection.min.value, -P * b * (L * L - b * b) ** 1.5 / (9 * Math.sqrt(3) * L * EI));
});

test('simple beam, triangular load: closed form', () => {
  const L = 6000; const w = 3;
  const c = first(U([{ type: 'trapezoidal', w1: 0, w2: w, x1: 0, x2: L }], { scheme: 'SIMPLE', spans: [L] }));
  near(c.reactions[0].R, w * L / 6); near(c.reactions[1].R, w * L / 3);
  near(c.extrema.M.max.x, L / Math.sqrt(3), 1e-8);
  near(c.extrema.M.max.value, w * L * L / (9 * Math.sqrt(3)));
  near(c.extrema.deflection.min.value, -0.00652219 * w * L ** 4 / EI, 1e-5);
});

test('simple beam, partial uniform load: statics', () => {
  const L = 5000; const w = 4; const x1 = 1000; const x2 = 2500;
  const c = first(U([{ type: 'uniform', w, x1, x2 }], { scheme: 'SIMPLE', spans: [L] }));
  const W = w * (x2 - x1); const R0 = W * (L - (x1 + x2) / 2) / L;
  near(c.reactions[0].R, R0);
  near(c.extrema.M.max.x, x1 + R0 / w); near(c.extrema.M.max.value, R0 * (x1 + R0 / w / 2));
});

test('overhang: tip load, tip deflection, uplift reaction', () => {
  const L = 5000; const a = 1200; const P = 1500;
  for (const [side, x] of [['overhangRight', L + a], ['overhangLeft', 0]]) {
    const c = first(U([{ type: 'point', P, x }], { scheme: 'SIMPLE', spans: [L], [side]: a }));
    near(station(c, x).deflection, -P * a * a * (L + a) / (3 * EI));
    near(c.extrema.M.min.value, -P * a);
    const far = side === 'overhangRight' ? 0 : 1;
    near(c.reactions[far].R, -P * a / L); near(c.reactions[1 - far].R, P * (L + a) / L);
    near(c.extrema.deflection.max.value, P * a * L * L / (9 * Math.sqrt(3) * EI));
  }
});

test('point load directly on a support goes only to that reaction', () => {
  const c = first(U([{ type: 'point', P: 700, x: 4000 }], { scheme: 'CONTINUOUS', spans: [4000, 4000] }));
  near(c.reactions[1].R, 700); near(c.extrema.V.max.value, 0); near(c.extrema.deflection.min.value, 0);
});

test('two and three equal spans, uniform load: closed form', () => {
  const L = 5000; const w = 1.7;
  const two = first(U([{ type: 'uniform', w }], { scheme: 'CONTINUOUS', spans: [L, L] }));
  [0.375, 1.25, 0.375].forEach((k, i) => near(two.reactions[i].R, k * w * L));
  near(two.extrema.M.min.value, -w * L * L / 8); near(two.extrema.M.max.value, 9 * w * L * L / 128);
  assert.equal(two.inflectionPoints.length, 2);
  near(two.inflectionPoints[0], 0.75 * L); near(two.inflectionPoints[1], 1.25 * L);
  near(two.extrema.deflection.min.value, -w * L ** 4 / (184.6 * EI), 1e-3);
  const three = first(U([{ type: 'uniform', w }], { scheme: 'CONTINUOUS', spans: [L, L, L] }));
  [0.4, 1.1, 1.1, 0.4].forEach((k, i) => near(three.reactions[i].R, k * w * L));
  near(three.reactions[1].M, -0.1 * w * L * L); near(three.zones[1].M.max.value, 0.025 * w * L * L);
});

test('unequal spans, one span loaded: three-moment equation by hand', () => {
  const [L1, L2] = [4000, 7000]; const w = 2;
  const c = first(U([{ type: 'uniform', w, span: 1 }], { scheme: 'CONTINUOUS', spans: [L1, L2] }));
  const M = -w * L2 ** 3 / (8 * (L1 + L2));
  near(c.reactions[1].M, M); near(c.reactions[0].R, M / L1); near(c.reactions[2].R, w * L2 / 2 + M / L2);
});

test('two-span lapped beam: closed form with doubled lap stiffness', () => {
  const L = 6000; const lap = 900; const w = 2; const d = L - lap;
  // Half beam is a propped cantilever: zero deflection at the outer support gives R.
  const J2 = (d ** 3 + (L ** 3 - d ** 3) / 2) / 3; const J3 = (d ** 4 + (L ** 4 - d ** 4) / 2) / 4;
  const R = w / 2 * J3 / J2;
  const r = run(U([{ type: 'uniform', w }], { scheme: 'CONTINUOUS_LAPPED', spans: [L, L], laps: [{ support: 1, left: lap, right: lap }] }));
  const c = r.LRFD.combinations[0];
  near(c.reactions[0].R, R); near(c.reactions[1].M, R * L - w * L * L / 2);
  assert.ok(c.reactions[1].M < -w * L * L / 8, 'a stiffer support region attracts moment');
  assert.equal(r.assumptions.lapStiffness.defaultFactor, 1);
  assert.deepEqual(r.segments.map((s) => s.inertia), [I, 2 * I, 2 * I, I]);
});

test('unequal lapped spans with overhang agree with an independent stiffness solution', () => {
  const spans = [4000, 6000, 5000]; const inertia = [4e6, 6e6, 5e6]; const w = 1.5;
  const laps = [{ support: 1, left: 500, right: 800 }, { support: 2, left: 700, right: 400, inertiaFactor: 0.8 }];
  const c = first(U([{ type: 'uniform', w }], { scheme: 'CONTINUOUS_LAPPED', spans, inertia, laps, overhangLeft: 600, overhangRight: 900 }));
  const supports = [600, 4600, 10600, 15600];
  const inertiaAt = (x) => {
    if (x > 4100 && x < 5400) return 10e6;
    if (x > 9900 && x < 11000) return 0.8 * 11e6;
    return x < 4600 ? 4e6 : x < 10600 ? 6e6 : 5e6;
  };
  const oracle = stiffnessOracle({ length: 16500, supports, inertiaAt, w, size: 100 });
  oracle.reactions.forEach((R, i) => near(c.reactions[i].R, R, 1e-6));
  let compared = 0;
  for (const s of c.stations) {
    if (Math.abs(s.x / 100 - Math.round(s.x / 100)) > 1e-6) continue;
    near(s.deflection, oracle.deflection(s.x), 1e-5, 1e-5); compared += 1;
  }
  assert.ok(compared > 30);
});

test('lap limits: zero lap equals no lap, full lap equals twice the inertia', () => {
  const loads = [{ type: 'uniform', w: 2 }, { type: 'point', P: 3000, x: 1500 }];
  const spans = [5000, 5000];
  const lapped = (left, right, extra) => run(U(loads, { scheme: 'CONTINUOUS_LAPPED', spans, laps: [{ support: 1, left, right }], ...extra }));
  const plain = first(U(loads, { scheme: 'CONTINUOUS', spans }));
  const zero = lapped(0, 0);
  near(zero.LRFD.combinations[0].reactions[1].M, plain.reactions[1].M);
  assert.equal(zero.warnings.length, 1);
  const full = lapped(5000, 5000).LRFD.combinations[0];
  near(full.reactions[1].M, plain.reactions[1].M);
  near(full.extrema.deflection.min.value, plain.extrema.deflection.min.value / 2);
  const half = lapped(700, 700, { lapInertiaFactor: 0.5 }).LRFD.combinations[0];
  near(half.reactions[1].M, plain.reactions[1].M); // 0.5 * 2I = I
  const tiny = lapped(1e-3, 1e-3).LRFD.combinations[0];
  near(tiny.reactions[1].M, plain.reactions[1].M, 1e-5);
});

test('lap geometry: overlapping laps are unsupported; touching laps are solved', () => {
  const make = (a, b) => U([{ type: 'uniform', w: 1 }], { scheme: 'CONTINUOUS_LAPPED', spans: [5000, 4000, 5000],
    laps: [{ support: 1, left: 500, right: a }, { support: 2, left: b, right: 500 }] });
  assert.equal(analyzeBeam(make(2000, 2000)).status, 'COMPUTED');
  assert.equal(analyzeBeam(make(2000, 2001)).status, 'NOT_APPLICABLE');
  assert.equal(analyzeBeam(make(4500, 0)).status, 'NOT_APPLICABLE');
  assert.equal(analyzeBeam(make(-1, 0)).status, 'INPUT_REQUIRED');
});

test('member shares follow inertia, sum to the total, and stop at the lap end', () => {
  const inertia = [4e6, 6e6];
  const c = first(U([{ type: 'uniform', w: 2 }], { scheme: 'CONTINUOUS_LAPPED', spans: [5000, 5000], inertia, laps: [{ support: 1, left: 600, right: 800 }] }));
  const s = station(c, 5000);
  for (const side of [s.left, s.right]) {
    assert.deepEqual(side.members.map((m) => m.member), [0, 1]);
    near(side.members[0].M, 0.4 * side.M); near(side.members[1].V, 0.6 * side.V);
    near(side.members[0].M + side.members[1].M, side.M);
  }
  assert.deepEqual(station(c, 4400).left.members.map((m) => m.member), [0]);
  assert.deepEqual(station(c, 4400).right.members.map((m) => m.member), [0, 1]);
  assert.deepEqual(station(c, 5800).right.members.map((m) => m.member), [1]);
  assert.ok(c.concurrentPairs.some((p) => p.location === 'lap end, left of support 1' && p.side === 'left'));
});

test('self weight counts both members in the lap', () => {
  const c = first({ scheme: 'CONTINUOUS_LAPPED', spans: [5000, 5000], laps: [{ support: 1, left: 500, right: 700 }], elasticModulus: E, inertia: I,
    selfWeight: { area: 600, unitWeight: 1e-4 }, loadCases: { D: { selfWeight: true } }, combinations: { LRFD: [{ id: 'D', factors: { D: 1 } }] } });
  near(c.equilibrium.totalLoad, 0.06 * (10000 + 1200));
});

const mixed = () => ({
  scheme: 'CONTINUOUS_LAPPED', spans: [5000, 6500, 4500], overhangRight: 800, elasticModulus: E, inertia: [5e6, 4e6, 5e6],
  laps: [{ support: 1, left: 600, right: 650 }, { support: 2, left: 550, right: 500 }], selfWeight: { weightPerLength: 0.05 },
  loadCases: {
    D: { selfWeight: true, loads: [{ type: 'uniform', w: 0.4 }] },
    L: { loads: [{ type: 'trapezoidal', w1: 0.5, w2: 2, x1: 700, x2: 9000 }, { type: 'point', P: 2500, span: 1, x: 3000 }] },
    W: { loads: [{ type: 'uniform', w: -2.2 }] },
  },
  combinations: {
    LRFD: [{ id: 'GRAVITY', factors: { D: 1.2, L: 1.6 } }, { id: 'UPLIFT', factors: { D: 0.9, W: 1 } }],
    ASD: [{ id: 'GRAVITY', factors: { D: 1, L: 1 } }, { id: 'UPLIFT', factors: { D: 0.6, W: 0.6 } }],
    deflection: [{ id: 'LIVE', factors: { L: 1 } }],
  },
});

test('superposition, equilibrium and compatibility for mixed loads', () => {
  const r = run(mixed());
  for (const group of ['LRFD', 'ASD', 'deflection']) for (const c of r[group].combinations) {
    c.reactions.forEach((x, j) => near(x.R, Object.entries(c.factors).reduce((s, [id, f]) => s + f * r.loadCases[id].reactions[j].R, 0)));
    const load = Math.abs(c.equilibrium.totalLoad);
    assert.ok(Math.abs(c.equilibrium.forceResidual) < 1e-9 * load);
    assert.ok(Math.abs(c.equilibrium.momentResidual) < 1e-9 * load * r.geometry.length);
    r.geometry.supports.forEach((x) => near(station(c, x).deflection, 0));
    near(c.stations.at(-1).left.M, 0, 0, 1e-3); near(c.stations.at(-1).left.V, 0, 0, 1e-6);
    c.inflectionPoints.forEach((x) => near(station(c, x).left.M, 0, 0, 1));
  }
});

test('deflection and slope are continuous and dM/dx = V along the beam', () => {
  const c = run({ ...mixed(), divisionsPerSpan: 400 }).LRFD.combinations[0];
  for (let i = 1; i < c.stations.length; i += 1) {
    const [a, b] = [c.stations[i - 1], c.stations[i]]; const h = b.x - a.x;
    // Trapezoidal rule against the independent end values; error is O(h^3).
    near(b.left.M - a.right.M, h * (a.right.V + b.left.V) / 2, 1e-3, 50);
    near(b.deflection - a.deflection, h * (a.slope + b.slope) / 2, 1e-3, 1e-4);
  }
});

test('symmetry: mirrored beam gives mirrored results', () => {
  const input = mixed(); const len = 16800;
  const mirrored = { ...input, spans: [...input.spans].reverse(), overhangRight: 0, overhangLeft: 800,
    laps: [{ support: 1, left: 500, right: 550 }, { support: 2, left: 650, right: 600 }],
    loadCases: { ...input.loadCases, L: { loads: [{ type: 'trapezoidal', w1: 2, w2: 0.5, x1: len - 9000, x2: len - 700 }, { type: 'point', P: 2500, x: len - 8000 }] } } };
  const a = run(input).LRFD.combinations[0]; const b = run(mirrored).LRFD.combinations[0];
  a.reactions.forEach((r, i) => { near(r.R, b.reactions[3 - i].R); near(r.M, b.reactions[3 - i].M, 1e-9, 1e-3); });
  near(a.extrema.deflection.min.value, b.extrema.deflection.min.value);
  near(a.extrema.V.max.value, -b.extrema.V.min.value);
});

test('envelopes keep the governing combination and never mix LRFD with ASD', () => {
  const r = run(mixed());
  assert.equal(r.LRFD.envelope.extrema.M.max.combination, 'GRAVITY');
  assert.equal(r.LRFD.envelope.reactions[1].min.combination, 'UPLIFT');
  for (const group of ['LRFD', 'ASD']) {
    const { combinations, envelope } = r[group];
    envelope.stations.forEach((e, i) => {
      const all = combinations.flatMap((c) => [c.stations[i].left, c.stations[i].right].filter((f) => f.members.length));
      near(e.M.max.value, Math.max(...all.map((f) => f.M))); near(e.V.min.value, Math.min(...all.map((f) => f.V)));
      const c = combinations.find((k) => k.id === e.M.max.combination);
      near(c.stations[i][e.M.max.side].V, e.M.max.V); // concurrent, same combination and side
    });
    near(envelope.extrema.M.max.value, Math.max(...envelope.stations.map((e) => e.M.max.value)));
  }
  assert.ok(r.ASD.envelope.extrema.M.max.value < r.LRFD.envelope.extrema.M.max.value);
});

test('deflectionInertia changes only the deflection group', () => {
  const base = U([{ type: 'uniform', w: 2 }], { scheme: 'SIMPLE', spans: [5000] });
  base.combinations.deflection = [{ id: 'S', factors: { L: 1 } }];
  const a = run(base); const b = run({ ...base, deflectionInertia: I / 2 });
  near(b.deflection.envelope.extrema.deflection.min.value, 2 * a.deflection.envelope.extrema.deflection.min.value);
  near(b.LRFD.envelope.extrema.deflection.min.value, a.LRFD.envelope.extrema.deflection.min.value);
  assert.equal(a.ASD.status, 'INPUT_REQUIRED');
});

test('a very short segment does not degrade the result', () => {
  const L = 6000;
  const c = first(U([{ type: 'uniform', w: 2 }, { type: 'point', P: 0, x: 0.001 }, { type: 'point', P: 0, x: L - 0.0005 }], { scheme: 'CONTINUOUS', spans: [L, L] }));
  near(c.reactions[1].M, -2 * L * L / 8);
});

test('zero load returns zeros, no inflection points', () => {
  const c = first(U([], { scheme: 'CONTINUOUS', spans: [3000, 3000] }));
  assert.equal(c.extrema.M.max.value, 0); assert.deepEqual(c.inflectionPoints, []);
  assert.equal(c.zones[0].lengthOverDeflection, null);
});

test('missing or unsupported input is reported, not guessed', () => {
  const ok = U([{ type: 'uniform', w: 1 }], { scheme: 'CONTINUOUS', spans: [3000, 3000] });
  const status = (patch) => { const r = analyzeBeam({ ...ok, ...patch }); assert.ok(r.reason, 'reason expected'); return r.status; };
  assert.equal(analyzeBeam().status, 'INPUT_REQUIRED');
  for (const patch of [{ elasticModulus: undefined }, { inertia: undefined }, { inertia: [I] }, { spans: [3000] }, { spans: [3000, NaN] },
    { laps: [{ support: 1, left: 100, right: 100 }] }, { scheme: 'CONTINUOUS_LAPPED' }, { loadCases: {} }, { combinations: undefined }, { combinations: {} },
    { combinations: { LRFD: [{ id: 'X', factors: { MISSING: 1 } }] } }, { loadCases: { L: { selfWeight: true } } },
    { loadCases: { L: { loads: [{ type: 'point', P: 1, x: 7000 }] } } }, { loadCases: { L: { loads: [{ type: 'point', P: 1, x: 3500, span: 0 }] } } }]) {
    assert.equal(status(patch), 'INPUT_REQUIRED', JSON.stringify(patch));
  }
  assert.equal(status({ scheme: 'FRAME' }), 'NOT_APPLICABLE');
  assert.equal(status({ loadCases: { L: { loads: [{ type: 'moment', M: 1, x: 5 }] } } }), 'NOT_APPLICABLE');
});

test('input is not mutated and output is plain finite JSON', () => {
  const input = mixed(); const copy = structuredClone(input);
  const r = run(input);
  assert.deepEqual(input, copy);
  assert.deepEqual(JSON.parse(JSON.stringify(r)), r);
});
