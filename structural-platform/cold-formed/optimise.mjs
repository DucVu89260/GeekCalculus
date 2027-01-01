/**
 * Section of every span and lap length at every interior support for the loads already entered.
 *
 * The search is a descent, not a proof of the lightest arrangement: for each family (sections of one type, depth and
 * flange size that differ in thickness only, so neighbours can be lapped) it raises the spans that fail until every check
 * passes, then removes steel and lap length for as long as every check still passes. Every accepted arrangement is a full
 * checkBeam run; nothing is interpolated.
 *
 * searchBeam(input, {
 *   families   [{id, sections: [{id, section}]}], section from buildSection
 *   method     'LRFD' | 'ASD'
 *   groups     [[0, 3], [1, 2]]: spans that must share one section; default: every span on its own
 *   lapGroups  the same for interior supports, 0 being the first one: supports whose laps must be equal
 *   laps       {min, max, step} mm each side of a support; min and max are numbers or (span length, depth) => mm
 *   sameSides  true (default) keeps the left and right lap of a support equal
 *   fixedLaps  [{left, right}] per interior support: keep these laps and search the sections only
 *   entered    {sections: [{id, section} per span], laps}: arrangement the user has now, whether or not its sections are
 *              among the families; an id alone refers to a section of the families. It is checked too: listed when it
 *              passes and is lighter than what was found, given as the closest when nothing passes and it comes nearest.
 *              When nothing passes within the lap limits, its laps are tried with every family, so a section that passes
 *              as entered is never reported as missing.
 *   unitWeight N/mm3
 * })
 * is a generator: it yields {family, families, runs, best} after every checkBeam run and returns
 *   {status: 'COMPUTED', selected, options, runs} with the best arrangement of each family, lightest first, or
 *   {status: 'NO_SOLUTION', reason, closest, runs}; closest is the failing arrangement with the smallest ratio, or null.
 * An arrangement is {family, sections: [id per span], laps, weight (N), maxRatio, governing}, plus source 'ENTERED' (the
 * arrangement of the user) or 'ENTERED_LAPS' (found with the laps of the user, outside the lap limits).
 */
import { grossProperties } from './geometry.mjs';
import { checkBeam } from './beam-check.mjs';

const fail = (status, reason) => ({ status, reason });
const valueOf = (v, ...args) => (typeof v === 'function' ? v(...args) : v);

/** Steel weight, N: the member of a span runs past both of its supports by the lap there, end members to the end of the overhang. */
export function arrangementWeight(spans, laps, areas, unitWeight, [left, right] = [0, 0]) {
  return spans.reduce((sum, L, i) => sum + areas[i] * unitWeight * (L + (i === 0 ? left : 0) + (i === spans.length - 1 ? right : 0) + (laps[i - 1]?.left ?? 0) + (laps[i]?.right ?? 0)), 0);
}

function outcome(result, method, spanCount) {
  if (result.status !== 'COMPUTED') return { ok: false, blocked: result.reason, failing: [] };
  const strength = result[method];
  if (strength.status !== 'COMPUTED') return { ok: false, blocked: strength.reason, failing: [] };
  if (result.deflection.status !== 'COMPUTED') return { ok: false, blocked: result.deflection.reason, failing: [] };
  const ok = strength.verdict === 'PASS' && result.deflection.verdict === 'PASS';
  const spansOf = (c) => (c.check === 'deflection' ? [{ overhangLeft: 0, overhangRight: spanCount - 1 }[c.zone] ?? c.zone] : c.member !== undefined ? [c.member] : [c.support - 1, c.support]).filter((i) => i >= 0 && i < spanCount);
  const bad = [...strength.checks, ...result.deflection.checks].filter((c) => (c.status === 'COMPUTED' ? c.ratio > 1 : !['NOT_REQUIRED', 'NOTE'].includes(c.status)));
  // Spans that fail, the most overstressed first; checks without a ratio count as worst.
  const failing = [...new Set(bad.toSorted((a, b) => (b.ratio ?? Infinity) - (a.ratio ?? Infinity)).flatMap(spansOf))];
  const worst = [strength.worst, result.deflection.worst].reduce((a, c) => (!a || c?.ratio > a.ratio ? c : a), null);
  return { ok, failing, worst, reason: bad.find((c) => c.status !== 'COMPUTED')?.reason ?? null };
}

