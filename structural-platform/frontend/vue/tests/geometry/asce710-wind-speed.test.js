import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { convertWindSpeed, gustRatio, recurrenceRatio, DURST_CURVE, WIND_SPEED_BASES, QCVN_RECURRENCE, SPEED_FORMULAS, FASTEST_MILE } from '../../../../standards/asce7-10-wind-speed.mjs';
const meca = JSON.parse(readFileSync(new URL('./fixtures/mecawind-conversion-v1002.json', import.meta.url)));
const qcvn = JSON.parse(readFileSync(new URL('../../../../standards/qcvn02-2022-locations.json', import.meta.url)));
const near = (a, b, t = 1e-10) => assert.ok(Math.abs(a - b) <= t, `${a} != ${b} (±${t})`);
const run = (speed, g1, t1, g2, t2, unit = 'mph') => convertWindSpeed({ speed, unit, from: { gust_s: g1, return_years: t1 }, to: { gust_s: g2, return_years: t2 } });

test('C26.5-2 hand values and the return periods derived on printed p.510', () => {
  near(recurrenceRatio(50), 0.999693, 1e-6); near(recurrenceRatio(700), 1.263599, 1e-6);
  near(recurrenceRatio(709), Math.sqrt(1.6), 0.0005);
  near(recurrenceRatio(1697), recurrenceRatio(100) * Math.sqrt(1.6), 0.0005);
});
test('Fig. C26.5-1 curve: hourly mean is unity, decreasing, interpolated in log time, never extrapolated', () => {
  assert.equal(gustRatio(3600), 1); assert.equal(gustRatio(1), 1.57); near(gustRatio(3), 1.522); near(gustRatio(600), 1.065);
  near(gustRatio(Math.sqrt(2000 * 3600)), 1.008, 1e-12);
  for (let i = 1; i < DURST_CURVE.length; i++) assert.ok(DURST_CURVE[i][1] < DURST_CURVE[i - 1][1]);
  for (const t of [0.99, 3601, 0, -3, NaN, '3', null]) assert.throws(() => gustRatio(t));
});
test('Table C26.5-6: fastest mile to 3-s gust and to ASCE 7-10, all printed rows', () => {
  // printed p.540: [ASCE 7-05 3-s, ASCE 7-10 3-s, ASCE 7-93 fastest mile], mph. Rows 1-2 use the footnote's exact 108 and 114.
  const rows = [[85, 108, 71], [90, 114, 76], [100, 126, 85], [105, 133, 90], [110, 139, 95], [120, 152, 104], [130, 164, 114], [140, 177, 123], [145, 183, 128], [150, 190, 133], [170, 215, 152]];
  for (const [v05, v10, v93] of rows) {
    near(run(v93, FASTEST_MILE, 50, 3, 50).speed, v05, 1.5);
    near(run(v05, 3, 50, FASTEST_MILE, 50).speed, v93, 1.5);
    near(run(v05, 3, 50, 3, 700).speed, v10, 0.6);
  }
});
test('Fastest mile uses the speed in mph for any input unit and inverts consistently', () => {
  const a = run(90, FASTEST_MILE, 50, 3, 50), b = run(90 * 0.44704, FASTEST_MILE, 50, 3, 50, 'm/s');
  near(a.trace.from.gust_s, 40); near(b.speed, a.speed * 0.44704, 1e-9);
  near(run(a.speed, 3, 50, FASTEST_MILE, 50).speed, 90, 1e-8);
  assert.throws(() => run(0.5, FASTEST_MILE, 50, 3, 50));
});
test('MecaWind v1002 recurrence cases agree to the displayed precision', () => {
  for (const [v, g1, t1, g2, t2, shown] of meca.recurrence) near(run(v, g1, t1, g2, t2).speed, shown, 0.0051);
});
test('MecaWind v1002 gust cases agree within curve-reading differences (0.8 %)', () => {
  for (const [v, g1, t1, g2, t2, shown] of meca.gust) near(run(v, g1, t1, g2, t2).speed / shown, 1, 0.008);
  for (const [v, g1, t1, g2, t2] of meca.outside_engine_scope) assert.throws(() => run(v, g1, t1, g2, t2));
});
test('QCVN 02:2022 Table 5.1 V3s,50 / V10min,50 is consistent with the curve', () => {
  const ratios = qcvn.wind.filter(w => w.v3s_50_m_s && w.v10min_50_m_s).map(w => w.v3s_50_m_s / w.v10min_50_m_s);
  assert.ok(ratios.length > 300);
  near(ratios.reduce((a, b) => a + b, 0) / ratios.length, gustRatio(3) / gustRatio(600), 0.03);
});
test('Identity, round trip, unit independence and input preservation', () => {
  assert.equal(run(44, 3, 50, 3, 50).speed, 44);
  near(run(run(44, 600, 20, 3, 700).speed, 3, 700, 600, 20).speed, 44, 1e-10);
  near(run(44, 600, 20, 3, 700, 'm/s').factor, run(1, 600, 20, 3, 700, 'km/h').factor);
  const input = { speed: 44, unit: 'm/s', from: { gust_s: 3, return_years: 50 }, to: { gust_s: 3, return_years: 700 } }, before = structuredClone(input);
  convertWindSpeed(input); assert.deepEqual(input, before);
});
test('Invalid input is rejected and limits are reported', () => {
  for (const bad of [0, -1, NaN, Infinity, '40', null]) assert.throws(() => run(bad, 3, 50, 3, 700));
  for (const bad of [1, 0.5, 0, NaN, '50']) assert.throws(() => run(40, 3, bad, 3, 700));
  assert.throws(() => run(40, 3, 50, 3, 700, 'knots')); assert.throws(() => run(40, 3, 50, 3, 700, 'toString')); assert.throws(() => convertWindSpeed(null));
  const r = run(40, 600, 50, 3, 3000);
  assert.equal(r.overall_status, 'REVIEW_REQUIRED');
  for (const code of ['NON_HURRICANE_RECURRENCE', 'RETURN_PERIOD_OUTSIDE_ASCE710_MAPS', 'OPEN_TERRAIN_GUST_CURVE', 'TERRAIN_NOT_CONVERTED']) assert.ok(r.warnings.includes(code));
});
test('Preset gust durations and return periods', () => {
  const expected = { 'asce7-93': [FASTEST_MILE, 50], 'asce7-95': [3, 50], 'asce7-98': [3, 50], 'asce7-02': [3, 50], 'asce7-05': [3, 50],
    'asce7-10-i': [3, 300], 'asce7-10-ii': [3, 700], 'asce7-10-iii-iv': [3, 1700],
    'asce7-16-i': [3, 300], 'asce7-16-ii': [3, 700], 'asce7-16-iii': [3, 1700], 'asce7-16-iv': [3, 3000],
    'qcvn02-w0': [3, 20], 'qcvn02-v3s50': [3, 50], 'qcvn02-v10m50': [600, 50], 'tcvn2737-2023-w3s10': [3, 10], 'tcvn2737-1995': [3, 20],
    'asce7-22-i': [3, 300], 'asce7-22-ii': [3, 700], 'asce7-22-iii': [3, 1700], 'asce7-22-iv': [3, 3000], 'en1991-1-4': [600, 50], 'bs-cp3': [3, 50], 'bs6399-2': [3600, 50],
    'cicind-1999': [3600, 50], 'cicind-2010': [600, 50], 'nbcc-2010': [3600, 50], 'nbcc-2015': [3600, 50] };
  assert.deepEqual(Object.fromEntries(WIND_SPEED_BASES.map(b => [b.id, [b.gust_s, b.return_years]])), expected);
  // MecaWind fixes 50 s for ASCE 7-93 and uses 600 s for CICIND 1999; both differences are recorded in the audit.
  for (const [id, gust, years] of meca.presets_to_asce7_05.rows) if (!['asce7-93', 'cicind-1999'].includes(id)) assert.deepEqual(expected[id], [gust, years]);
});
test('Fastest-mile target with a return-period change: Table C26.5-6, 7-10 to 7-93', () => {
  for (const [v10, v93] of [[126, 85], [152, 104], [190, 133], [215, 152]]) near(run(v10, 3, 700, FASTEST_MILE, 50).speed, v93, 1.5);
  near(run(run(126, 3, 700, FASTEST_MILE, 50).speed, FASTEST_MILE, 50, 3, 700).speed, 126, 1e-8);
});
test('Units reach the fastest-mile duration; hourly mean is traced', () => {
  for (const [unit, value] of [['km/h', 144.84096], ['ft/s', 132], ['m/s', 40.2336]]) near(run(value, FASTEST_MILE, 50, 3, 50, unit).trace.from.gust_s, 40, 1e-9);
  near(run(152.2, 3, 50, 600, 50).trace.hourly_mean, 100);
});
test('Warnings appear only when they apply', () => {
  const codes = (g1, t1, g2, t2) => run(90, g1, t1, g2, t2).warnings.filter(c => c !== 'TERRAIN_NOT_CONVERTED');
  assert.deepEqual(codes(3, 50, 3, 50), []); assert.deepEqual(codes(FASTEST_MILE, 50, FASTEST_MILE, 50), []);
  assert.deepEqual(codes(600, 50, 3, 50), ['OPEN_TERRAIN_GUST_CURVE']);
  assert.deepEqual(codes(3, 10, 3, 1700), ['NON_HURRICANE_RECURRENCE']);
  for (const [a, b] of [[9, 50], [50, 1701]]) assert.deepEqual(codes(3, a, 3, b), ['NON_HURRICANE_RECURRENCE', 'RETURN_PERIOD_OUTSIDE_ASCE710_MAPS']);
});
test('QCVN factors apply only between tabulated Vietnamese bases', () => {
  const by = id => WIND_SPEED_BASES.find(b => b.id === id), go = (a, b, v = 44) => convertWindSpeed({ speed: v, unit: 'm/s', from: by(a), to: by(b) });
  const w0 = go('qcvn02-v3s50', 'qcvn02-w0'); near(w0.speed, 44 * 0.91); assert.deepEqual(w0.warnings, ['QCVN_FACTORS_SECONDARY_SOURCE']); assert.equal(w0.trace.recurrence_model, 'QCVN02');
  // TCVN 2737:2023 pressure factor from 20 to 10 years is 0.852, i.e. (0.84 / 0.91) squared.
  near(go('qcvn02-w0', 'tcvn2737-2023-w3s10').factor ** 2, 0.852, 0.0005);
  // Table 5.1 zone pressures W0 = 0.0613 V3s,20 squared, independent of the factor table.
  for (const w of qcvn.wind) near(w.w0_daN_m2 / (0.0613 * (0.91 * w.v3s_50_m_s) ** 2), 1, 0.06);
  near(go('qcvn02-v10m50', 'qcvn02-w0', 31).speed, 31 * (1.522 / 1.065) * 0.91, 1e-9);
  const mixed = go('qcvn02-v3s50', 'asce7-10-ii'); assert.equal(mixed.trace.recurrence_model, 'ASCE7-10'); assert.ok(mixed.warnings.includes('NON_HURRICANE_RECURRENCE'));
  for (const table of Object.values(QCVN_RECURRENCE)) { const v = Object.entries(table).sort((a, b) => a[0] - b[0]).map(x => x[1]); assert.ok(v.every((x, i) => !i || x > v[i - 1])); assert.equal(table[50], 1); }
});
test('Presets: unique, calculable, and unread standards stay flagged', () => {
  assert.equal(new Set(WIND_SPEED_BASES.map(b => b.id)).size, WIND_SPEED_BASES.length);
  const target = WIND_SPEED_BASES.find(b => b.id === 'asce7-10-ii');
  for (const from of WIND_SPEED_BASES) {
    const r = convertWindSpeed({ speed: 40, unit: 'm/s', from, to: target });
    assert.ok(r.speed > 0); assert.equal(r.warnings.includes('PRESET_SOURCE_NOT_CHECKED'), from.source.status === 'SOURCE_NOT_CHECKED');
    assert.equal(r.warnings.includes('TERRAIN_NOT_CONVERTED'), from.terrain !== 'ASCE C');
  }
  assert.equal(SPEED_FORMULAS.recurrence.pdf_page, 556);
});
