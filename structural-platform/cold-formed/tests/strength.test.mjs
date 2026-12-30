import test from 'node:test';
import assert from 'node:assert/strict';
import { signatureCurve } from '../finite-strip.mjs';
import { buildSection, grossProperties } from '../geometry.mjs';
import * as S from '../strength.mjs';

// Published worked examples: CLAUSES.md section 15 (inch-kip sources).
const IN = 25.4; const KSI = 6.894757293; const KIP = 4448.2216; const KIPIN = KIP * IN;
const US = { E: 29500 * KSI, G: 11300 * KSI, nu: 0.3 };
const steel = (ksi, fu = 1.3 * ksi, more = {}) => S.designMaterial({ ...US, Fy: ksi * KSI, Fu: fu * KSI, ...more });
const within = (actual, expected, tolerance, label = '') => assert.ok(Math.abs(actual / expected - 1) <= tolerance, `${label} got ${actual}, expected ${expected}`);
const lipped = (type, d, b, lip, t, R, angle = 90) => buildSection({ type, depth: d * IN, flangeTop: b * IN, flangeBottom: b * IN, lipTop: lip * IN, lipBottom: lip * IN, thickness: t * IN, insideRadius: R * IN, lipAngleDeg: angle });
const metric = (type) => buildSection({ type, depth: 200, flangeTop: 75, flangeBottom: 75, lipTop: 20, lipBottom: 20, thickness: 2, insideRadius: 3, lipAngleDeg: 90 });
const box = buildSection({ type: 'BOX', depth: 150, width: 75, thickness: 2, insideRadius: 3 });
const G350 = S.designMaterial({ Fy: 350, Fu: 420, ductilityPath: 'A3.1.1' });

test('Example A: lipped C by the direct strength method with published buckling ratios', () => {
  const c = lipped('C', 9, 2.5, 0.773, 0.059, 0.1875);
  const g = grossProperties(c);
  within(g.A / IN ** 2, 0.881, 0.002); within(g.Ix / IN ** 4, 10.3, 0.005);
  const My = g.SxTop * 55 * KSI;
  within(My / KIPIN, 126.55, 0.005);
  const at = (r) => ({ status: 'COMPUTED', moment: r * My });
  const f = S.flexuralStrength(c, steel(55), { analysisMethod: 'DSM', buckling: { local: at(0.67), distortional: at(0.85) } });
  // Strengths compared as fractions of My: the published My is 0.5 % above the one from our geometry.
  within(f.local.Mnl / My, 94 / 126.55, 0.006); within(f.distortional.Mnd / My, 93 / 126.55, 0.006);
  assert.equal(f.governing, 'distortional');
  within(S.available(f.Mn, f.factor, 'LRFD') / My, 84 / 126.55, 0.006);
  within(S.available(f.Mn, f.factor, 'ASD') / My, 56 / 126.55, 0.006);
});

test('Example B: shear and web crippling of the lapped Z line', () => {
  for (const [t, Vn, iof, eof] of [[0.085, 11.73, 6.39, 3.77], [0.059, 3.89, 2.98]]) {
    const z = lipped('Z', 8, 2.75, 0.9, t, 0.1875, 50);
    const m = steel(55); const at = { bearingLength: 5 * IN, fastened: true };
    within(S.shearStrength(z, m).Vn / KIP, Vn, 0.004);
    within(S.webCripplingStrength(z, m, { ...at, loadCase: 'IOF' }).Pn / KIP, iof, 0.004);
    if (eof) within(S.webCripplingStrength(z, m, { ...at, loadCase: 'EOF' }).Pn / KIP, eof, 0.004);
  }
});

test('Example C: shear and web crippling of the lapped C line', () => {
  for (const [t, Vn, iof, eof] of [[0.07, 5.76, 4.25, 2.57], [0.059, 3.44, 2.96]]) {
    const c = lipped('C', 9, 2.5, 0.8, t, 0.1875);
    const m = steel(55); const at = { bearingLength: 5 * IN, fastened: true };
    within(S.shearStrength(c, m).Vn / KIP, Vn, 0.005);
    within(S.webCripplingStrength(c, m, { ...at, loadCase: 'IOF' }).Pn / KIP, iof, 0.005);
    if (eof) within(S.webCripplingStrength(c, m, { ...at, loadCase: 'EOF' }).Pn / KIP, eof, 0.005);
  }
});

test('Example D: unlipped C, lateral-torsional buckling and local strength', () => {
  const c = buildSection({ type: 'C', depth: 5.698 * IN, flangeTop: 1.25 * IN, flangeBottom: 1.25 * IN, lipTop: 0, lipBottom: 0, thickness: 0.0566 * IN, insideRadius: 0.0849 * IN });
  const f = S.flexuralStrength(c, steel(33), { Lb: 72 * IN, Cb: 1.136 });
  within(f.global.Fcre / KSI, 14.15, 0.01); within(f.global.Mne / KIPIN, 9.43, 0.01); within(f.local.Mnl / KIPIN, 9.41, 0.01);
  assert.equal(f.distortional.status, 'NOT_APPLICABLE');
  within(S.shearStrength(c, steel(33)).Vn / KIP, 4.38, 0.01);
});