export function* searchBeam(input, { families, method, groups, lapGroups, laps: lapRule, sameSides = true, fixedLaps = null, entered = null, unitWeight = 7.7e-5 }) {
  if (!['LRFD', 'ASD'].includes(method)) return fail('INPUT_REQUIRED', 'method must be LRFD or ASD');
  const { spans, scheme } = input.beam;
  const lapped = scheme === 'CONTINUOUS_LAPPED';
  const sets = groups ?? spans.map((_, i) => [i]);
  if (sets.flat().sort((a, b) => a - b).join() !== spans.map((_, i) => i).join()) return fail('INPUT_REQUIRED', 'groups must contain every span once');
  const free = lapped && !fixedLaps;
  const lapSets = free ? lapGroups ?? spans.slice(1).map((_, i) => [i]) : [];
  if (lapped && fixedLaps && fixedLaps.length !== spans.length - 1) return fail('INPUT_REQUIRED', 'fixedLaps must give one lap per interior support');
  if (free && lapSets.flat().sort((a, b) => a - b).join() !== spans.slice(1).map((_, i) => i).join()) return fail('INPUT_REQUIRED', 'lapGroups must contain every interior support once');
  const usable = (families ?? []).map((f) => ({ ...f, sections: f.sections.filter((s) => s.section?.status === 'COMPUTED').map((s) => ({ ...s, area: grossProperties(s.section).A })).sort((a, b) => a.area - b.area) })).filter((f) => f.sections.length);
  if (!usable.length) return fail('INPUT_REQUIRED', 'at least one candidate section is required');
  if (free && !(lapRule?.step > 0)) return fail('INPUT_REQUIRED', 'lap limits and a step are required for the lapped scheme');
  const other = method === 'LRFD' ? 'ASD' : 'LRFD';
  const base = { ...input, cache: {}, beam: { ...input.beam, combinations: { ...input.beam.combinations, [other]: [] } } };
  let runs = 0;
  let best = null;
  let blocked = null;
  let closest = null;
  const options = [];

  // Light families first, so heavier ones can stop early.
  usable.sort((a, b) => a.sections[0].area - b.sections[0].area);
  for (const [index, family] of usable.entries()) {
    const depth = family.sections[0].section.input.depth;
    const sides = free ? spans.slice(1).map((L, i) => [spans[i], L].map((span) => {
      const min = valueOf(lapRule.min, span, depth);
      return { min, max: Math.max(min, valueOf(lapRule.max, span, depth)) };
    })) : [];
    // Equal sides must fit both spans.
    const common = (list) => { const min = Math.max(...list.map((q) => q.min)); return { min, max: Math.max(min, Math.min(...list.map((q) => q.max))) }; };
    const limits = lapSets.map((supports) => {
      const [left, right] = [0, 1].map((k) => supports.map((i) => sides[i][k]));
      return sameSides ? [common([...left, ...right]), common([...left, ...right])] : [common(left), common(right)];
    });
    const lapsAt = (ratio) => limits.map((pair) => pair.map(({ min, max }) => min + Math.round((ratio * (max - min)) / (lapRule?.step ?? 1)) * (lapRule?.step ?? 1)).map((v, k) => Math.min(v, pair[k].max)));
    const describe = ({ pick, lap }) => {
      const chosen = [];
      sets.forEach((spansOfSet, g) => spansOfSet.forEach((i) => { chosen[i] = family.sections[pick[g]]; }));
      const laps = lapped && fixedLaps ? fixedLaps.map(({ left, right }, i) => ({ support: i + 1, left, right })) : [];
      lapSets.forEach((supports, g) => supports.forEach((i) => { laps[i] = { support: i + 1, left: lap[g][0], right: lap[g][1] }; }));
      return { chosen, laps, weight: arrangementWeight(spans, laps, chosen.map((c) => c.area), unitWeight, [input.beam.overhangLeft ?? 0, input.beam.overhangRight ?? 0]) };
    };
    const known = new Map();
    let own = null;
    let critical = null; // combination that failed last: the first to try when a lighter arrangement is tested
    const evaluate = function* (state, trial = false) {
      const key = JSON.stringify(state);
      // A trial that failed lists the failures of one combination only: not enough to choose the span to raise.
      if (known.has(key) && (trial || known.get(key).ok || !known.get(key).trial)) return known.get(key);
      const { chosen, laps, weight } = describe(state);
      const beam = { ...base.beam, ...(lapped && { laps }), ...(base.beam.selfWeight && { selfWeight: { area: chosen.map((c) => c.area), unitWeight } }) };
      const out = { ...outcome(checkBeam({ ...base, ...(trial && { stopAtFailure: { first: critical } }), beam, members: chosen.map((c) => ({ section: c.section })) }), method, spans.length), weight, state, trial };
      runs += 1;
      if (out.worst && out.worst.check !== 'deflection') critical = out.worst.combination;
      known.set(key, out);
      if (!trial && !out.ok && !out.blocked && !out.reason && out.worst && !(closest?.maxRatio <= out.worst.ratio)) closest = { family: family.id, sections: chosen.map((c) => c.id), laps, weight, maxRatio: out.worst.ratio, governing: out.worst };
      if (out.ok && !(own?.weight <= weight)) own = { family: family.id, sections: chosen.map((c) => c.id), laps, weight, maxRatio: out.worst.ratio, governing: out.worst };
      if (out.ok && !(best?.weight <= weight)) best = own;
      yield { family: index + 1, families: usable.length, runs, best };
      return out;
    };

    // Long laps cost steel but can save a whole thickness step, so the descent starts from several lap lengths.
    for (const ratio of free ? [0, 0.5, 1] : [0]) {
      let state = { pick: sets.map(() => 0), lap: lapsAt(ratio) };
      let current;
      for (;;) {
        if (best && describe(state).weight >= best.weight * 1.15) { current = null; break; }
        current = yield* evaluate(state);
        if (current.ok) break;
        if (current.blocked) blocked ??= current.blocked;
        // Only the worst span grows: a stiffer span takes moment from its neighbours, which may then pass as they are.
        // When the failing spans are already at the thickest section the others grow, thinnest first, to relieve them.
        const room = (g) => state.pick[g] < family.sections.length - 1;
        const raise = current.failing.map((i) => sets.findIndex((s) => s.includes(i))).find(room) ?? sets.map((_, g) => g).filter(room).sort((a, b) => state.pick[a] - state.pick[b])[0];
        if (raise === undefined) { blocked ??= current.reason; current = null; break; }
        state = { ...state, pick: state.pick.map((p, g) => (g === raise ? p + 1 : p)) };
      }
      // The climb can walk past an arrangement that passes, as stiffness moves moment about: one thickness throughout is tried too.
      if (!current && !own) for (let k = 0; k < family.sections.length && !current; k += 1) {
        const even = { pick: sets.map(() => k), lap: lapsAt(ratio) };
        if (best && describe(even).weight >= best.weight * 1.15) break;
        const out = yield* evaluate(even, true);
        if (out.ok) current = out;
      }
      // A move that failed is not tried again until a section changes; one last round tries everything once more.
      let failed = new Set();
      let last = false;
      while (current) {
        const moves = [];
        const add = (label, pick, lap) => {
          if (failed.has(label)) return;
          if (pick.some((p) => p < 0 || p >= family.sections.length)) return;
          if (lap.some((pair, i) => pair.some((v, k) => v < limits[i][k].min - 1e-6 || v > limits[i][k].max + 1e-6))) return;
          const next = { pick, lap };
          const { weight } = describe(next);
          if (weight < current.weight - 1e-9 && !known.has(JSON.stringify(next))) moves.push({ next, weight, label });
        };
        const { pick, lap } = current.state;
        const shift = (list, i, by) => list.map((v, k) => (k === i ? v + by : v));
        const longer = (supports, by) => lap.map((pair, i) => (supports.includes(i) ? pair.map((v, k) => Math.min(limits[i][k].max, v + by)) : pair));
        for (let g = 0; g < pick.length; g += 1) {
          for (let down = pick[g]; down >= 1; down -= 1) add(`s${g}-${down}`, shift(pick, g, -down), lap);
          const near = lapSets.map((_, k) => k).filter((k) => lapSets[k].some((i) => sets[g].includes(i) || sets[g].includes(i + 1)));
          for (const steps of [1, 3]) if (lap.length) add(`l${g}+${steps}`, shift(pick, g, -1), longer(near, steps * lapRule.step));
          for (const h of [g - 1, g + 1]) if (h >= 0 && h < pick.length) add(`p${g}/${h}`, shift(shift(pick, g, -1), h, 1), lap);
        }
        for (let i = 0; i < lap.length; i += 1) for (const steps of [8, 4, 2, 1]) {
          const less = steps * lapRule.step;
          const cut = (k) => Math.max(limits[i][k].min, lap[i][k] - less);
          add(`c${i}-${steps}`, pick, lap.map((pair, j) => (j === i ? [cut(0), cut(1)] : pair)));
          if (!sameSides) for (const k of [0, 1]) add(`c${i}.${k}-${steps}`, pick, lap.map((pair, j) => (j === i ? pair.map((v, q) => (q === k ? cut(k) : v)) : pair)));
        }
        moves.sort((a, b) => a.weight - b.weight);
        let better = null;
        for (const { next, label } of moves) {
          const out = yield* evaluate(next, true);
          if (out.ok) { better = out; break; }
          failed.add(label);
        }
        if (better) {
          if (better.state.pick.join() !== current.state.pick.join()) failed = new Set();
          last = false;
          current = better;
        } else if (!last && failed.size) { failed = new Set(); last = true; } else current = null;
      }
    }
    if (own) options.push(own);
  }
  if (free && !options.length && entered?.laps?.length === spans.length - 1) {
    const again = yield* searchBeam(input, { families, method, groups, fixedLaps: entered.laps, unitWeight });
    runs += again.runs ?? 0;
    if (again.status === 'COMPUTED') options.push(...again.options.map((o) => ({ ...o, source: 'ENTERED_LAPS' })));
    else if (again.closest && !(closest?.maxRatio <= again.closest.maxRatio)) closest = again.closest;
  }
  const all = usable.flatMap((f) => f.sections);
  const mine = entered?.sections?.map((q) => (q?.section ? q.section.status === 'COMPUTED' && { ...q, area: grossProperties(q.section).A } : all.find((s) => s.id === q))) ?? [];
  if (mine.length === spans.length && mine.every(Boolean)) {
    const laps = lapped ? (fixedLaps ?? entered.laps).map(({ left, right }, i) => ({ support: i + 1, left, right })) : [];
    const areas = mine.map((q) => q.area);
    const weight = arrangementWeight(spans, laps, areas, unitWeight, [input.beam.overhangLeft ?? 0, input.beam.overhangRight ?? 0]);
    if (!options.some((o) => o.weight <= weight + 1e-6)) {
      const beam = { ...base.beam, ...(lapped && { laps }), ...(base.beam.selfWeight && { selfWeight: { area: areas, unitWeight } }) };
      const out = outcome(checkBeam({ ...base, beam, members: mine.map((q) => ({ section: q.section })) }), method, spans.length);
      runs += 1;
      const own = { family: 'ENTERED', source: 'ENTERED', sections: mine.map((q) => q.id), laps, weight, maxRatio: out.worst?.ratio, governing: out.worst };
      if (out.ok) options.push(own);
      else if (!out.blocked && !out.reason && out.worst && !(closest?.maxRatio <= own.maxRatio)) closest = own;
    }
  }
  options.sort((a, b) => a.weight - b.weight);
  return options.length ? { status: 'COMPUTED', selected: options[0], options, runs } : { ...fail('NO_SOLUTION', blocked ?? 'no arrangement of the candidate sections passes every check'), closest, runs };
}

/** Runs the search to the end without pausing. */
export function searchBeamNow(input, options) {
  const search = searchBeam(input, options);
  let step = search.next();
  while (!step.done) step = search.next();
  return step.value;
}
