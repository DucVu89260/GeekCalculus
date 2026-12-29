import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESSURE_EDITIONS, groundElevationFactor, kzByEdition, profileHeights, windPressureProfile } from '../../../../standards/asce7-wind-pressure.mjs';
import { velocityPressure, exposureCoefficient } from '../../../../standards/asce7-10-wind.mjs';
const near = (a, b, t = 1e-9) => assert.ok(Math.abs(a - b) <= t, `${a} != ${b} (±${t})`);
const FT = 0.3048;
const run = (edition, over = {}) => windPressureProfile({ edition, v_mps: 40, exposure: 'C', risk_category: 'II', height_m: 12, ...over });

test('Kz matches the printed ASCE 7-10 table, also used by 7-05 and 7-16', () => {
  // Table 27.3-1, printed p.261: z ft, B, C, D
  const table = [[15, .57, .85, 1.03], [20, .62, .90, 1.08], [30, .70, .98, 1.16], [40, .76, 1.04, 1.22], [60, .85, 1.13, 1.31], [100, .99, 1.26, 1.43], [200, 1.20, 1.46, 1.61], [500, 1.56, 1.77, 1.89]];
  for (const edition of ['ASCE7-05', 'ASCE7-10', 'ASCE7-16']) for (const [z, ...values] of table) ['B', 'C', 'D'].forEach((x, i) => near(kzByEdition(edition, x, z * FT), values[i], 0.0101));
});
test('Kz matches the published ASCE 7-22 table', () => {
  // Table 26.10-1 as reproduced by ICC (Demystifying Loads, part 2). Exposure D above 200 ft is not legible there; 1.62 is from S.K. Ghosh, ICC.
  const table = [[15, .57, .85, 1.03], [40, .74, 1.04, 1.22], [50, .79, 1.09, 1.27], [60, .83, 1.13, 1.31], [100, .95, 1.26, 1.43], [200, 1.14, 1.44, 1.62], [300, 1.27, 1.57], [500, 1.46, 1.74]];
  for (const [z, ...values] of table) values.forEach((value, i) => near(kzByEdition('ASCE7-22', 'BCD'[i], z * FT), value, 0.0101));
  assert.equal(kzByEdition('ASCE7-22', 'D', 900), 2.41); assert.throws(() => kzByEdition('ASCE7-22', 'D', 1001));
});
test('Constant below 15 ft; low-rise Exposure B floor below 30 ft only', () => {
  for (const edition of Object.keys(PRESSURE_EDITIONS)) {
    assert.equal(kzByEdition(edition, 'C', 0), kzByEdition(edition, 'C', 15 * FT));
    near(kzByEdition(edition, 'B', 0, true), 0.70, 0.002);
    assert.equal(kzByEdition(edition, 'C', 3, true), kzByEdition(edition, 'C', 3));
    assert.equal(kzByEdition(edition, 'B', 12, true), kzByEdition(edition, 'B', 12));
  }
});
test('Hand values at 10 m, V = 40 m/s, Exposure C', () => {
  // 7-10: Kz = 2.01 (10 / 274.32)^(2/9.5) = 2.01 exp(-3.311709 x 0.210526) = 1.000933; q = 0.613 x 1.000933 x 0.85 x 1600 = 834.46 N/m²
  const at = (edition, over) => run(edition, { height_m: 10, ...over }).rows.at(-1);
  near(at('ASCE7-10').q_kpa, 0.83446, 2e-5); near(at('ASCE7-16').q_kpa, 0.83446, 2e-5);
  near(at('ASCE7-05', { risk_category: 'III' }).q_kpa, 0.83446 * 1.15, 2e-5);
  near(at('ASCE7-05', { risk_category: 'I' }).q_kpa, 0.83446 * 0.87, 2e-5);
  // 7-22: Kz = 2.41 (10 / 749.808)^(2/9.8) = 2.41 exp(-4.317232 x 0.204082) = 0.998559; q excludes Kd
  near(at('ASCE7-22').q_kpa, 0.97939, 2e-5); near(at('ASCE7-22').q_kd_kpa, 0.83248, 2e-5);
  assert.equal(at('ASCE7-10').q_kpa, at('ASCE7-10').q_kd_kpa);
});
test('ASCE 7-10 rows equal the existing Chapter 27 kernel', () => {
  for (const row of run('ASCE7-10', { height_m: 60, kzt: 1.2 }).rows) near(row.q_kpa, velocityPressure({ v_mps: 40, kz: exposureCoefficient('C', row.z_m).value, kzt: 1.2, kd: 0.85 }), 1e-12);
});
test('Ke follows the tabulated values and applies to 7-16 and 7-22 only', () => {
  for (const [ft, ke] of [[0, 1], [1000, .96], [2000, .93], [3000, .90], [5000, .83], [6000, .80]]) near(groundElevationFactor(ft * FT), ke, 0.0101);
  near(run('ASCE7-16', { ground_elevation_m: 1500 }).qh_kpa / run('ASCE7-16').qh_kpa, Math.exp(-0.1785), 1e-12);
  assert.equal(run('ASCE7-10', { ground_elevation_m: 1500 }).qh_kpa, run('ASCE7-10').qh_kpa);
});
test('Heights include the ground, 15 ft and the building height without duplicates', () => {
  assert.deepEqual(profileHeights(10, 3), [0, 3, 4.572, 6, 9, 10]); assert.deepEqual(profileHeights(9, 3), [0, 3, 4.572, 6, 9]); assert.deepEqual(profileHeights(3, 3), [0, 3]);
  const q = run('ASCE7-16', { height_m: 45 }).rows.map(r => r.q_kpa); assert.ok(q.every((x, i) => !i || x >= q[i - 1]));
});
test('Return periods, review state and warnings by edition', () => {
  const years = Object.fromEntries(Object.entries(PRESSURE_EDITIONS).map(([k, v]) => [k, Object.values(v.return_years)]));
  assert.deepEqual(years, { 'ASCE7-05': [50, 50, 50, 50], 'ASCE7-10': [300, 700, 1700, 1700], 'ASCE7-16': [300, 700, 1700, 3000], 'ASCE7-22': [300, 700, 1700, 3000] });
  const codes = e => run(e).warnings.slice(2);
  assert.deepEqual(codes('ASCE7-10'), []); assert.deepEqual(codes('ASCE7-16'), ['EDITION_SECONDARY_SOURCE']);
  assert.deepEqual(codes('ASCE7-22'), ['KD_IN_PRESSURE_EQUATION', 'EDITION_SECONDARY_SOURCE']); assert.deepEqual(codes('ASCE7-05'), ['SERVICE_LEVEL_WIND', 'EDITION_SECONDARY_SOURCE']);
  assert.equal(run('ASCE7-10').overall_status, 'REVIEW_REQUIRED'); assert.ok(run('ASCE7-10').warnings.includes('VIETNAM_NON_HURRICANE'));
});
test('Invalid input is rejected', () => {
  for (const over of [{ v_mps: 0 }, { v_mps: '40' }, { exposure: 'A' }, { risk_category: 'V' }, { height_m: 0 }, { height_m: NaN }, { step_m: 0 }, { step_m: 0.001 }, { kzt: 0.9 }, { kd: 0 }, { kd: 1.1 }, { height_m: 19, low_rise: true }, { height_m: 300 }]) assert.throws(() => run('ASCE7-10', over), JSON.stringify(over));
  assert.throws(() => run('ASCE7-88')); assert.throws(() => windPressureProfile(null)); assert.throws(() => run('ASCE7-16', { ground_elevation_m: -1 }));
});
