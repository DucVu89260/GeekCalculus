import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSection, grossProperties } from '../geometry.mjs';
import * as S from '../strength.mjs';
import { checkBeam, serviceInertia, shearLagRatio, upliftFactor } from '../beam-check.mjs';

const make = (type, t = 2, depth = 200) => buildSection({ type, depth, flangeTop: 65, flangeBottom: 65, lipTop: 20, lipBottom: 20, thickness: t, insideRadius: 3, lipAngleDeg: 90 });
const material = S.designMaterial({ Fy: 350, Fu: 420, ductilityPath: 'A3.1.1' });
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} != ${b}`);
const w = 1.5; // N/mm
const setup = (scheme, spans, more = {}, type = 'Z') => ({
  beam: { scheme, spans, loadCases: { D: { loads: [{ type: 'uniform', w }] } }, combinations: { LRFD: [{ id: 'L1', factors: { D: 1.6 } }], ASD: [{ id: 'A1', factors: { D: 1 } }], deflection: [{ id: 'S', factors: { D: 1 } }] }, ...more.beam },
  members: { section: make(type) }, material, bracing: { top: 'CONTINUOUS', bottom: 'SUPPORTS' }, supports: { bearingLength: 100, fastened: true }, deflection: { limitRatio: 150 }, ...more, ...(more.beam && { beam: { scheme, spans, loadCases: { D: { loads: [{ type: 'uniform', w }] } }, combinations: { LRFD: [{ id: 'L1', factors: { D: 1.6 } }], ASD: [{ id: 'A1', factors: { D: 1 } }], deflection: [{ id: 'S', factors: { D: 1 } }] }, ...more.beam } }),
});

test('simple beam: hand values for flexure, shear, web crippling and deflection', () => {
  const L = 5000; const r = checkBeam(setup('SIMPLE', [L])); const s = make('Z');
  const f = S.flexuralStrength(s, material, { Lb: 0 });
  near(r.ASD.governing.flexure.ratio, (w * L * L / 8) / (f.Mn / 1.67)); near(r.LRFD.governing.flexure.ratio, (1.6 * w * L * L / 8) / (0.9 * f.Mn));
  near(r.ASD.governing.shear.ratio, (w * L / 2) / (S.shearStrength(s, material).Vn / 1.6));
  const p = S.webCripplingStrength(s, material, { loadCase: 'EOF', bearingLength: 100, fastened: true });
  assert.equal(r.ASD.governing.webCrippling.loadCase, 'EOF'); near(r.ASD.governing.webCrippling.ratio, (w * L / 2) / (p.Pn / p.factor.omega));
  near(r.deflection.worst.demand, 5 * w * L ** 4 / (384 * material.E * r.deflectionInertia.values[0]));
  assert.ok(r.deflectionInertia.values[0] <= grossProperties(s).Ix);
});

test('two equal spans: support moment, IOF bearing and the H3-1 interaction', () => {
  const L = 5000; const r = checkBeam(setup('CONTINUOUS', [L, L])); const s = make('Z');
  const M = w * L * L / 8; const R = 1.25 * w * L;
  const at = r.ASD.checks.filter((c) => c.support === 1);
  const wc = at.find((c) => c.check === 'webCrippling'); assert.equal(wc.loadCase, 'IOF'); near(wc.demand, R);
  const p = S.webCripplingStrength(s, material, { loadCase: 'IOF', bearingLength: 100, fastened: true });
  const f = S.flexuralStrength(s, material, { sign: 'negative', Lb: 0 });
  near(at.find((c) => c.check === 'bendingCrippling').ratio, (0.91 * R / p.Pn + M / f.Mno) / (1.33 / 1.7));
  const neg = r.ASD.checks.find((c) => c.check === 'flexure' && c.x === L && c.side === 'left');
  assert.equal(neg.Lb, L); assert.ok(neg.demand < 0);
});

test('laps: braced and shared inside, single member outside, H3-3 only when confirmed', () => {
  const L = 6000; const laps = [{ support: 1, left: 600, right: 600 }];
  const plain = checkBeam(setup('CONTINUOUS_LAPPED', [L, L], { beam: { laps } }));
  const inside = plain.ASD.checks.filter((c) => c.check === 'flexure' && c.x === L && c.side === 'left');
  assert.equal(inside.length, 2); assert.ok(inside.every((c) => c.Lb === 0)); near(inside[0].demand, inside[1].demand);
  const end = plain.ASD.checks.filter((c) => c.check === 'flexure' && c.x === L - 600);
  assert.equal(end.find((c) => c.side === 'left').Lb, L - 600); assert.equal(end.filter((c) => c.side === 'right').length, 2);
  assert.equal(plain.ASD.governing.bendingCrippling.clause, 'H3-1');
  const nested = checkBeam(setup('CONTINUOUS_LAPPED', [L, L], { beam: { laps }, nestedZConfirmed: true }));
  const h = nested.ASD.checks.find((c) => c.check === 'bendingCrippling' && c.support === 1);
  assert.equal(h.clause, 'H3-3'); assert.ok(h.ratio < plain.ASD.checks.find((c) => c.check === 'bendingCrippling' && c.support === 1).ratio);
});

test('bracing: spacing shortens Lb, the inflection point is a brace only when asked, Cb AUTO matches theory', () => {
  const L = 6000; const run = (bracing) => checkBeam(setup('SIMPLE', [L], { bracing }));
  assert.equal(run({ top: 2000, bottom: 'SUPPORTS' }).ASD.checks.find((c) => c.check === 'flexure' && Math.abs(c.x - 3000) < 1e-3).Lb, 2000);
  near(run({ top: 'SUPPORTS', bottom: 'SUPPORTS', Cb: 'AUTO' }).ASD.governing.flexure.Cb, 12.5 / 11, 2e-3); // uniform load: 1.136
  const two = (flag) => checkBeam(setup('CONTINUOUS', [L, L], { bracing: { top: 'CONTINUOUS', bottom: 'SUPPORTS', inflectionPointAsBrace: flag } })).ASD.checks.find((c) => c.check === 'flexure' && c.x === L && c.side === 'left').Lb;
  assert.equal(two(false), L); near(two(true), L / 4);
});

test('uplift: R applies in the span, not next to a support under gravity', () => {
  const loads = (v) => ({ D: { loads: [{ type: 'uniform', w: v }] } }); const uplift = { method: 'R', conditionsConfirmed: true };
  const r = checkBeam(setup('SIMPLE', [5000], { beam: { loadCases: loads(-1) }, uplift }));
  const f = r.ASD.governing.flexure; assert.equal(f.R, 0.65); assert.equal(f.clause, 'I6.2.1-1');
  near(f.nominal, 0.65 * S.flexuralStrength(make('Z'), material, { sign: 'negative' }).Mno);
  assert.ok(r.ASD.notes.some((n) => /Uplift reaction/.test(n)));
  const laps = [{ support: 1, left: 600, right: 600 }];
  const gravity = checkBeam(setup('CONTINUOUS_LAPPED', [6000, 6000], { beam: { laps }, uplift }));
  assert.ok(gravity.ASD.checks.every((c) => !c.R || Math.abs(c.demand) < 1));
  const up = checkBeam(setup('CONTINUOUS_LAPPED', [6000, 6000], { beam: { laps, loadCases: loads(-1) }, uplift }));
  assert.ok(up.ASD.checks.some((c) => c.R === 0.7 && c.demand < -1e6));
  assert.equal(checkBeam(setup('SIMPLE', [5000], { beam: { loadCases: loads(-1) }, uplift: { method: 'R' } })).ASD.verdict, 'INCOMPLETE');
  const g450 = S.designMaterial({ Fy: 450, Fu: 480, ductilityPath: 'A3.2.1' });
  assert.match(upliftFactor(make('Z'), g450, { continuous: false, span: 5000 }).reason, /\(o\)/);
});

test('an uncomputed check never passes, and web-bolted supports are declared', () => {
  const box = buildSection({ type: 'BOX', depth: 200, width: 100, thickness: 3, insideRadius: 4 });
  const r = checkBeam(setup('SIMPLE', [4000], { members: { section: box } }));
  assert.equal(r.ASD.verdict, 'INCOMPLETE'); assert.equal(r.ASD.notComputed[0].check, 'webCrippling');
  const bolted = checkBeam(setup('SIMPLE', [4000], { members: { section: box }, supports: { webBolted: true } }));
  assert.equal(bolted.ASD.verdict, 'PASS'); assert.match(bolted.ASD.notes[0], /web connection/);
  assert.equal(checkBeam(setup('SIMPLE', [4000], { deflection: {} })).deflection.status, 'INPUT_REQUIRED');
  for (const patch of [{ bracing: {} }, { supports: undefined }, { members: [] }, { material: {} }]) assert.equal(checkBeam({ ...setup('SIMPLE', [4000]), ...patch }).status, 'INPUT_REQUIRED');
});

test('service inertia is gross at low moment and falls as the moment grows', () => {
  const s = make('Z', 1.5); const g = grossProperties(s).Ix;
  near(serviceInertia(s, material, 1e5, 'positive'), g, 1e-3);
  assert.ok(serviceInertia(s, material, 8e6, 'positive') < g);
});

test('bracing: explicit positions set Lb; laps shorten it only when they count as braces', () => {
  const L = 6000; const laps = [{ support: 1, left: 600, right: 600 }]; const rule = { positions: [2500, 4000, 8000] };
  const lb = (lapsBraced, x, side) => checkBeam(setup('CONTINUOUS_LAPPED', [L, L], { beam: { laps }, bracing: { top: rule, bottom: rule, lapsBraced } }))
    .ASD.checks.find((c) => c.check === 'flexure' && Math.abs(c.x - x) < 1 && c.side === side).Lb;
  near(lb(false, 5400, 'left'), 2000); near(lb(true, 5400, 'left'), 1400);
  near(lb(false, 6000, 'left'), 2000); near(lb(true, 6000, 'left'), 0);
});

test('moment gradient: unequal flanges use 1/CTF of F2.1.2-3 when it is below Cb', () => {
  const L = 6000; const run = (flangeBottom, positions) => {
    const section = buildSection({ type: 'Z', depth: 200, flangeTop: 65, flangeBottom, lipTop: 20, lipBottom: 20, thickness: 2, insideRadius: 3, lipAngleDeg: 90 });
    return checkBeam(setup('SIMPLE', [L], { members: { section }, bracing: { top: { positions }, bottom: 'SUPPORTS', Cb: 'AUTO' } })).ASD.checks.filter((c) => c.check === 'flexure');
  };
  const cb = (rows, x, side) => rows.find((c) => Math.abs(c.x - x) < 1 && c.side === side).Cb;
  // The peak lies inside the middle segment: CTF = 1. From the support to 1000 mm M1 = 0: 1/CTF = 1/0.6, above Cb.
  const uneven = run(72, [1000, 5000]); const even = run(65, [1000, 5000]);
  near(cb(uneven, 3000, 'left'), 1); assert.ok(cb(even, 3000, 'left') > 1.02);
  near(cb(uneven, 1000, 'left'), Math.min(1 / 0.6, cb(even, 1000, 'left')));
  // Two equal spans, brace at 4000: M is proportional to 1 there and -4.5 at the support, reverse curvature.
  const section = buildSection({ type: 'Z', depth: 200, flangeTop: 65, flangeBottom: 72, lipTop: 20, lipBottom: 20, thickness: 2, insideRadius: 3, lipAngleDeg: 90 });
  const two = checkBeam(setup('CONTINUOUS', [L, L], { members: { section }, bracing: { top: 'SUPPORTS', bottom: { positions: [4000] }, Cb: 'AUTO' } })).ASD.checks.filter((c) => c.check === 'flexure');
  near(cb(two, L, 'left'), 1 / (0.6 - 0.4 / 4.5), 1e-5);
});

test('point loads: web crippling under the load, by position, bearing and direction', () => {
  const L = 5000; const s = make('Z');
  const run = (loads, more = {}) => checkBeam(setup('SIMPLE', [L], { ...more, beam: { loadCases: { D: { loads } }, combinations: { LRFD: [], ASD: [{ id: 'A1', factors: { D: 1 } }], deflection: [] } } })).ASD.checks;
  const under = (checks, check = 'webCrippling') => checks.filter((c) => c.load && c.check === check);
  const load = { type: 'point', P: 4000, x: 2500, bearingLength: 50, fastened: false };
  const [mid] = under(run([load])); const p = S.webCripplingStrength(s, material, { loadCase: 'IOF', bearingLength: 50, fastened: false, flange: 'top' });
  assert.equal(mid.loadCase, 'IOF'); near(mid.demand, 4000); near(mid.ratio, 4000 / (p.Pn / p.factor.omega));
  const f = S.flexuralStrength(s, material, { Lb: 0 });
  near(under(run([load]), 'bendingCrippling')[0].ratio, (0.91 * 4000 / p.Pn + 4000 * L / 4 / f.Mno) / (1.33 / 1.7));
  // Two loads at one place add up on the shorter bearing.
  const [both] = under(run([load, { ...load, P: 1000, bearingLength: 30 }])); near(both.demand, 5000); assert.equal(both.bearing.N, 30);
  // Within 1.5h of the opposite reaction both faces are loaded, and so the support is also two-flange.
  const h = s.elements.find((e) => e.role === 'web').length;
  const close = run([{ ...load, x: 1.5 * h + 74 }]); assert.equal(under(close)[0].loadCase, 'ITF'); assert.equal(close.find((c) => c.support === 0 && c.check === 'webCrippling').loadCase, 'ETF');
  const apart = run([{ ...load, x: 1.5 * h + 76 }]); assert.equal(under(apart)[0].loadCase, 'IOF'); assert.equal(apart.find((c) => c.support === 0 && c.check === 'webCrippling').loadCase, 'EOF');
  // An upward load presses on the bottom flange, the same side as the reactions of other loads.
  const up = run([{ type: 'uniform', w: 5 }, { ...load, P: -4000, x: 1.5 * h + 74 }]); assert.equal(under(up)[0].bearing.flange, 'bottom'); assert.equal(under(up)[0].loadCase, 'IOF');
  // Without a bearing length the load enters through the web.
  assert.deepEqual(under(run([{ type: 'point', P: 4000, x: 2500 }])).map((c) => c.status), ['NOT_REQUIRED']);
});

test('point loads in a lap are shared; at the end of a lap one member takes all', () => {
  const L = 6000; const laps = [{ support: 1, left: 900, right: 900 }];
  const at = (x) => checkBeam(setup('CONTINUOUS_LAPPED', [L, L], { beam: { laps, loadCases: { D: { loads: [{ type: 'point', P: 3000, x, bearingLength: 50 }] } } } })).ASD.checks.filter((c) => c.load && c.check === 'webCrippling');
  assert.deepEqual(at(5500).map((c) => [c.member, Math.round(c.demand), c.loadCase]), [[0, 1500, 'IOF'], [1, 1500, 'IOF']]);
  assert.deepEqual(at(5100).map((c) => [c.member, Math.round(c.demand)]), [[0, 3000]]);
});

test('fastened two-flange loading between 1.5h and 2.5h from the end uses the end row', () => {
  const h = make('Z').elements.find((e) => e.role === 'web').length;
  const at = (x, fastened) => checkBeam(setup('SIMPLE', [3000], { beam: { loadCases: { D: { loads: [{ type: 'point', P: 3000, x, bearingLength: 50, fastened }] } } } })).ASD.checks.find((c) => c.load && c.check === 'webCrippling').loadCase;
  // Clear distance to the support stays below 1.5h.
  const x = 1.5 * h + 70;
  assert.equal(at(x, true), 'ETF'); assert.equal(at(x, false), 'ITF'); assert.equal(at(1500, true), 'IOF');
});

test('shear lag, B4.3, and short laps are reported and do not change the ratios', () => {
  near(shearLagRatio(30), 1); near(shearLagRatio(40), 1); near(shearLagRatio(22.5), 0.935); near(shearLagRatio(3), 0.55);
  const beam = (P) => setup('SIMPLE', [1200], { beam: { loadCases: { D: { loads: [{ type: 'point', P, x: 600 }] } } } });
  const noted = (r) => r.ASD.checks.filter((c) => c.check === 'shearLag');
  const small = checkBeam(beam(3000)); assert.equal(noted(small).length, 0);
  const full = checkBeam(beam((3000 * 0.98) / small.ASD.governing.flexure.ratio));
  assert.equal(noted(full).length, 1); near(noted(full)[0].limit, shearLagRatio(1200 / 63)); near(full.ASD.governing.flexure.ratio, 0.98);
  const laps = (v) => checkBeam(setup('CONTINUOUS_LAPPED', [6000, 6000], { beam: { laps: [{ support: 1, left: v, right: v }] } })).ASD.checks.filter((c) => c.check === 'lapLength');
  assert.equal(laps(299).length, 1); assert.equal(laps(300).length, 0);
});

test('lapped support: end or interior crippling is judged on each member, with the G5-2 overhang', () => {
  const h = make('Z').elements.find((e) => e.role === 'web').length; near(h, 190);
  const run = (left, right, more = {}) => checkBeam(setup('CONTINUOUS_LAPPED', [3000, 3000], { ...more, beam: { laps: [{ support: 1, left, right }], loadCases: { D: { loads: [{ type: 'uniform', w: 4.5 }] } } } })).ASD.checks.filter((c) => c.support === 1);
  const crippling = (list) => list.filter((c) => c.check === 'webCrippling');
  // 13.0 kN by hand from the EOF row; overhang 250 mm: alpha = 1.34 (250/190)^0.26 / (0.009 * 95 + 0.3).
  const base = 4 * 4 * 350 * (1 - 0.14 * Math.sqrt(1.5)) * (1 + 0.35 * Math.sqrt(50)) * (1 - 0.02 * Math.sqrt(95));
  const alpha = (1.34 * (250 / 190) ** 0.26) / 1.155;
  for (const c of crippling(run(300, 300))) { assert.equal(c.loadCase, 'EOF'); near(c.nominal, alpha * base); near(c.capacity, (alpha * base) / 1.75); assert.match(c.clause, /G5-2/); }
  // 1.5h = 285 mm from the bearing edge is still an end, beyond it is interior.
  assert.deepEqual(crippling(run(335, 335)).map((c) => c.loadCase), ['EOF', 'EOF']);
  assert.deepEqual(crippling(run(336, 336)).map((c) => c.loadCase), ['IOF', 'IOF']);
  // The left member runs past the support by the right lap, and the other way round.
  assert.deepEqual(crippling(run(600, 300)).map((c) => [c.member, c.loadCase]), [[0, 'EOF'], [1, 'IOF']]);
  // Short overhang: no increase. Nested Z with every H3-3 condition: interior.
  near(crippling(run(120, 120))[0].nominal, base);
  const nested = run(300, 300, { nestedZConfirmed: true });
  assert.deepEqual(crippling(nested).map((c) => c.loadCase), ['IOF', 'IOF']); assert.equal(nested.find((c) => c.check === 'bendingCrippling').clause, 'H3-3');
  assert.deepEqual(crippling(run(300, 300, { nestedZConfirmed: true, supports: { bearingLength: 100, fastened: false } })).map((c) => c.loadCase), ['EOF', 'EOF']);
});

test('exactly 1.5h between opposite bearings is one-flange loading', () => {
  const at = (x) => checkBeam(setup('SIMPLE', [6000], { beam: { loadCases: { D: { loads: [{ type: 'point', P: 3000, x, bearingLength: 100 }] } } } })).ASD.checks.find((c) => c.support === 0 && c.check === 'webCrippling').loadCase;
  assert.deepEqual([384, 385, 386].map(at), ['ETF', 'EOF', 'EOF']);
});

test('a cache kept by the caller does not return strengths of another material', () => {
  const cache = {}; const run = (Fy, c) => checkBeam(setup('SIMPLE', [5000], { cache: c, material: S.designMaterial({ Fy, Fu: 420 }) })).ASD.governing.flexure.capacity;
  run(350, cache); near(run(235, cache), run(235, {}));
});

test('overhang: a free end doubles the unbraced length with Cb = 1, a brace at the end does not', () => {
  const [L, a] = [6000, 1500];
  const run = (positions, more = {}) => checkBeam(setup('SIMPLE', [L], { beam: { overhangLeft: a }, bracing: { top: { positions }, bottom: { positions }, Cb: 'AUTO' }, ...more }));
  const at = (r, x, side) => r.ASD.checks.find((c) => c.check === 'flexure' && Math.abs(c.x - x) < 1e-6 && c.side === side);
  const free = at(run([]), a, 'left');
  near(free.demand, -w * a * a / 2); near(free.Lb, 2 * a); assert.equal(free.K, 2); near(free.Cb, 1);
  near(free.nominal, S.flexuralStrength(make('Z'), material, { sign: 'negative', Lb: 2 * a, Cb: 1 }).Mn);
  const braced = at(run([0]), a, 'left'); near(braced.Lb, a); assert.equal(braced.K, undefined); near(braced.Cb, 1);
  // A brace inside: normal length next to the support, twice the rest next to the free end.
  const inner = run([500]); near(at(inner, a, 'left').Lb, 1000); near(at(inner, 500, 'left').Lb, 1000); near(at(inner, 500, 'right').Lb, 1000);
  // The span next to it is untouched, and the deflection limit of the overhang uses twice its length.
  near(at(run([]), a, 'right').Lb, L);
  const zone = run([]).deflection.checks.find((c) => c.zone === 'overhangLeft'); near(zone.capacity, 2 * a / 150);
  // Bearing at the support is interior once the overhang is longer than 1.5h.
  assert.equal(run([]).ASD.checks.find((c) => c.support === 0 && c.check === 'webCrippling').loadCase, 'IOF');
  assert.equal(run([]).ASD.checks.find((c) => c.support === 1 && c.check === 'webCrippling').loadCase, 'EOF');
});

test('overhang, weak axis: lengths double at the free end', () => {
  const r = checkBeam(setup('SIMPLE', [6000], { beam: { overhangRight: 1200 }, weakAxis: { loadCases: { D: { loads: [{ type: 'uniform', w: 0.2 }] } } } }));
  assert.equal(r.status, 'COMPUTED', r.reason);
  const y = r.ASD.checks.find((c) => c.check === 'flexureY' && c.x === 6000 && c.side === 'right');
  near(y.demand, -0.2 * 1200 ** 2 / 2); near(y.optionsY.Lx, 2400); near(y.optionsY.Lt, 2400);
});
