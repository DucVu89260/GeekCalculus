/** Wind speed basis conversion (averaging time and return period), ASCE/SEI 7-10 commentary C26.5. */
export const SPEED_SOURCE = Object.freeze({
  edition: 'ASCE7-10', version: '0.1.0', document: 'User-supplied ASCE 7-10.pdf',
  sha256: 'ae2997f7a31975965b33065ba54acbf4da441f4f821b2a97372d67c2bd1ca248',
});
export const SPEED_FORMULAS = Object.freeze({
  gust: { clause: 'Figure C26.5-1', page: 509, pdf_page: 556, expression: 'G(t) = Vt / V3600' },
  recurrence: { clause: 'C26.5-2', page: 509, pdf_page: 556, expression: 'R(T) = VT / V50 = 0.36 + 0.1 ln(12T)' },
  conversion: { clause: 'Figure C26.5-1; C26.5-2', page: 509, pdf_page: 556, expression: 'V2 = V1 [G(t2)/G(t1)] [R(T2)/R(T1)]' },
  qcvn_recurrence: { clause: 'QCVN 02:2022 (5.2), (5.3); Tables 5.2, 5.3', expression: 'VT = KT V50' },
  fastest_mile: { clause: 'Definition; checked against Table C26.5-6', page: 540, pdf_page: 587, expression: 't = 3600 / V [s, V in mph]' },
});
/** Read from the printed curve, not from any software. Reading accuracy about 0.005; G(3600) = 1 by definition. */
export const DURST_CURVE = Object.freeze([
  [1, 1.570], [2, 1.542], [3, 1.522], [4, 1.505], [5, 1.490], [7, 1.464], [10, 1.434], [15, 1.396], [20, 1.367],
  [30, 1.326], [40, 1.294], [50, 1.267], [60, 1.246], [80, 1.211], [100, 1.187], [150, 1.150], [200, 1.127],
  [300, 1.101], [400, 1.084], [500, 1.074], [600, 1.065], [800, 1.052], [1000, 1.042], [1500, 1.025], [2000, 1.016],
  [3600, 1],
].map(Object.freeze));
export const SPEED_UNITS = Object.freeze({ mph: 0.44704, 'm/s': 1, 'km/h': 1 / 3.6, 'ft/s': 0.3048 });
export const FASTEST_MILE = 'FASTEST_MILE';
const asce = (page, pdf_page) => ({ status: 'SOURCE_CHECKED', document: 'ASCE 7-10', page, pdf_page });
const qcvn = (page, pdf_page) => ({ status: 'SOURCE_CHECKED', document: 'QCVN 02:2022/BXD', page, pdf_page });
const unchecked = { status: 'SOURCE_NOT_CHECKED' };
/** Supported by a public page about the standard; the standard itself was not read. */
const secondary = (document, url) => ({ status: 'SECONDARY_SOURCE', document, url });
const NRC = secondary('NIST/NRC ML072390261', 'https://www.nrc.gov/docs/ML0723/ML072390261.pdf');
const ICC = secondary('S.K. Ghosh, ICC', 'https://www.iccsafe.org/wp-content/uploads/Ever-Changing-Structural-Provisions-of-Our-Building-Codes.pdf');
const FORTE = secondary('ForteWEB, Wind Load Maps', 'https://www.forteweb.com/Help/Content/D_Design%20Concepts/wind_load_maps.htm');
const STRUCTURE = secondary('STRUCTURE magazine', 'https://www.structuremag.org/article/lost-in-load-factors-navigating-wind-design-with-mean-recurrence-interval/');
const HUCE = secondary('HUCE journal 17(3V), 2023', 'https://stce.huce.edu.vn/index.php/vn/article/download/2643/1382');
const IBST = secondary('IBST journal 1/2025', 'https://tapchi.ibst.vn/ckfinder/userfiles/files/1.2025/9_%20Vu%20Thanh%20Trung.pdf');
const VN = 'QCVN02';
const basis = (id, label, gust_s, return_years, terrain, source, recurrence = null) => Object.freeze({ id, label, gust_s, return_years, terrain, source: Object.freeze(source), recurrence });
/** terrain records the reference exposure of the tabulated speed; no terrain conversion is made. */
export const WIND_SPEED_BASES = Object.freeze([
  basis('qcvn02-v3s50', 'QCVN 02:2022 · V3s,50', 3, 50, 'QCVN B', qcvn(39, 40), VN),
  basis('qcvn02-v10m50', 'QCVN 02:2022 · V10min,50', 600, 50, 'QCVN B', qcvn('39–40', '40–41'), VN),
  basis('qcvn02-w0', 'QCVN 02:2022 / TCVN 2737:2023 · V3s,20 (W0)', 3, 20, 'QCVN B', qcvn('38–39', '39–40'), VN),
  basis('tcvn2737-2023-w3s10', 'TCVN 2737:2023 · V3s,10 (W3s,10)', 3, 10, 'QCVN B', IBST, VN),
  basis('tcvn2737-1995', 'TCVN 2737:1995 · V3s,20 (W0)', 3, 20, 'QCVN B', HUCE, VN),
  basis('asce7-93', 'ASCE 7-93 (fastest mile)', FASTEST_MILE, 50, 'ASCE C', asce(540, 587)),
  basis('asce7-95', 'ASCE 7-95', 3, 50, 'ASCE C', NRC),
  basis('asce7-98', 'ASCE 7-98', 3, 50, 'ASCE C', NRC),
  basis('asce7-02', 'ASCE 7-02', 3, 50, 'ASCE C', ICC),
  basis('asce7-05', 'ASCE 7-05', 3, 50, 'ASCE C', asce('509, 540', '556, 587')),
  basis('asce7-10-i', 'ASCE 7-10 · Risk Category I', 3, 300, 'ASCE C', asce(510, 557)),
  basis('asce7-10-ii', 'ASCE 7-10 · Risk Category II', 3, 700, 'ASCE C', asce(510, 557)),
  basis('asce7-10-iii-iv', 'ASCE 7-10 · Risk Category III & IV', 3, 1700, 'ASCE C', asce(510, 557)),
  basis('asce7-16-i', 'ASCE 7-16 · Risk Category I', 3, 300, 'ASCE C', FORTE),
  basis('asce7-16-ii', 'ASCE 7-16 · Risk Category II', 3, 700, 'ASCE C', FORTE),
  basis('asce7-16-iii', 'ASCE 7-16 · Risk Category III', 3, 1700, 'ASCE C', FORTE),
  basis('asce7-16-iv', 'ASCE 7-16 · Risk Category IV', 3, 3000, 'ASCE C', FORTE),
  basis('asce7-22-i', 'ASCE 7-22 · Risk Category I', 3, 300, 'ASCE C', FORTE),
  basis('asce7-22-ii', 'ASCE 7-22 · Risk Category II', 3, 700, 'ASCE C', STRUCTURE),
  basis('asce7-22-iii', 'ASCE 7-22 · Risk Category III', 3, 1700, 'ASCE C', STRUCTURE),
  basis('asce7-22-iv', 'ASCE 7-22 · Risk Category IV', 3, 3000, 'ASCE C', STRUCTURE),
  basis('en1991-1-4', 'EN 1991-1-4 · vb,0', 600, 50, 'EN II', secondary('A. Palmeri, lecture slides', 'https://www.slideshare.net/apalmeri/wind-actions-according-to-e-c1')),
  basis('bs-cp3', 'BS CP3 Ch. V', 3, 50, null, unchecked),
  basis('bs6399-2', 'BS 6399-2:1997', 3600, 50, null, secondary('BRE Digest 346', 'https://www.aivc.org/sites/default/files/airbase_3897_part1_4.pdf')),
  // Public sources give an hourly mean for the CICIND steel code; MecaWind v1002 uses 600 s.
  basis('cicind-1999', 'CICIND 1999', 3600, 50, null, unchecked),
  basis('cicind-2010', 'CICIND 2010', 600, 50, null, unchecked),
  basis('nbcc-2010', 'NBCC 2010', 3600, 50, null, secondary('BC Building Code 2012, Appendix C', 'https://free.bcpublications.ca/civix/document/id/public/bcbc2012/ex000108')),
  basis('nbcc-2015', 'NBCC 2015', 3600, 50, null, secondary('Frontiers in Built Environment, 2020', 'https://frontiersin.org/articles/10.3389/fbuil.2020.00099/pdf')),
]);
/** QCVN 02:2022 Tables 5.2 and 5.3, VT / V50. Values from secondary sources; not yet read in the original tables. */
export const QCVN_RECURRENCE = Object.freeze({
  3: Object.freeze({ 5: 0.77, 10: 0.84, 20: 0.91, 30: 0.95, 40: 0.98, 50: 1, 100: 1.07 }),
  600: Object.freeze({ 5: 0.85, 10: 0.90, 20: 0.95, 30: 0.97, 40: 0.99, 50: 1, 100: 1.04 }),
});
/** Tabulated factor only: no interpolation, and nothing beyond 100 years. */
const qcvnRatio = item => item.recurrence === VN ? QCVN_RECURRENCE[item.gust_s]?.[item.return_years] : undefined;

