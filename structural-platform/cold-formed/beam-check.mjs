/**
 * Design checks of simple, continuous and lapped beams: analysis from
 * beam-analysis.mjs, strengths from strength.mjs, AISI S100-16 with S1-18 (US).
 * Units: mm, N, MPa, N·mm. Clause status: CLAUSES.md.
 *
 * checkBeam({
 *   beam        analyzeBeam input without elasticModulus and inertia
 *   members     one {section} per span, or a single {section} for all; section from buildSection
 *   material    designMaterial result
 *   analysisMethod 'EWM' | 'DSM', zEquation   passed to flexuralStrength
 *   bracing     {top, bottom}: 'CONTINUOUS' | 'SUPPORTS' | spacing in mm measured from the left end of each span
 *               or {positions: [x, ...]} in mm from the left end of the beam; supports are always brace points.
 *               The end of an overhang is free (K = 2 for the segment next to it) unless a position is given there.
 *               lapsBraced (default true, design guide practice; false keeps the full brace spacing at laps),
 *               inflectionPointAsBrace (default false; S100 is silent), Cb: number (default 1) or 'AUTO'
 *               (F2.1.1-2; sections with unequal flanges also stay below 1/CTF of F2.1.2-3),
 *               Lm, kPhi for distortional buckling
 *   supports    one per support, or one for all: {webBolted: true} when the reaction enters through the web
 *               (no bearing on the flange), or {bearingLength, fastened}
 *               Point loads of beam.loadCases may carry {bearingLength, fastened}: web crippling is then checked under them;
 *               without a bearing length the load enters through the web.
 *   nestedZConfirmed   true when every H3-3 bolting and contact condition is met
 *   boxAsSingleWebs    see webCripplingStrength
 *   uplift      {method: 'R', conditionsConfirmed: true} for I6.2.1 with panel through-fastened to the top flange
 *   weakAxis    optional loads across the web: {loadCases: {id: {selfWeight?, loads}} in the same form as beam.loadCases,
 *               positive to the right (from the web of a C towards its lips), supports: 'BRACES' (default: brace points
 *               also hold the beam sideways, like sag rods fixed to the structure) or 'SUPPORTS'}. Bending about y is
 *               then combined with bending about x, H1.2-1.
 *   cache       optional {} kept by the caller to reuse strengths between runs that differ only in spans, laps, loads or
 *               the choice of sections
 *   stopAtFailure  optional {first: combination id} for searches: strength checks end with the first combination that
 *               fails, starting with the given one, so a failing result lists only part of the checks
 *   deflection  {limitRatio: 150 | ..., inertia: 'GROSS' | 'EFFECTIVE' (default)}
 * })
 * Every check states ratio (<= 1 passes) or why it was not computed.
 */
import { grossProperties } from './geometry.mjs';
import { analyzeBeam } from './beam-analysis.mjs';
import { FACTORS, available, bendingCrippling, biaxialBending, bendingShear, effectiveSection, flexuralStrength, shearStrength, webCripplingStrength } from './strength.mjs';
import { flangeShearStrength, weakAxisStrength } from './weak-axis.mjs';

const TOL = 1e-6; // mm
const fail = (status, reason) => ({ status, reason });
const grossCache = new WeakMap();
const grossOf = (section) => { if (!grossCache.has(section)) grossCache.set(section, grossProperties(section)); return grossCache.get(section); };
const perItem = (value, count) => (Array.isArray(value) ? value : new Array(count).fill(value));

/** Effective inertia at the service moment: f is the stress on the effective section (L1, Procedure I). */
export function serviceInertia(section, material, M, sign) {
  const gross = grossOf(section).Ix;
  if (!(M > 0)) return gross;
  let f = M / (gross / (section.bounds.height / 2));
  let out;
  for (let i = 0; i < 60; i += 1) {
    f = Math.min(f, material.Fy);
    out = effectiveSection(section, material, f, sign);
    if (out.status !== 'COMPUTED') return gross;
    const next = M / out.Se;
    if (Math.abs(next - f) < 1e-6 * f || f === material.Fy) break;
    f = next;
  }
  return Math.min(gross, out.Ix);
}

/** I6.2.1 R value, with the limits that can be read from the input. */
export function upliftFactor(section, material, { continuous, span, laps = [] }) {
  const { type, depth: d, flangeTop: b, flangeBottom, lipTop, lipBottom, thickness: t } = section.input;
  if (type === 'BOX') return fail('NOT_APPLICABLE', 'I6.2.1 covers C and Z sections only');
  const flat = section.elements.find((e) => e.id === 'flange-bottom').length;
  const width = Math.min(b, flangeBottom);
  const bad = [];
  const need = (ok, text) => { if (!ok) bad.push(text); };
  need(d <= 305, '(a) d <= 305 mm'); need(lipTop > 0 && lipBottom > 0, '(b) lipped flanges');
  need(d / t >= 60 && d / t <= 170, '(c) 60 <= d/t <= 170'); need(d / width >= 2.8 && d / width <= 5.5, '(d) 2.8 <= d/b <= 5.5');
  need(width >= 54, '(e) b >= 54 mm'); need(flat / t >= 16 && flat / t <= 43, '(f) 16 <= flange flat/t <= 43');
  if (continuous) need(laps.length > 0 && laps.every((v) => v >= 1.5 * d), '(g) lap >= 1.5 d each side of the support');
  need(span <= 10000, '(h) span <= 10 m'); need(material.Fu / material.Fy >= 1.08 - 1e-9, '(o) Fu/Fy >= 1.08');
  if (bad.length) return fail('NOT_APPLICABLE', `I6.2.1 limits not met: ${bad.join('; ')}`);
  if (continuous) return { status: 'COMPUTED', R: type === 'Z' ? 0.7 : 0.6 };
  return { status: 'COMPUTED', R: d <= 165 ? 0.7 : d <= 216 ? 0.65 : type === 'Z' ? 0.5 : 0.4 };
}