test('Z sections: both clause equations agree and stay below the default elastic solution', () => {
  const z = metric('Z'); const g = grossProperties(z);
  const a = S.globalFlexure(z, G350, { Lb: 6000, zEquation: 'F2.1.3-1' }); const b = S.globalFlexure(z, G350, { Lb: 6000, zEquation: 'F2.1.3-2' });
  within(b.Fcre, Math.PI ** 2 * G350.E * 200 * (g.Iy / 2) / (2 * g.SxTop * 6000 ** 2), 1e-12);
  assert.ok(a.Fcre < b.Fcre * 1.2 && a.Fcre > b.Fcre * 0.8);
  assert.equal(a.clause, 'F2.1.3-1');
  assert.ok(S.globalFlexure(z, G350, { Lb: 6000 }).Fcre > a.Fcre);
});

test('global strength is continuous at both ends of the inelastic range and falls with length', () => {
  const c = metric('C');
  let last = Infinity;
  for (let L = 100; L < 12000; L += 50) {
    const r = S.globalFlexure(c, G350, { Lb: L });
    assert.ok(r.Mne <= last + 1e-6); if (last < Infinity) assert.ok(last - r.Mne < 0.03 * r.My); last = r.Mne;
  }
});

test('effective section: full at low stress, reduced at yield, symmetric in sign', () => {
  for (const s of [metric('C'), metric('Z'), box]) {
    const g = grossProperties(s);
    within(S.effectiveSection(s, G350, 5).Ix, g.Ix, 1e-3);
    const p = S.effectiveSection(s, G350, 350); const n = S.effectiveSection(s, G350, 350, 'negative');
    assert.ok(p.Ix < g.Ix); within(p.Se, n.Se, 1e-6);
    assert.ok(p.yc < s.bounds.height / 2 && n.yc > s.bounds.height / 2);
  }
});

test('distortional strength rises with rotational restraint and never exceeds yield', () => {
  const c = metric('C'); const d = (o) => S.distortionalFlexure(c, G350, o);
  assert.ok(d({ kPhi: 500 }).Mnd > d({}).Mnd); assert.ok(d({ Lm: 300 }).Mcrd > d({}).Mcrd);
  assert.equal(d({ kPhi: 1e7 }).Mnd, d({}).My);
});

test('finite strip and closed-form distortional moments agree for a C section', () => {
  const c = metric('C'); const r = S.elasticBucklingMoments(c, G350);
  within(r.distortional.moment, S.distortionalFlexure(c, G350).Mcrd, 0.15);
});

test('interaction equations, LRFD and ASD', () => {
  const M = { M: 5, Mno: 10, method: 'ASD' };
  within(S.bendingShear({ ...M, V: 4, Vn: 10 }).ratio, Math.hypot(0.835, 0.64), 1e-12);
  within(S.bendingShear({ ...M, method: 'LRFD', V: 4, Vn: 10 }).ratio, Math.hypot(5 / 9, 4 / 9.5), 1e-12);
  const c = S.bendingCrippling({ ...M, P: 3, Pn: 10 });
  within(c.value, 0.273 + 0.5, 1e-12); within(c.limit, 1.33 / 1.7, 1e-12);
  const z = S.bendingCrippling({ ...M, P: 3, Pn: 10, nestedZ: true, method: 'LRFD' });
  within(z.value, 0.258 + 0.5, 1e-12); within(z.limit, 1.485, 1e-12);
});

test('G450 does not meet A3.1.1; the default takes 90 %, full values need declared tests', () => {
  const m = S.designMaterial(S.MATERIAL_PRESETS.G450);
  assert.equal(m.ductilityPath, 'A3.1.2'); within(m.Fy, 405, 1e-12); assert.equal(m.assumed, true);
  assert.equal(S.designMaterial({ Fy: 450, Fu: 480, ductilityPath: 'A3.1.1' }).status, 'NOT_APPLICABLE');
  assert.equal(S.designMaterial({ Fy: 450, Fu: 480, ductilityPath: 'A3.2.1' }).Fy, 450);
});

test('missing or out-of-scope input is reported, not guessed', () => {
  const c = metric('C');
  assert.equal(S.designMaterial({}).status, 'INPUT_REQUIRED');
  assert.equal(S.webCripplingStrength(c, G350, { loadCase: 'IOF', bearingLength: 100 }).status, 'INPUT_REQUIRED');
  assert.equal(S.webCripplingStrength(box, G350, { loadCase: 'IOF', bearingLength: 100, fastened: true }).status, 'NOT_APPLICABLE');
  const own = S.webCripplingStrength(box, G350, { loadCase: 'IOF', bearingLength: 100, fastened: true, boxAsSingleWebs: true });
  assert.deepEqual(own.factor, { phi: 0.8, omega: 2 }); assert.equal(own.webs, 2);
  const slender = buildSection({ type: 'C', depth: 450, flangeTop: 75, flangeBottom: 75, lipTop: 20, lipBottom: 20, thickness: 2, insideRadius: 3 });
  assert.equal(S.shearStrength(slender, G350).status, 'NOT_APPLICABLE');
  assert.equal(S.flexuralStrength(slender, G350, {}).status, 'NOT_APPLICABLE');
});