function positive(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) throw new RangeError(`${name}: expected finite number > 0`);
  return value;
}
/** Vt / V3600, linear in log10(t) between figure readings. No extrapolation. */
export function gustRatio(t_s) {
  positive(t_s, 'gust_s');
  if (t_s < 1 || t_s > 3600) throw new RangeError('gust_s: Figure C26.5-1 covers 1 to 3600 s');
  const i = Math.max(1, DURST_CURVE.findIndex(([t]) => t >= t_s));
  const [t1, g1] = DURST_CURVE[i - 1], [t2, g2] = DURST_CURVE[i];
  return g1 + (g2 - g1) * Math.log(t_s / t1) / Math.log(t2 / t1);
}
/** VT / V50, Eq. C26.5-2. Annual-maximum return periods must exceed one year. */
export function recurrenceRatio(return_years) {
  positive(return_years, 'return_years');
  if (return_years <= 1) throw new RangeError('return_years: expected > 1 year');
  return 0.36 + 0.1 * Math.log(12 * return_years);
}
const fastestMileDuration = mph => 3600 / mph;
/** Fastest-mile speed whose own passage time gives the same hourly mean. */
function solveFastestMile(hourly_mph) {
  const residual = mph => mph - hourly_mph * gustRatio(fastestMileDuration(mph));
  let low = 1, high = 3600;
  if (residual(low) > 0 || residual(high) < 0) throw new RangeError('Fastest-mile speed is outside the Figure C26.5-1 range');
  for (let i = 0; i < 200 && high - low > 1e-12 * high; i++) {
    const middle = (low + high) / 2;
    if (residual(middle) > 0) high = middle; else low = middle;
  }
  return (low + high) / 2;
}
export function convertWindSpeed(input) {
  if (!input || typeof input !== 'object' || !input.from || !input.to) throw new TypeError('speed, unit, from and to required');
  const { speed, unit, from, to } = input;
  positive(speed, 'speed');
  if (!Object.hasOwn(SPEED_UNITS, unit)) throw new RangeError(`unit: expected ${Object.keys(SPEED_UNITS).join(', ')}`);
  const toMph = SPEED_UNITS[unit] / SPEED_UNITS.mph, mph = speed * toMph;
  let r1 = recurrenceRatio(from.return_years), r2 = recurrenceRatio(to.return_years), recurrence_model = 'ASCE7-10';
  // Vietnamese factors apply only between two Vietnamese bases whose periods are both tabulated.
  const k1 = qcvnRatio(from), k2 = qcvnRatio(to);
  if (k1 !== undefined && k2 !== undefined) { r1 = k1; r2 = k2; recurrence_model = VN; }
  const t1 = from.gust_s === FASTEST_MILE ? fastestMileDuration(mph) : from.gust_s, g1 = gustRatio(t1);
  let t2, g2;
  if (to.gust_s === FASTEST_MILE) {
    t2 = fastestMileDuration(solveFastestMile(mph / g1 * r2 / r1)); g2 = gustRatio(t2);
  } else { t2 = to.gust_s; g2 = gustRatio(t2); }
  const gust_factor = g2 / g1, recurrence_factor = r2 / r1, factor = gust_factor * recurrence_factor;
  const warnings = [];
  if (from.return_years !== to.return_years) {
    warnings.push(recurrence_model === VN ? 'QCVN_FACTORS_SECONDARY_SOURCE' : 'NON_HURRICANE_RECURRENCE');
    if (recurrence_model !== VN && [from, to].some(b => b.return_years < 10 || b.return_years > 1700)) warnings.push('RETURN_PERIOD_OUTSIDE_ASCE710_MAPS');
  }
  if (Math.abs(t2 / t1 - 1) > 1e-9) warnings.push('OPEN_TERRAIN_GUST_CURVE');
  if (from.terrain !== to.terrain || !from.terrain) warnings.push('TERRAIN_NOT_CONVERTED');
  if ([from, to].some(b => b.source?.status === 'SOURCE_NOT_CHECKED')) warnings.push('PRESET_SOURCE_NOT_CHECKED');
  return {
    source: SPEED_SOURCE, formulas: SPEED_FORMULAS, status: 'CALCULATED', overall_status: 'REVIEW_REQUIRED',
    inputs: structuredClone(input), speed: speed * factor, unit, factor,
    trace: { from: { gust_s: t1, gust_ratio: g1, recurrence_ratio: r1 }, to: { gust_s: t2, gust_ratio: g2, recurrence_ratio: r2 },
      gust_factor, recurrence_factor, recurrence_model, hourly_mean: speed / g1 },
    warnings,
  };
}
