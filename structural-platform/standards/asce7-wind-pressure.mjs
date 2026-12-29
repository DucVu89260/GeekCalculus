/** Velocity pressure over building height, ASCE/SEI 7-05, 7-10, 7-16 and 7-22. SI: m, m/s, kPa.
 * q only: no gust-effect factor or pressure coefficients, so this is not a surface pressure. */
import { exposureCoefficient } from './asce7-10-wind.mjs';

const FT = 0.3048, Z_MIN_M = 15 * FT, Z_LOW_RISE_B_M = 30 * FT;
const secondary = Object.freeze({ status: 'SECONDARY_SOURCE' });
const checked = Object.freeze({ status: 'SOURCE_CHECKED', document: 'ASCE 7-10' });
const PERIODS = Object.freeze({ I: 300, II: 700, III: 1700, IV: 3000 });
/** return_years: basis of the V that the edition expects. kd_in_q: false when Kd belongs to the pressure equation. */
export const PRESSURE_EDITIONS = Object.freeze({
  'ASCE7-05': Object.freeze({ label: 'ASCE 7-05', clause: '6-15', kz_clause: 'Table 6-3', return_years: Object.freeze({ I: 50, II: 50, III: 50, IV: 50 }), kd_in_q: true, ke: false,
    importance: Object.freeze({ I: 0.87, II: 1, III: 1.15, IV: 1.15 }), wind_level: 'SERVICE', expression: 'qz = 0.613 Kz Kzt Kd V² I', source: secondary }),
  'ASCE7-10': Object.freeze({ label: 'ASCE 7-10', clause: '27.3-1', kz_clause: 'Table 27.3-1', return_years: Object.freeze({ ...PERIODS, IV: 1700 }), kd_in_q: true, ke: false,
    importance: null, wind_level: 'STRENGTH', expression: 'qz = 0.613 Kz Kzt Kd V²', source: checked }),
  'ASCE7-16': Object.freeze({ label: 'ASCE 7-16', clause: '26.10-1', kz_clause: 'Table 26.10-1', return_years: PERIODS, kd_in_q: true, ke: true,
    importance: null, wind_level: 'STRENGTH', expression: 'qz = 0.613 Kz Kzt Kd Ke V²', source: secondary }),
  'ASCE7-22': Object.freeze({ label: 'ASCE 7-22', clause: '26.10-1', kz_clause: 'Table 26.10-1', return_years: PERIODS, kd_in_q: false, ke: true,
    importance: null, wind_level: 'STRENGTH', expression: 'qz = 0.613 Kz Kzt Ke V²', source: secondary }),
});
export const RISK_CATEGORIES = Object.freeze(['I', 'II', 'III', 'IV']);
export const EXPOSURE_CATEGORIES = Object.freeze(['B', 'C', 'D']);
/** ASCE 7-22 Table 26.11-1: [alpha, zg in ft]. Earlier editions share the ASCE 7-10 constants. */
const EXPOSURES_22 = Object.freeze({ B: [7.5, 3280], C: [9.8, 2460], D: [11.5, 1935] });
const KZ_TOP_22_M = 3280 * FT;
const MAX_ROWS = 400;