/** Moment at x, linear between output stations. `side` matters only at member ends. */
function momentAt(stations, x) {
  const i = Math.max(1, stations.findIndex((s) => s.x >= x - TOL));
  const [a, b] = [stations[i - 1], stations[i]];
  return a.right.M + (b.left.M - a.right.M) * ((x - a.x) / (b.x - a.x || 1));
}

function gradientFactor(stations, x1, x2, section) {
  const L = x2 - x1;
  const m = (r) => Math.abs(momentAt(stations, x1 + r * L));
  const inside = stations.filter((s) => s.x >= x1 - TOL && s.x <= x2 + TOL);
  const top = Math.max(m(0), m(1), ...inside.map((s) => Math.max(Math.abs(s.left.M), Math.abs(s.right.M))));
  if (!(top > 0)) return 1;
  const Cb = (12.5 * top) / (2.5 * top + 3 * m(0.25) + 4 * m(0.5) + 3 * m(0.75));
  const { flangeTop, flangeBottom, lipTop, lipBottom } = section.input;
  if (flangeTop === flangeBottom && lipTop === lipBottom) return Cb;
  // Cb assumes symmetry. Without it take the lower of Cb and 1/CTF, F2.1.2-3: M1/M2 > 0 in reverse curvature.
  const [M1, M2] = [momentAt(stations, x1), momentAt(stations, x2)].sort((a, b) => Math.abs(a) - Math.abs(b));
  const peakInside = top > Math.abs(M2) * (1 + 1e-9);
  return Math.min(Cb, peakInside || M2 === 0 ? 1 : 1 / (0.6 + 0.4 * (M1 / M2)));
}

function bracePoints(geometry, rule, lapsBraced) {
  const { supports, spans, laps, length } = geometry;
  const points = [0, length, ...supports, ...(rule.positions ?? []), ...(lapsBraced ? laps : []).flatMap((l) => [supports[l.support] - l.left, supports[l.support] + l.right])];
  if (Number.isFinite(rule)) spans.forEach((L, i) => { for (let s = rule; s < L - TOL; s += rule) points.push(supports[i] + s); });
  return points;
}

function unbracedSegment(points, x, side) {
  const sorted = [...points].sort((a, b) => a - b);
  let lo = sorted[0];
  let hi = sorted[sorted.length - 1];
  for (const p of sorted) {
    if (p < x - TOL || (side === 'right' && Math.abs(p - x) <= TOL)) lo = p;
  }
  for (const p of sorted) if (p > lo + TOL && (p > x + TOL || (side === 'left' && Math.abs(p - x) <= TOL))) { hi = p; break; }
  return [lo, hi];
}

const validRule = (r) => r === 'CONTINUOUS' || r === 'SUPPORTS' || (Number.isFinite(r) && r > 0) || (Array.isArray(r?.positions) && r.positions.every(Number.isFinite));

function checkInput(input) {
  const { beam, members, material, bracing, supports } = input ?? {};
  if (!beam || !Array.isArray(beam.spans)) return 'beam with spans is required';
  if (material?.status !== 'COMPUTED') return material?.reason ?? 'material from designMaterial is required';
  const list = perItem(members, beam.spans.length);
  if (list.length !== beam.spans.length) return `members needs one entry per span (${beam.spans.length})`;
  const bad = list.find((m) => m?.section?.status !== 'COMPUTED');
  if (bad !== undefined || list.some((m) => !m)) return bad?.section?.reason ?? 'every member needs a valid section';
  if (!validRule(bracing?.top) || !validRule(bracing?.bottom)) return "bracing.top and bracing.bottom must be 'CONTINUOUS', 'SUPPORTS', a spacing in mm or {positions}";
  const total = [beam.overhangLeft, beam.overhangRight, ...beam.spans].reduce((a, b) => a + (Number(b) || 0), 0);
  if ([bracing.top, bracing.bottom].some((r) => r?.positions?.some((x) => x < 0 || x > total + TOL))) return `brace positions must lie between 0 and the beam length ${total} mm`;
  if (bracing.Cb !== undefined && bracing.Cb !== 'AUTO' && !(bracing.Cb > 0)) return "bracing.Cb must be positive or 'AUTO'";
  if (!supports) return 'support details are required for web crippling';
  if (perItem(supports, beam.spans.length + 1).length !== beam.spans.length + 1) return `supports needs one entry per support (${beam.spans.length + 1})`;
  return null;
}

