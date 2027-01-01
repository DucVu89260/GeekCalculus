import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSection, grossProperties } from '../geometry.mjs';
import { designMaterial } from '../strength.mjs';
import { checkBeam } from '../beam-check.mjs';
import { arrangementWeight, searchBeam, searchBeamNow } from '../optimise.mjs';

const material = designMaterial({ Fy: 350, Fu: 420, ductilityPath: 'A3.1.1' });
const family = (depth, list = [1.5, 1.8, 2, 2.4, 3]) => ({ id: `Z${depth}`, sections: list.map((t) => ({ id: `Z${depth}x${t}`, section: buildSection({ type: 'Z', depth, flangeTop: 62, flangeBottom: 68, lipTop: 20, lipBottom: 20, thickness: t, insideRadius: 4, lipAngleDeg: 45 }) })) });
const setup = (spans, w, scheme = 'CONTINUOUS_LAPPED') => ({
  beam: {
    scheme, spans, selfWeight: { area: 1, unitWeight: 7.7e-5 },
    loadCases: { D: { selfWeight: true, loads: [] }, W: { loads: [{ type: 'uniform', w: -w }] }, L: { loads: [{ type: 'uniform', w: w / 2 }] } },
    combinations: { LRFD: [{ id: 'l', factors: { D: 1.2, L: 1.6 } }], ASD: [{ id: 'a', factors: { D: 1, L: 1 } }, { id: 'b', factors: { D: 0.6, W: 0.6 } }], deflection: [{ id: 'd', factors: { D: 1, L: 1 } }] },
  },
  material, bracing: { top: 'CONTINUOUS', bottom: 2000, lapsBraced: false }, supports: { webBolted: true }, deflection: { limitRatio: 150 },
});
const laps = { min: 300, max: 900, step: 150 };

/** Every arrangement of the family, checked in order of weight. */
function exhaustive(input, { sections }) {
  const { spans } = input.beam;
  const sides = []; for (let v = laps.min; v <= laps.max; v += laps.step) sides.push(v);
  let rows = [[]];
  for (let i = 0; i < spans.length; i += 1) rows = rows.flatMap((r) => sections.map((s) => [...r, s]));
  for (let i = 1; i < spans.length; i += 1) rows = rows.flatMap((r) => sides.map((v) => [...r, v]));
  const list = rows.map((r) => {
    const chosen = r.slice(0, spans.length); const lap = r.slice(spans.length).map((v, i) => ({ support: i + 1, left: v, right: v }));
    const area = chosen.map((s) => grossProperties(s.section).A);
    return { chosen, lap, area, weight: arrangementWeight(spans, lap, area, 7.7e-5) };
  }).sort((a, b) => a.weight - b.weight);
  const cache = {};
  return list.find((o) => { const r = checkBeam({ ...input, cache, beam: { ...input.beam, laps: o.lap, selfWeight: { area: o.area, unitWeight: 7.7e-5 } }, members: o.chosen.map(({ section }) => ({ section })) }); return r.ASD.verdict === 'PASS' && r.deflection.verdict === 'PASS'; });
}

for (const [spans, w] of [[[7000, 7000], 3], [[5000, 8000], 2.6], [[8000, 5000], 3.4]]) test(`the descent reaches the lightest of all arrangements: spans ${spans}, ${w} kN/m`, () => {
  const input = setup(spans, w);
  const r = searchBeamNow(input, { families: [family(200)], method: 'ASD', laps });
  const best = exhaustive(input, family(200));
  assert.equal(r.status, 'COMPUTED', r.reason); assert.ok(best);
  assert.ok(Math.abs(r.selected.weight / best.weight - 1) < 1e-9, `${r.selected.weight} against ${best.weight}: ${r.selected.sections} ${JSON.stringify(r.selected.laps)}`);
});

