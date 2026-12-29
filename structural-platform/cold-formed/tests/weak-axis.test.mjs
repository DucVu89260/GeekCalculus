import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSection, grossProperties } from '../geometry.mjs';
import { designMaterial, elasticBucklingMoments } from '../strength.mjs';
import { analyzeBeam } from '../beam-analysis.mjs';
import { checkBeam } from '../beam-check.mjs';
import { effectiveSectionY, elasticMomentY, flangeShearStrength, weakAxisStrength } from '../weak-axis.mjs';

const make = (type, thickness = 2) => buildSection({ type, depth: 200, flangeTop: 65, flangeBottom: 65, lipTop: 20, lipBottom: 20, thickness, insideRadius: 3, lipAngleDeg: 90 });
const material = designMaterial({ Fy: 350, Fu: 420, ductilityPath: 'A3.1.1' });
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} != ${b}`);

test('at low stress the section is fully effective and keeps its gross Iy', () => {
  for (const type of ['C', 'Z']) for (const sign of ['positive', 'negative']) {
    const s = make(type, 3); const e = effectiveSectionY(s, material, 5, sign);
    near(e.Iy, grossProperties(s).Iy, 2e-3); assert.ok(Object.values(e.detail).every((d) => d.full));
  }
});
test('a symmetric Z has one strength in both directions; the C is weaker with its web compressed at first yield', () => {
  const z = make('Z'); near(weakAxisStrength(z, material, { sign: 'positive' }).Mn, weakAxisStrength(z, material, { sign: 'negative' }).Mn, 1e-6);
  const c = make('C');
  for (const sign of ['positive', 'negative']) { const r = weakAxisStrength(c, material, { sign }); assert.ok(r.Mn > 0 && r.Mn <= r.My + 1e-6); assert.equal(r.Mn, Math.min(...r.states.map((q) => q.Mn))); }
});
test('elastic buckling about y agrees with the finite strip for a long C', () => {
  const s = make('C', 3); const L = 12000; // long enough for the global mode to be the lowest
  for (const sign of ['positive', 'negative']) {
    const { curve } = elasticBucklingMoments(s, material, { sign, axis: 'y', halfWavelengths: [L] });
    const Sf = sign === 'positive' ? grossProperties(s).SyLeft : grossProperties(s).SyRight;
    near(elasticMomentY(s, material, { sign, Lx: L, Lt: L }).Mcr, curve[0].stress * Sf, 0.01);
  }
});
test('longer unbraced lengths never raise the strength', () => {
  const s = make('C'); let last = Infinity;
  for (const L of [0, 1000, 3000, 6000, 12000]) { const { Mn } = weakAxisStrength(s, material, { sign: 'negative', Lx: L, Lt: L }); assert.ok(Mn <= last + 1e-6); last = Mn; }
});
test('intermediate supports: a two-span line and one span with a middle support give the same forces', () => {
  const run = (beam) => analyzeBeam({ elasticModulus: 203000, loadCases: { D: { loads: [{ type: 'uniform', w: 1 }] } }, combinations: { ASD: [{ id: 'A', factors: { D: 1 } }], LRFD: [], deflection: [] }, ...beam }).ASD.combinations[0];
  const a = run({ scheme: 'CONTINUOUS', spans: [3000, 3000], inertia: [1e6, 1e6] });
  const b = run({ scheme: 'SIMPLE', spans: [6000], inertia: [1e6], intermediateSupports: [3000] });
  near(b.extrema.M.min.value, -(3000 ** 2) / 8); near(b.extrema.M.min.value, a.extrema.M.min.value); near(b.extrema.M.max.value, a.extrema.M.max.value, 1e-4);
});
test('biaxial check adds both ratios of the same place and combination, H1.2-1', () => {
  const L = 6000; const section = make('C');
  const beam = { scheme: 'SIMPLE', spans: [L], loadCases: { D: { loads: [{ type: 'uniform', w: 1 }] }, W: { loads: [] } }, combinations: { LRFD: [], ASD: [{ id: 'A', factors: { D: 1, W: 1 } }], deflection: [{ id: 'S', factors: { D: 1, W: 1 } }] } };
  const input = { beam, members: { section }, material, bracing: { top: 'SUPPORTS', bottom: 'SUPPORTS' }, supports: { webBolted: true }, deflection: { limitRatio: 150 } };
  const plain = checkBeam(input); assert.equal(plain.ASD.governing.biaxial, undefined);
  const r = checkBeam({ ...input, weakAxis: { loadCases: { W: { loads: [{ type: 'uniform', w: 0.1 }] } }, supports: 'SUPPORTS' } });
  const y = weakAxisStrength(section, material, { sign: 'positive', Lx: L, Lt: L });
  near(r.ASD.governing.flexure.ratio, plain.ASD.governing.flexure.ratio);
  near(r.ASD.governing.flexureY.ratio, (0.1 * L * L / 8) / (y.Mn / 1.67));
  near(r.ASD.governing.biaxial.ratio, r.ASD.governing.flexure.ratio + r.ASD.governing.flexureY.ratio);
  near(r.ASD.governing.shearY.ratio, (0.1 * L / 2) / (flangeShearStrength(section, material).Vn / 1.6));
  // A brace in the middle carries part of the lateral load.
  const braced = checkBeam({ ...input, bracing: { top: { positions: [L / 2] }, bottom: { positions: [L / 2] } }, weakAxis: { loadCases: { W: { loads: [{ type: 'uniform', w: 0.1 }] } } } });
  near(Math.abs(braced.ASD.governing.flexureY.demand), 0.1 * (L / 2) ** 2 / 8);
});
test('unusable weak-axis input is refused', () => {
  const beam = { scheme: 'SIMPLE', spans: [5000], loadCases: { D: { loads: [{ type: 'uniform', w: 1 }] } }, combinations: { LRFD: [], ASD: [{ id: 'A', factors: { D: 1 } }], deflection: [] } };
  const input = { beam, members: { section: make('C') }, material, bracing: { top: 'SUPPORTS', bottom: 'SUPPORTS' }, supports: { webBolted: true } };
  assert.equal(checkBeam({ ...input, weakAxis: { loadCases: { X: { loads: [] } } } }).status, 'INPUT_REQUIRED');
  assert.equal(checkBeam({ ...input, weakAxis: { loadCases: {}, supports: 'NONE' } }).status, 'INPUT_REQUIRED');
});