/** Brace points that hold the beam sideways: those of every flange that has discrete points. */
function lateralPoints(geometry, bracing) {
  const inside = (x) => x > geometry.supports[0] + 1 && x < geometry.supports.at(-1) - 1 && geometry.supports.every((s) => Math.abs(s - x) > 1);
  const points = [bracing.top, bracing.bottom].filter((r) => typeof r !== 'string').flatMap((r) => bracePoints(geometry, r, false)).filter(inside).sort((a, b) => a - b);
  return points.filter((x, i) => i === 0 || x - points[i - 1] > 1);
}

/** Second analysis, for the loads across the web, on the lateral supports. Combinations and laps are those of the beam. */
function analyseWeakAxis(input, geometry, gross, extraStations) {
  const { weakAxis, beam, bracing } = input;
  const ids = Object.keys(beam.loadCases);
  const unknown = Object.keys(weakAxis.loadCases ?? {}).find((id) => !ids.includes(id));
  if (unknown) return fail('INPUT_REQUIRED', `weakAxis load case ${unknown} is not a load case of the beam`);
  if (![undefined, 'BRACES', 'SUPPORTS'].includes(weakAxis.supports)) return fail('INPUT_REQUIRED', "weakAxis.supports must be 'BRACES' or 'SUPPORTS'");
  return analyzeBeam({
    ...beam,
    elasticModulus: input.material.E,
    inertia: gross.map((g) => g.Iy),
    loadCases: Object.fromEntries(ids.map((id) => [id, weakAxis.loadCases?.[id] ?? { loads: [] }])),
    intermediateSupports: weakAxis.supports === 'SUPPORTS' ? [] : lateralPoints(geometry, bracing),
    extraStations,
  });
}

export function checkBeam(input) {
  const problem = checkInput(input);
  if (problem) return fail('INPUT_REQUIRED', problem);
  const { beam, material, bracing } = input;
  const members = perItem(input.members, beam.spans.length);
  const supports = perItem(input.supports, beam.spans.length + 1);
  const gross = members.map((m) => grossOf(m.section));
  const base = { ...beam, elasticModulus: material.E, inertia: gross.map((g) => g.Ix) };
  // The first run only gives the geometry, so one combination is enough; the later runs read them all.
  const [group, list] = Object.entries(beam.combinations ?? {}).find(([, l]) => Array.isArray(l) && l.length) ?? [];
  let analysis = analyzeBeam(group ? { ...base, combinations: { [group]: [list[0]] } } : base);
  if (analysis.status !== 'COMPUTED') return analysis;
  // Lb changes at brace points, so the strength is checked on both sides of each one.
  base.extraStations = [...(beam.extraStations ?? []), ...[bracing.top, bracing.bottom].flatMap((rule) => bracePoints(analysis.geometry, rule, false))];
  const deflectionMode = input.deflection?.inertia ?? 'EFFECTIVE';
  // With an effective inertia every group is analysed again below, so this run only needs the service moments.
  const serviceOnly = !input.weakAxis && deflectionMode === 'EFFECTIVE' && beam.combinations?.deflection?.length > 0;
  analysis = analyzeBeam(serviceOnly ? { ...base, combinations: { deflection: beam.combinations.deflection } } : base);
  if (analysis.status !== 'COMPUTED') return analysis;

  let weak = null;
  if (input.weakAxis) {
    // Both analyses report at the same places, so moments that act together are combined.
    const places = (a) => ['LRFD', 'ASD'].flatMap((k) => a[k].combinations[0]?.stations.map((s) => s.x) ?? []);
    weak = analyseWeakAxis(input, analysis.geometry, gross, [...base.extraStations, ...places(analysis)]);
    if (weak.status !== 'COMPUTED') return weak;
    base.extraStations = [...base.extraStations, ...places(weak)];
    analysis = analyzeBeam(base);
    weak = analyseWeakAxis(input, analysis.geometry, gross, [...base.extraStations, ...places(analysis)]);
  }

  // Deflection inertia from the largest service moment in each member; one pass, on gross-section moments.
  let deflectionInertia = gross.map((g) => g.Ix);
  if (deflectionMode === 'EFFECTIVE' && analysis.deflection.status === 'COMPUTED') {
    const peak = members.map(() => ({ M: 0, sign: 'positive' }));
    for (const c of analysis.deflection.combinations) for (const s of c.stations) for (const side of ['left', 'right']) for (const m of s[side].members) {
      if (Math.abs(m.M) > peak[m.member].M) peak[m.member] = { M: Math.abs(m.M), sign: m.M >= 0 ? 'positive' : 'negative' };
    }
    deflectionInertia = members.map((m, i) => serviceInertia(m.section, material, peak[i].M, peak[i].sign));
    analysis = analyzeBeam({ ...base, deflectionInertia });
    if (analysis.status !== 'COMPUTED') return analysis;
  }

  const store = input.cache ?? {};
  const cache = (store.flexure ??= new Map());
  // The caller may change the material between runs, so it is part of the key.
  const base0 = [material.Fy, material.Fu, material.E, material.G, material.nu, input.analysisMethod, input.zEquation];
  const flexure = (member, options) => {
    const key = JSON.stringify([base0, members[member].section.input, options]);
    if (!cache.has(key)) cache.set(key, flexuralStrength(members[member].section, material, { analysisMethod: input.analysisMethod, zEquation: input.zEquation, ...options }));
    return cache.get(key);
  };
  const shear = members.map((m) => shearStrength(m.section, material));
  const weakCache = (store.weak ??= new Map());
  const flexureY = (member, options) => {
    const key = JSON.stringify([base0, members[member].section.input, options]);
    if (!weakCache.has(key)) weakCache.set(key, weakAxisStrength(members[member].section, material, options));
    return weakCache.get(key);
  };
  const shearY = weak && members.map((m) => flangeShearStrength(m.section, material));
  const groups = {};
  for (const method of ['LRFD', 'ASD']) {
    const group = analysis[method];
    if (group.status !== 'COMPUTED') { groups[method] = fail(group.status, group.reason); continue; }
    const checks = [];
    const order = group.combinations.map((c, i) => i).sort((a, b) => (group.combinations[b].id === input.stopAtFailure?.first) - (group.combinations[a].id === input.stopAtFailure?.first));
    for (const i of input.stopAtFailure ? order : group.combinations.keys()) {
      const list = checkCombination({ weak: weak?.[method].combinations[i], flexureY, shearY, input, analysis, members, supports, shear, flexure, method, combination: group.combinations[i], bracing, material });
      for (const c of list) checks.push(c);
      if (input.stopAtFailure && list.some((c) => c.ratio > 1)) break;
    }
    groups[method] = summarise(checks);
  }
  return { status: 'COMPUTED', LRFD: groups.LRFD, ASD: groups.ASD, deflection: checkDeflection(analysis, input.deflection), deflectionInertia: { mode: deflectionMode, values: deflectionInertia, gross: gross.map((g) => g.Ix) }, analysis, ...(weak && { weakAnalysis: weak }) };
}