test('groups share a section and a lap; an ordinary check confirms the arrangement', () => {
  const input = setup([7000, 6000, 6000, 7000], 3);
  const r = searchBeamNow(input, { families: [family(200), family(250)], method: 'ASD', laps, groups: [[0, 3], [1, 2]], lapGroups: [[0, 2], [1]] });
  const { sections, laps: own, maxRatio } = r.selected;
  assert.equal(sections[0], sections[3]); assert.equal(sections[1], sections[2]); assert.equal(own[0].left, own[2].left);
  const all = [family(200), family(250)].flatMap((f) => f.sections); const chosen = sections.map((id) => all.find((s) => s.id === id));
  const check = checkBeam({ ...input, beam: { ...input.beam, laps: own, selfWeight: { area: chosen.map((s) => grossProperties(s.section).A), unitWeight: 7.7e-5 } }, members: chosen });
  assert.deepEqual([check.ASD.verdict, check.deflection.verdict], ['PASS', 'PASS']);
  assert.ok(Math.abs(Math.max(check.ASD.maxRatio, check.deflection.maxRatio) - maxRatio) < 1e-9);
  assert.ok(r.options.every((o, i) => i === 0 || o.weight >= r.options[i - 1].weight));
});
test('beams without laps, overload and bad input', () => {
  const simple = searchBeamNow(setup([6000], 2, 'SIMPLE'), { families: [family(200)], method: 'ASD' });
  assert.equal(simple.status, 'COMPUTED'); assert.deepEqual(simple.selected.laps, []);
  assert.equal(searchBeamNow(setup([9000, 9000], 60), { families: [family(200)], method: 'ASD', laps }).status, 'NO_SOLUTION');
  const input = setup([6000, 6000], 2);
  for (const bad of [{ method: 'x' }, { families: [] }, { groups: [[0]] }, { laps: undefined }, { lapGroups: [[0, 1]] }]) assert.equal(searchBeamNow(input, { families: [family(200)], method: 'ASD', laps, ...bad }).status, 'INPUT_REQUIRED');
});
test('progress reports the runs and the best arrangement so far', () => {
  const search = searchBeam(setup([6000, 6000], 2), { families: [family(200)], method: 'ASD', laps });
  const { value, done } = search.next(); assert.equal(done, false); assert.deepEqual([value.family, value.families, value.runs], [1, 1, 1]);
});
test('stopping at the first failure changes neither the verdict nor a passing result', () => {
  const input = { ...setup([6000, 6000], 2), members: family(200).sections[2] }; input.beam.laps = [{ support: 1, left: 600, right: 600 }];
  assert.equal(checkBeam({ ...input, stopAtFailure: { first: 'b' } }).ASD.maxRatio, checkBeam(input).ASD.maxRatio);
  const heavy = { ...setup([9000, 9000], 6), members: family(200).sections[0] }; heavy.beam.laps = input.beam.laps;
  assert.equal(checkBeam({ ...heavy, stopAtFailure: {} }).ASD.verdict, 'FAIL');
});

test('overhangs count in the steel weight and in the search', () => {
  // The member of a span reaches past its right support by the lap to the right of it.
  assert.equal(arrangementWeight([6000, 5000], [{ left: 100, right: 200 }], [400, 500], 1, [900, 700]), 400 * (6000 + 900 + 200) + 500 * (5000 + 700 + 100));
});

test('the arrangement of the user is never reported as missing', () => {
  const input = setup([5000, 8000], 1);
  const only = family(200, [1.5, 1.8, 2, 2.4, 3]);
  const own = { left: 1500, right: 1500 };
  const passes = (w) => searchBeamNow({ ...setup([5000, 8000], w) }, { families: [only], method: 'ASD', fixedLaps: [own] }).status === 'COMPUTED';
  const short = { min: 300, max: 300, step: 150 };
  let w = 2; while (passes(w + 0.1)) w += 0.1;
  const heavy = setup([5000, 8000], w);
  const without = searchBeamNow(heavy, { families: [only], method: 'ASD', laps: short });
  assert.equal(without.status, 'NO_SOLUTION'); assert.ok(without.closest.maxRatio > 1);
  const r = searchBeamNow(heavy, { families: [only], method: 'ASD', laps: short, entered: { sections: [undefined, undefined], laps: [own] } });
  assert.equal(r.status, 'COMPUTED'); assert.equal(r.selected.source, 'ENTERED_LAPS'); assert.equal(r.selected.laps[0].left, 1500);
  // Groups that exclude the entered sections do not exclude the entered arrangement.
  const free = searchBeamNow(input, { families: [only], method: 'ASD', laps });
  const mixed = searchBeamNow(input, { families: [only], method: 'ASD', laps, groups: [[0, 1]], entered: { sections: free.selected.sections, laps: free.selected.laps } });
  assert.ok(mixed.selected.weight <= free.selected.weight + 1e-6);
});