/** Buckling moment of the first mode at one half-wavelength from the finite strip method, free biaxial bending. */
function stripMoment(section, m, sign, L) {
  const g = grossProperties(section); const det = g.Ix * g.Iy - g.Ixy ** 2; const nodes = []; const strips = [];
  const add = (x, y) => nodes.push({ x, y }) - 1;
  let last = add(section.elements[0].x1, section.elements[0].y1);
  for (const e of section.elements) {
    const n = e.kind === 'arc' ? 4 : 8;
    for (let k = 1; k <= n; k++) {
      const a = (e.startDeg + (e.sweepDeg * k) / n) * Math.PI / 180;
      const next = e.kind === 'arc' ? add(e.cx + e.radius * Math.cos(a), e.cy + e.radius * Math.sin(a))
        : add(e.x1 + ((e.x2 - e.x1) * k) / n, e.y1 + ((e.y2 - e.y1) * k) / n);
      strips.push({ i: last, j: next, t: e.thickness }); last = next;
    }
  }
  const stressAtNode = nodes.map((p) => (sign * 1e6 * (g.Iy * (p.y - g.yc) - g.Ixy * (p.x - g.xc))) / det);
  return signatureCurve({ nodes, strips, stressAtNode, E: m.E, nu: 0.3, halfWavelengths: [L] })[0].loadFactor * 1e6;
}

test('elastic lateral-torsional moment agrees with finite strips for equal and unequal flanges', () => {
  const m = { ...G350, G: G350.E / 2.6 };
  for (const [type, flangeTop, flangeBottom, lipAngleDeg] of [['Z', 70, 70, 90], ['Z', 60, 85, 90], ['Z', 65, 72, 45], ['C', 60, 85, 90]]) {
    const section = buildSection({ type, depth: 250, flangeTop, flangeBottom, lipTop: 20, lipBottom: 20, thickness: 2, insideRadius: 4, lipAngleDeg });
    for (const sign of [1, -1]) {
      const M = S.elasticLateralTorsionalMoment(section, m, { sign: sign > 0 ? 'positive' : 'negative', Ly: 9000 });
      within(M, stripMoment(section, m, sign, 9000), 0.004);
    }
  }
});

test('elastic solution reduces to F2.1.1-1 for an equal-flange C', () => {
  const c = metric('C'); const g = grossProperties(c); const M = S.elasticLateralTorsionalMoment(c, G350, { Ly: 5000 });
  within(M, S.globalFlexure(c, G350, { Lb: 5000 }).Fcre * g.SxTop, 1e-9);
});

test('F4: Mcrd of a sloping lip uses the integrated product of inertia', () => {
  // 45-degree lips: the printed Ixyf would give a moment 1 to 2 % higher. Value from a separate line integration.
  const sec = buildSection({ type: 'Z', depth: 200, flangeTop: 62, flangeBottom: 68, lipTop: 20, lipBottom: 20, thickness: 1.8, insideRadius: 1.8, lipAngleDeg: 45 });
  const r = S.distortionalFlexure(sec, S.designMaterial({ Fy: 441.3, Fu: 517 }), { sign: 'positive', Lm: 6096 });
  assert.ok(Math.abs(r.Mnd / 1e6 - 11.054) < 0.005, `${r.Mnd}`);
});

test('Table B4.1-1: an edge-stiffened flange beyond w/t = 60 needs Is >= Ia', () => {
  const section = (flange, lip) => buildSection({ type: 'C', depth: 250, flangeTop: flange, flangeBottom: flange, lipTop: lip, lipBottom: lip, thickness: 1.5, insideRadius: 2, lipAngleDeg: 90 });
  const m = S.designMaterial({ Fy: 350, Fu: 420 });
  const weak = S.effectiveSection(section(110, 15), m, 350);
  assert.equal(weak.status, 'NOT_APPLICABLE'); assert.match(weak.reason, /Is < Ia/);
  assert.equal(S.flexuralStrength(section(110, 15), m).status, 'NOT_APPLICABLE');
  // The stiffener demand falls with the stress, and a deep lip or a narrower flange stays inside the table.
  assert.equal(S.effectiveSection(section(110, 15), m, 20).status, 'COMPUTED');
  assert.equal(S.effectiveSection(section(110, 45), m, 350).status, 'COMPUTED');
  assert.equal(S.effectiveSection(section(95, 15), m, 350).status, 'COMPUTED');
});

test('1.1.2: ho/bo = 4 takes the first branch whatever the rounding of the depth', () => {
  const m = S.designMaterial({ Fy: 450, Fu: 480 });
  const s = buildSection({ type: 'C', depth: 220, flangeTop: 55, flangeBottom: 73, lipTop: 15, lipBottom: 18, thickness: 2.8, insideRadius: 2, lipAngleDeg: 90 });
  const e = S.effectiveSection(s, m, 405);
  assert.equal(e.detail.web.full, true);
  assert.ok(Math.abs(e.Se / 59940.24 - 1) < 1e-3, String(e.Se)); // second program, fibre section
});