function number(v, name, min, inclusive = false) {
  if (typeof v !== 'number' || !Number.isFinite(v) || (inclusive ? v < min : v <= min)) throw new RangeError(`${name}: expected finite number ${inclusive ? '>=' : '>'} ${min}`);
  return v;
}
function choice(v, values, name) {
  if (!values.includes(v)) throw new RangeError(`${name}: expected ${values.join(', ')}`);
  return v;
}
/** Kz. low_rise selects the Exposure B floor for the Envelope Procedure (7-05 Case 1; 0.70 below 30 ft). */
export function kzByEdition(edition, exposure, z_m, low_rise = false) {
  choice(edition, Object.keys(PRESSURE_EDITIONS), 'edition');
  choice(exposure, EXPOSURE_CATEGORIES, 'exposure');
  number(z_m, 'z_m', 0, true);
  const floor = low_rise && exposure === 'B' && z_m < Z_LOW_RISE_B_M;
  if (floor && ['ASCE7-16', 'ASCE7-22'].includes(edition)) return 0.70;
  if (edition !== 'ASCE7-22') return exposureCoefficient(exposure, floor ? Z_LOW_RISE_B_M : z_m).value;
  const [alpha, zg_ft] = EXPOSURES_22[exposure];
  if (z_m > KZ_TOP_22_M) throw new RangeError('z_m: above 3280 ft');
  return 2.41 * Math.min(1, Math.max(Z_MIN_M, z_m) / (zg_ft * FT)) ** (2 / alpha);
}
/** Ground elevation factor, ASCE 7-16/7-22 Table 26.9-1 note. */
export function groundElevationFactor(elevation_m) {
  return Math.exp(-0.000119 * number(elevation_m, 'ground_elevation_m', 0, true));
}
/** Heights 0, 15 ft, every step, and the building height itself. */
export function profileHeights(height_m, step_m) {
  number(height_m, 'height_m', 0); number(step_m, 'step_m', 0);
  if (height_m / step_m > MAX_ROWS) throw new RangeError(`step_m: more than ${MAX_ROWS} rows`);
  const heights = [0, Z_MIN_M, height_m];
  for (let i = 1; i * step_m < height_m; i++) heights.push(i * step_m);
  return heights.filter(z => z <= height_m).sort((a, b) => a - b).filter((z, i, all) => !i || z - all[i - 1] > 1e-6);
}
export function windPressureProfile(input) {
  if (!input || typeof input !== 'object') throw new TypeError('Wind pressure input required');
  const { edition, v_mps, exposure, risk_category, height_m, step_m = 3, kzt = 1, kd = 0.85, ground_elevation_m = 0, low_rise = false } = input;
  const rule = PRESSURE_EDITIONS[choice(edition, Object.keys(PRESSURE_EDITIONS), 'edition')];
  choice(risk_category, RISK_CATEGORIES, 'risk_category');
  number(v_mps, 'v_mps', 0); number(kzt, 'kzt', 1, true); number(kd, 'kd', 0);
  if (kd > 1) throw new RangeError('kd: expected <= 1');
  // The Envelope Procedure covers low-rise buildings only: h <= 60 ft.
  if (low_rise && height_m > 60 * FT) throw new RangeError('low_rise: height exceeds 60 ft');
  const ke = rule.ke ? groundElevationFactor(ground_elevation_m) : 1;
  const importance = rule.importance?.[risk_category] ?? 1;
  const base = 0.000613 * kzt * ke * importance * v_mps ** 2;
  const rows = profileHeights(height_m, step_m).map(z_m => {
    const kz = kzByEdition(edition, exposure, z_m, low_rise), undirected = base * kz;
    return { z_m, kz, q_kpa: rule.kd_in_q ? undirected * kd : undirected, q_kd_kpa: undirected * kd };
  });
  const warnings = ['VELOCITY_PRESSURE_ONLY', 'VIETNAM_NON_HURRICANE'];
  if (!rule.kd_in_q) warnings.push('KD_IN_PRESSURE_EQUATION');
  if (rule.wind_level === 'SERVICE') warnings.push('SERVICE_LEVEL_WIND');
  if (rule.source.status !== 'SOURCE_CHECKED') warnings.push('EDITION_SECONDARY_SOURCE');
  return { status: 'CALCULATED', overall_status: 'REVIEW_REQUIRED', edition, clause: rule.clause, kz_clause: rule.kz_clause, expression: rule.expression,
    inputs: structuredClone(input), return_years: rule.return_years[risk_category], factors: { kzt, kd, ke, importance }, rows, qh_kpa: rows.at(-1).q_kpa, warnings };
}