function checkCombination(ctx) {
  const { input, analysis, members, supports, shear, flexure, method, combination: c, bracing, material } = ctx;
  const { geometry, segments } = analysis;
  const out = [];
  const inLap = (x) => geometry.laps.some((l) => x >= geometry.supports[l.support] - l.left - TOL && x <= geometry.supports[l.support] + l.right + TOL);
  const extra = bracing.inflectionPointAsBrace ? c.inflectionPoints : [];
  const lapsBraced = bracing.lapsBraced !== false;
  const points = { positive: [...bracePoints(geometry, bracing.top, lapsBraced), ...extra], negative: [...bracePoints(geometry, bracing.bottom, lapsBraced), ...extra] };
  const zeros = [0, ...c.inflectionPoints, geometry.length];
  // I6.2.1 excludes cantilevers and the region between the inflection points next to a support.
  const upliftRegion = (x) => {
    const a = Math.max(...zeros.filter((z) => z <= x + TOL));
    const b = Math.min(...zeros.filter((z) => z >= x - TOL));
    return !geometry.supports.some((s) => s > a + TOL && s < b - TOL) && x >= geometry.supports[0] - TOL && x <= geometry.supports.at(-1) + TOL;
  };
  const tipFree = (x1, x2, rule) => [[x1, 0, geometry.supports[0]], [x2, geometry.length, geometry.supports.at(-1)]]
    .some(([x, end, last]) => Math.abs(x - end) <= TOL && Math.abs(last - end) > TOL && !rule?.positions?.some((p) => Math.abs(p - end) <= 1));
  const strengthFor = (member, x, side, sign) => {
    const lapped = segments.some((s) => s.members.length > 1 && x >= s.x1 - TOL && x <= s.x2 + TOL && !(side === 'left' && Math.abs(x - s.x1) <= TOL) && !(side === 'right' && Math.abs(x - s.x2) <= TOL));
    const rule = sign === 'positive' ? bracing.top : bracing.bottom;
    const [x1, x2] = unbracedSegment(points[sign], x, side);
    // An overhang end is free unless a brace is given there: the segment next to it counts double, K = 2.
    const K = tipFree(x1, x2, rule) ? 2 : 1;
    const Lb = (lapped && lapsBraced) || rule === 'CONTINUOUS' ? 0 : K * (x2 - x1);
    // Cb stays 1 in an overhang, F2.1.1.
    const free = x1 < geometry.supports[0] - TOL || x2 > geometry.supports.at(-1) + TOL;
    const Cb = Lb === 0 || free ? 1 : bracing.Cb === 'AUTO' ? gradientFactor(c.stations, x1, x2, members[member].section) : bracing.Cb ?? 1;
    const options = { sign, Lb, Cb: Number(Cb.toFixed(6)), Lm: bracing.Lm, kPhi: bracing.kPhi };
    if (sign === 'negative' && !lapped && input.uplift?.method === 'R' && upliftRegion(x)) {
      if (input.uplift.conditionsConfirmed !== true) return fail('INPUT_REQUIRED', 'confirm the I6.2.1 panel, fastener and support conditions');
      const zone = geometry.supports.findIndex((s, i) => x >= s - TOL && x <= (geometry.supports[i + 1] ?? -1) + TOL);
      const r = upliftFactor(members[member].section, material, { continuous: geometry.spans.length > 1, span: geometry.spans[zone], laps: geometry.laps.filter((l) => l.support === zone || l.support === zone + 1).flatMap((l) => [l.left, l.right]) });
      if (r.status !== 'COMPUTED') return r;
      const full = flexure(member, { sign, Lb: 0 });
      return full.status === 'COMPUTED' ? { ...full, Mn: r.R * full.Mno, governing: 'uplift', clause: 'I6.2.1-1', R: r.R, Lb: null, Cb: null } : full;
    }
    const f = flexure(member, options);
    return f.status === 'COMPUTED' ? { ...f, clause: f.states.find((s) => s.id === f.governing).clause, Lb, Cb: options.Cb, ...(K > 1 && Lb > 0 && { K }) } : f;
  };

  // Station of the weak-axis run at the same place.
  let cursor = 0;
  const weakAt = (x) => {
    const list = ctx.weak.stations;
    while (cursor < list.length - 1 && Math.abs(list[cursor + 1].x - x) <= Math.abs(list[cursor].x - x)) cursor += 1;
    return list[cursor];
  };
  const mainPoints = [0, geometry.length, ...geometry.supports];
  const twistPoints = ctx.weak ? [...mainPoints, ...lateralPoints(geometry, bracing)] : [];
  const weakSpan = (x, side, points) => { const [a, b] = unbracedSegment(points, x, side); return (tipFree(a, b) ? 2 : 1) * (b - a); };
  const checkWeak = (at, m, f, sign) => {
    const w = weakAt(at.x)[at.side].members.find((q) => q.member === m.member);
    if (!w || Math.abs(weakAt(at.x).x - at.x) > 1e-3) return;
    const signY = w.M >= 0 ? 'positive' : 'negative';
    const optionsY = { sign: signY, Lx: Number(weakSpan(at.x, at.side, mainPoints).toFixed(3)), Lt: bracing.top === 'CONTINUOUS' && bracing.bottom === 'CONTINUOUS' ? 0 : Number(weakSpan(at.x, at.side, twistPoints).toFixed(3)) };
    const y = ctx.flexureY(m.member, optionsY);
    if (y.status !== 'COMPUTED') { out.push({ check: 'biaxial', ...at, status: y.status, reason: y.reason }); return; }
    const May = available(y.Mn, FACTORS.flexure, method);
    const v = ctx.shearY[m.member];
    const Vax = available(v.Vn, FACTORS.shear, method);
    out.push({ check: 'flexureY', ...at, status: 'COMPUTED', ratio: Math.abs(w.M) / May, demand: w.M, capacity: May, nominal: y.Mn, governing: y.governing, optionsY, clause: y.clause });
    out.push({ check: 'shearY', ...at, status: 'COMPUTED', ratio: Math.abs(w.V) / Vax, demand: w.V, capacity: Vax, nominal: v.Vn, clause: v.clause });
    const h = bendingShear({ M: w.M, V: w.V, Mno: y.Mno, Vn: v.Vn, method });
    out.push({ check: 'bendingShearY', ...at, status: 'COMPUTED', ratio: h.ratio, nominal: { Mno: y.Mno, Vn: v.Vn }, demand: { M: w.M, V: w.V }, capacity: { M: available(y.Mno, FACTORS.flexure, method), V: Vax }, clause: h.clause });
    if (f.status !== 'COMPUTED') return;
    const Max = available(f.Mn, FACTORS.flexure, method);
    const b = biaxialBending({ Mx: m.M, My: w.M, Max, May });
    out.push({ check: 'biaxial', ...at, status: 'COMPUTED', ratio: b.ratio, demand: { Mx: m.M, My: w.M }, capacity: { Mx: Max, My: May }, nominal: { Mx: f.Mn, My: y.Mn }, governing: { x: f.governing, y: y.governing }, Lb: f.Lb, Cb: f.Cb, ...(f.K && { K: f.K }), optionsY, clause: b.clause });
  };

  for (const s of c.stations) for (const side of ['left', 'right']) for (const m of s[side].members) {
    const at = { combination: c.id, x: s.x, side, member: m.member };
    const sign = m.M >= 0 ? 'positive' : 'negative';
    const f = strengthFor(m.member, s.x, side, sign);
    if (f.status !== 'COMPUTED') out.push({ check: 'flexure', ...at, status: f.status, reason: f.reason });
    else {
      const Ma = available(f.Mn, FACTORS.flexure, method);
      out.push({ check: 'flexure', ...at, status: 'COMPUTED', ratio: Math.abs(m.M) / Ma, demand: m.M, capacity: Ma, nominal: f.Mn, governing: f.governing, Lb: f.Lb, Cb: f.Cb, ...(f.K && { K: f.K }), ...(f.R && { R: f.R }), clause: f.clause });
    }
    if (ctx.weak) checkWeak(at, m, f, sign);
    const v = shear[m.member];
    if (v.status !== 'COMPUTED') { out.push({ check: 'shear', ...at, status: v.status, reason: v.reason }); continue; }
    const Va = available(v.Vn, FACTORS.shear, method);
    out.push({ check: 'shear', ...at, status: 'COMPUTED', ratio: Math.abs(m.V) / Va, demand: m.V, capacity: Va, nominal: v.Vn, clause: v.clause });
    if (f.status === 'COMPUTED') {
      const h = bendingShear({ M: m.M, V: m.V, Mno: f.Mno, Vn: v.Vn, method });
      out.push({ check: 'bendingShear', ...at, status: 'COMPUTED', ratio: h.ratio, Lb: f.Lb, nominal: { Mno: f.Mno, Vn: v.Vn }, demand: { M: m.M, V: m.V }, capacity: { M: available(f.Mno, FACTORS.flexure, method), V: Va }, clause: h.clause });
    }
  }

  const loads = pointBearings(input.beam, c.factors, geometry);
  // Bearing reactions press on the bottom flange, a downward load on the top one, an upward load on the bottom one.
  const faces = [
    ...c.reactions.filter((r) => r.R > 0 && supports[r.support]?.webBolted !== true).map((r) => ({ x: r.x, N: supports[r.support]?.bearingLength ?? 0, flange: 'bottom' })),
    ...loads.filter((l) => l.N > 0).map((l) => ({ x: l.x, N: l.N, flange: l.flange })),
  ];
  // G5: two-flange loading when bearings on opposite flanges are less than 1.5h apart, clear distance. The interior
  // two-flange rows need 2.5h to the member end when fastened, 1.5h otherwise; nearer than that the lower end row is used.
  const caseOf = ({ x, N, flange, free, h, fastened }) => {
    const two = faces.some((q) => q.flange !== flange && Math.abs(q.x - x) - (q.N + N) / 2 < 1.5 * h - TOL);
    return `${free <= (two && fastened ? 2.5 : 1.5) * h ? 'E' : 'I'}${two ? 'TF' : 'OF'}`;
  };

  // End or interior is judged on the member itself: in a lap each member ends a lap length past the support.
  const memberFree = (member, x, N) => {
    const own = input.beam.scheme === 'CONTINUOUS_LAPPED' ? segments.filter((s) => s.members.includes(member)) : segments;
    return Math.min(x - own[0].x1, own.at(-1).x2 - x) - N / 2;
  };

  for (const r of c.reactions) {
    const at = { combination: c.id, support: r.support, x: r.x };
    const detail = supports[r.support];
    if (detail?.webBolted === true) { out.push({ check: 'webCrippling', ...at, status: 'NOT_REQUIRED', reason: 'The reaction enters through the web; the web connection needs its own check.' }); continue; }
    if (r.R <= 0) { out.push({ check: 'webCrippling', ...at, status: 'NOT_REQUIRED', reason: 'Uplift reaction: no bearing on the flange. The hold-down connection needs its own check.', demand: r.R }); continue; }
    const station = c.stations.find((s) => Math.abs(s.x - r.x) <= TOL);
    const present = [...new Set([...station.left.members, ...station.right.members].map((m) => m.member))];
    const N = detail?.bearingLength;
    const flange = 'bottom';
    const lapped = present.length > 1 && inLap(r.x) && station.left.members.length > 1;
    // Two nested Z that meet every H3-3 condition act as one web over the support: interior loading (Commentary G5, H3).
    const sections = present.map((i) => members[i].section);
    const limits = lapped && sections[0].input.type === 'Z' && input.nestedZConfirmed === true ? nestedLimits(sections, material, detail) : null;
    const nested = limits === '';
    const parts = present.map((i) => {
      const h = members[i].section.elements.find((e) => e.role === 'web').length;
      const own = memberFree(i, r.x, N ?? 0);
      const free = nested && own > 0 ? Math.min(r.x, geometry.length - r.x) - (N ?? 0) / 2 : own;
      const loadCase = caseOf({ x: r.x, N: N ?? 0, flange, free, h, fastened: detail?.fastened });
      const overhang = loadCase === 'EOF' ? Math.max(0, free) : 0;
      return { member: i, loadCase, bearing: { N, fastened: detail?.fastened, flange, overhang }, w: webCripplingStrength(members[i].section, material, { loadCase, bearingLength: N, fastened: detail?.fastened, flange, boxAsSingleWebs: input.boxAsSingleWebs, overhang }) };
    });
    const bad = parts.find((p) => p.w.status !== 'COMPUTED');
    if (bad) { out.push({ check: 'webCrippling', ...at, status: bad.w.status, reason: bad.w.reason }); continue; }
    // Lapped members share the reaction in proportion to inertia, like the moment (equal curvature).
    const shareOf = (i) => [...station.left.members, ...station.right.members].find((m) => m.member === i).share;
    for (const { member, w, loadCase, bearing } of parts) {
      const share = lapped ? shareOf(member) : 1;
      const Pa = available(w.Pn, w.factor, method);
      out.push({ check: 'webCrippling', ...at, member, status: 'COMPUTED', ratio: (r.R * share) / Pa, demand: r.R * share, capacity: Pa, nominal: w.Pn, loadCase, bearing, clause: w.clause, ...(w.assumption && { assumption: w.assumption }) });
    }
    const M = Math.abs(r.M);
    const sign = r.M >= 0 ? 'positive' : 'negative';
    const own = parts.map(({ member, w, loadCase }) => ({ member, w, loadCase, f: flexure(member, { sign, Lb: 0 }) }));
    const badM = own.find((p) => p.f.status !== 'COMPUTED');
    if (badM) { out.push({ check: 'bendingCrippling', ...at, status: badM.f.status, reason: badM.f.reason }); continue; }
    if (nested && own.every((p) => p.loadCase === 'IOF')) {
      const nominal = { Mno: own.reduce((a, p) => a + p.f.Mno, 0), Pn: own.reduce((a, p) => a + p.w.Pn, 0) };
      out.push({ check: 'bendingCrippling', ...at, ...bendingCrippling({ M, P: r.R, ...nominal, method, nestedZ: true }), nominal, demand: { M: r.M, P: r.R } });
      continue;
    }
    if (limits) out.push({ check: 'bendingCrippling', ...at, status: 'NOTE', reason: `H3-3 limits not met (${limits}); each member is checked with H3-1.` });
    for (const { member, w, f } of own) {
      const share = lapped ? shareOf(member) : 1;
      const j = bendingCrippling({ M: M * share, P: r.R * share, Mno: f.Mno, Pn: w.Pn, method });
      out.push({ check: 'bendingCrippling', ...at, member, ...j, nominal: { Mno: f.Mno, Pn: w.Pn }, demand: { M: r.M * share, P: r.R * share } });
    }
  }

  for (const l of loads) {
    const at = { combination: c.id, x: l.x, load: true };
    if (!(l.N > 0)) { out.push({ check: 'webCrippling', ...at, status: 'NOT_REQUIRED', reason: 'A concentrated load without a bearing length enters through the web; its connection needs its own check.' }); continue; }
    const station = c.stations.reduce((a, s) => (Math.abs(s.x - l.x) < Math.abs(a.x - l.x) ? s : a));
    // At the end of a lap the member that goes on takes the whole load.
    const side = station.left.members.length && (!station.right.members.length || station.left.members.length <= station.right.members.length) ? station.left : station.right;
    const bearing = { N: l.N, fastened: l.fastened, flange: l.flange };
    for (const { member, share } of side.members) {
      const h = members[member].section.elements.find((e) => e.role === 'web').length;
      const free = memberFree(member, l.x, l.N);
      const loadCase = caseOf({ x: l.x, N: l.N, flange: l.flange, free, h, fastened: l.fastened });
      const w = webCripplingStrength(members[member].section, material, { loadCase, bearingLength: l.N, fastened: l.fastened, flange: l.flange, boxAsSingleWebs: input.boxAsSingleWebs });
      if (w.status !== 'COMPUTED') { out.push({ check: 'webCrippling', ...at, member, status: w.status, reason: w.reason }); continue; }
      const P = Math.abs(l.P) * share;
      const Pa = available(w.Pn, w.factor, method);
      out.push({ check: 'webCrippling', ...at, member, status: 'COMPUTED', ratio: P / Pa, demand: P, capacity: Pa, nominal: w.Pn, loadCase, bearing, clause: w.clause, ...(w.assumption && { assumption: w.assumption }) });
      const M = side.M * share;
      const f = flexure(member, { sign: M >= 0 ? 'positive' : 'negative', Lb: 0 });
      if (f.status !== 'COMPUTED') { out.push({ check: 'bendingCrippling', ...at, status: f.status, reason: f.reason }); continue; }
      out.push({ check: 'bendingCrippling', ...at, member, ...bendingCrippling({ M: Math.abs(M), P, Mno: f.Mno, Pn: w.Pn, method }), nominal: { Mno: f.Mno, Pn: w.Pn }, demand: { M, P } });
    }
  }
  // Full continuity over a lap is assumed; I6.2.1 (g) asks for at least 1.5 d each side, so shorter laps are flagged.
  const short = geometry.laps.find((l) => Math.min(l.left, l.right) < 1.5 * members[l.support].section.input.depth - TOL);
  if (short) out.push({ check: 'lapLength', combination: c.id, support: short.support, x: geometry.supports[short.support], status: 'NOTE', clause: 'I6.2.1 (g)', reason: 'Laps shorter than 1.5 times the section depth each side of the support: full continuity is still assumed and the lap connection must be shown to provide it.' });
  // Interior reactions and point loads; the ends of the beam carry no moment.
  out.push(...(shearLag(c, out.filter((q) => q.check === 'flexure' && q.status === 'COMPUTED'), [...geometry.supports, ...loads.map((l) => l.x)], geometry, members) ?? []));
  return out;
}

/** Table B4.3-1: largest effective width ratio of a short, wide flange. */
const SHEAR_LAG = [[6, 0.55], [8, 0.67], [10, 0.73], [12, 0.78], [14, 0.82], [16, 0.86], [18, 0.89], [20, 0.91], [25, 0.96], [30, 1]];
export function shearLagRatio(lengthOverWidth) {
  const i = SHEAR_LAG.findIndex(([x]) => x >= lengthOverWidth);
  if (i < 0) return 1;
  if (i === 0) return SHEAR_LAG[0][1];
  const [[a, p], [b, q]] = [SHEAR_LAG[i - 1], SHEAR_LAG[i]];
  return p + ((q - p) * (lengthOverWidth - a)) / (b - a);
}

/**
 * B4.3 for flanges near a concentrated force: the length is that between zero moments, and not more than twice an
 * overhang. Limiting the width of both flanges
 * to a part r of the full width cannot lower the strength by more than about r, so it only matters where the flexure
 * ratio is above r. Those places are reported, not recomputed.
 */
function shearLag(c, flexure, forces, geometry, members) {
  const zeros = [0, ...c.inflectionPoints, geometry.length].sort((a, b) => a - b);
  let worst = null;
  zeros.slice(1).forEach((x2, i) => {
    const x1 = zeros[i];
    if (!forces.some((x) => x > x1 + 1 && x < x2 - 1)) return;
    const [left, right] = [geometry.supports[0], geometry.length - geometry.supports.at(-1)];
    const length = Math.min(x2 - x1, ...(x1 === 0 && left > 1 ? [2 * left] : []), ...(x2 === geometry.length && right > 1 ? [2 * right] : []));
    for (const q of flexure) {
      if (q.x < x1 - TOL || q.x > x2 + TOL) continue;
      const { type, width, thickness, flangeTop, flangeBottom } = members[q.member].section.input;
      const wf = type === 'BOX' ? (width - thickness) / 2 : Math.max(flangeTop, flangeBottom) - thickness;
      const limit = shearLagRatio(length / wf);
      if (q.ratio > limit && !(worst?.limit <= limit)) worst = { limit, x: q.x, member: q.member, length, wf };
    }
  });
  return worst && [{ check: 'shearLag', combination: c.id, x: worst.x, member: worst.member, status: 'NOTE', limit: worst.limit, length: worst.length, wf: worst.wf, clause: 'B4.3', reason: 'Shear lag, B4.3: a flange is wide for the distance between zero moments and the flexure ratio is close to 1; the reduced flange width needs its own check.' }];
}

/** Factored concentrated loads of one combination, added up where they share a position: [{x, P (N, down positive), N, flange, fastened}]. */
function pointBearings(beam, factors, geometry) {
  const places = new Map();
  for (const [id, factor] of Object.entries(factors)) for (const load of beam.loadCases[id]?.loads ?? []) {
    if (load.type !== 'point' || !factor || !load.P) continue;
    const x = load.x + (load.span === undefined ? 0 : geometry.supports[load.span]);
    const bears = load.bearingLength > 0;
    const key = `${Math.round(x)}|${bears}`;
    const row = places.get(key) ?? { x, P: 0, N: bears ? Infinity : 0, fastened: true };
    row.P += factor * load.P;
    if (bears) row.N = Math.min(row.N, load.bearingLength);
    row.fastened &&= load.fastened === true;
    places.set(key, row);
  }
  return [...places.values()].filter((l) => Math.abs(l.P) > 1e-6).map((l) => ({ ...l, flange: l.P > 0 ? 'top' : 'bottom' }));
}

function nestedLimits(sections, material, detail) {
  const t = sections.map((s) => s.input.thickness);
  const bad = [];
  for (const s of sections) {
    const { thickness, insideRadius } = s.input;
    if (s.elements.find((e) => e.role === 'web').length / thickness > 150) bad.push('h/t > 150');
    if (detail.bearingLength / thickness > 140) bad.push('N/t > 140');
    if (insideRadius / thickness > 5.5) bad.push('R/t > 5.5');
  }
  if (detail.fastened !== true) bad.push('flanges not fastened to the support');
  if (material.Fy > 483) bad.push('Fy > 483 MPa');
  if (Math.max(...t) / Math.min(...t) > 1.3) bad.push('thickness ratio > 1.3');
  return [...new Set(bad)].join('; ');
}

function checkDeflection(analysis, options) {
  const group = analysis.deflection;
  if (group.status !== 'COMPUTED') return fail(group.status, group.reason);
  if (!(options?.limitRatio > 0)) return fail('INPUT_REQUIRED', 'deflection limit L/n is a project requirement; S100 gives none');
  const checks = group.combinations.flatMap((c) => c.zones.map((z) => {
    const peak = Math.max(Math.abs(z.deflection.max.value), Math.abs(z.deflection.min.value));
    const limit = (typeof z.zone === 'number' ? z.length : 2 * z.length) / options.limitRatio;
    return { check: 'deflection', combination: c.id, zone: z.zone, status: 'COMPUTED', ratio: peak / limit, demand: peak, capacity: limit, clause: 'L (limit by project)' };
  }));
  return summarise(checks);
}

/** Worst case of each check; anything not computed keeps the result from being reported as passing. */
function summarise(checks) {
  const governing = {};
  for (const c of checks) if (c.status === 'COMPUTED' && !(governing[c.check]?.ratio >= c.ratio)) governing[c.check] = c;
  const open = new Map();
  for (const c of checks) if (!['COMPUTED', 'NOT_REQUIRED', 'NOTE'].includes(c.status)) open.set(`${c.check}|${c.reason}`, c);
  const notes = [...new Set(checks.filter((c) => ['NOT_REQUIRED', 'NOTE'].includes(c.status)).map((c) => c.reason))];
  const worst = Object.values(governing).reduce((a, c) => (!a || c.ratio > a.ratio ? c : a), null);
  const verdict = worst?.ratio > 1 ? 'FAIL' : open.size || !worst ? 'INCOMPLETE' : 'PASS';
  return { status: 'COMPUTED', verdict, maxRatio: worst?.ratio ?? null, worst, governing, notComputed: [...open.values()], notes, checks };
}
