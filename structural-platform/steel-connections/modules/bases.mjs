/** Exposed column bases (Design Guide 1, 3rd edition) and cast-in anchor groups (ACI 318-19 Chapter 17). */
import { context, given, limit, step } from '../engine/core.mjs'
import * as A from '../engine/anchors.mjs'
import * as W from '../engine/welds.mjs'
import * as P from '../engine/plates.mjs'
import * as F from './base.mjs'
import * as Cage from './pedestal.mjs'
import { cageDetails } from './cage-details.mjs'
const { num, zero, pick, tick, show, fit } = F

const rodFields = (hook = false, hef = 450) => [pick('rod.d', 'Đường kính neo', 'Rod diameter', 24, A.ROD_DIAMETERS.map(d => [d, `M${d}`, `M${d}`])), F.libraryPick('rod.grade', 'Cấp thép neo', 'Rod grade', 'F1554_36', () => Object.entries(A.RODS).map(([k, r]) => { const name = r.name.replace(/^ASTM /, '').replace('Gr.', 'Gr. '); return [k, name, name] })), tick('rod.ductile', 'Thép neo dẻo (giãn dài ≥ 14 %, thắt tiết diện ≥ 30 %)', 'Ductile steel element (elongation ≥ 14 %, reduction of area ≥ 30 %)', true, { show: f => f.rod.grade !== '8.8' }), tick('rod.torqued', 'Neo được xiết căng', 'Torqued anchors', false), pick('rod.threads', 'Ren trong mặt cắt', 'Threads in the shear plane', 'N', [['N', 'Có (N)', 'Yes (N)'], ['X', 'Không (X)', 'No (X)']]), num('rod.hef', 'Chiều sâu chôn hiệu quả h_{ef}', 'Effective embedment h_{ef}', hef),
  hook ? num('rod.eh', 'Móc: từ mặt trong thân neo đến mũi móc e_{h}', 'Hook: inner face of the shaft to the tip e_{h}', 90) : zero('rod.plate', 'Bản neo vuông, cạnh (0: đai ốc lục giác)', 'Square anchor plate, side (0: hexagon nut)'), ...(hook ? [] : [tick('rod.welded', 'Neo (hoặc vòng đệm của neo) hàn vào bản thép', 'Anchors (or their washers) welded to the plate', false, { show: f => !f.lug && f.shear !== 'FRICTION' })])]
const factorField = num('factor', "Hệ số đưa nội lực ASD về mức LRFD cho phần bê tông (ACI 318)", 'Factor raising ASD forces to strength level for concrete (ACI 318)', 1.5, { show: f => f.method === 'ASD' })
/** caged: the pedestal has its own section of bars and ties, and a choice of how cracking is decided. */
const concrete = (v, caged = false) => [num('conc.fc', "f'_{c} (MPa)", "f'_{c} (MPa)", 25), num('conc.N', 'Bệ móng: chiều dài theo phương uốn', 'Pedestal length in the bending direction', v?.N ?? 1000), num('conc.B', 'Bệ móng: chiều rộng', 'Pedestal width', v?.B ?? 1000), num('conc.h', 'Bệ móng: chiều cao h_{a}', 'Pedestal depth h_{a}', 900), zero('conc.grout', 'Lớp vữa rót dưới bản đế', 'Grout thickness', 40), caged ? Cage.stateField : tick('conc.cracked', 'Bê tông có nứt ở tải trọng sử dụng', 'Concrete cracked at service load', true), zero('conc.As', 'Cốt thép neo chịu kéo thay cho chóp bê tông A_{s} (mm², 0: không có)', 'Anchor reinforcement replacing the breakout cone A_{s} (mm², 0: none)', 0, caged ? { show: f => !f.cage.on } : {}), num('conc.fy', 'Cốt thép neo f_{y} (MPa)', 'Anchor reinforcement f_{y} (MPa)', 420, { show: f => f.conc.As > 0 && !(caged && f.cage.on) })]

/** ACI checks run at strength level; their results join the AISC checks. */
function strengthLevel(ctx, factor) { const aci = context({ edition: ctx.edition }); return { aci, k: ctx.lrfd ? 1 : factor, join: () => { ctx.checks.push(...aci.checks); for (const n of aci.notes) ctx.note(...n); if (!ctx.lrfd) ctx.note(`ACI 318 không có phương pháp ASD: nội lực ASD được nhân ${factor} rồi so với φR_{n} của ACI 318. Người thiết kế xác nhận hệ số này theo tổ hợp thực tế.`.replace(/(\d)\.(\d)/, '$1,$2'), `ACI 318 has no ASD method: ASD forces are multiplied by ${factor} and compared with φR_{n} of ACI 318. The designer confirms this factor for the actual combinations.`) } } }
const raised = (sym, value, k) => (k === 1 ? [] : [step(`${sym}_{u}`, `k·${sym}`, '[k] · [v]', { k, v: value }, k * value, 'kN', '')])
const ratioOf = (aci, id) => Math.max(0, ...aci.checks.filter(c => c.id === id).map(c => c.ratio))

/**
 * The group, or the worst separate part of it at or beyond the critical spacing (Table 17.5.1.3.1). Each row along x is taken with
 * its own tension and edges: the tension falls linearly from Tmax at edge x.a and adds up to T.
 */
export function worstPart({ x, y, T, Tmax, e, critical }, strength) {
  const p = A.separate(x, y, critical); const near = p.ny > 1 ? 1 : y.n
  if (p.nx === 1) return { parts: p.parts, demand: T / p.ny, q: strength(p.x, p.y, e) }
  const drop = 2 * (Tmax - T / (x.n * y.n)) / (x.n - 1)
  return Array.from({ length: x.n }, (_, j) => ({ parts: p.parts, demand: near * (Tmax - j * drop), q: strength({ a: x.a + j * x.s, n: 1, s: 0, b: x.b + (x.n - 1 - j) * x.s }, p.y, 0) })).reduce((a, b) => (b.demand / b.q.Rn > a.demand / a.q.Rn ? b : a))
}
function checkPart(aci, id, lead, { parts, demand, q }) {
  aci.check(id, 'anchor', q, demand, parts === 1 ? lead : [...lead, given('N_{ua}', demand, 'kN', 'ACI 318-19 Table 17.5.1.3.1', ['khoảng cách neo không nhỏ hơn khoảng cách tới hạn: phần tách riêng bất lợi nhất, với lực kéo của chính nó', 'spacing not below the critical one: the worst separate part, with its own tension'])]); return q
}
const groupTension = (aci, id, o, strength) => checkPart(aci, id, o.lead, worstPart(o, strength))
/**
 * Tension limit states of a group. T = total tension, Tmax = largest rod, in N at strength level. state: lines that show whether the
 * concrete is cracked. cage: bars of the pedestal as anchor reinforcement and the φ of breakout with them.
 */
function anchorTension(aci, { r, x, y, hef, conc, T, Tmax, e, lead, eh, rows, phi, state = [], cage = null }) {
  const g = 'anchor'; const ids = ['aciSteel', 'breakout', 'pullout', 'blowout', 'blowoutSide', 'rebar']
  aci.check('aciSteel', g, A.steelTension(r, undefined, phi), Tmax, lead)
  const fy = Math.min(conc.fy, 550)
  if (conc.As > 0) aci.check('rebar', g, limit(['Cốt thép neo chịu kéo', 'Anchor reinforcement in tension'], conc.As * fy, 0.75, 'kN', 'ACI 318-19 17.5.2.1, 17.5.3', [step('N_{n}', 'A_{s}·min(f_{y}; 550)', '[A] · min([f] ; 550)', { A: conc.As, f: conc.fy }, conc.As * fy, 'kN', 'ACI 318-19 17.5.2.1, Table 20.2.2.4(a)')]), T, lead)
  else {
    const strength = (p, q, ec) => A.breakoutTension({ x: p, y: q, hef, fc: conc.fc, cracked: conc.cracked, e: ec, hooked: eh > 0, phi: cage?.phi })
    const part = worstPart({ x, y, T, Tmax, e, critical: 3 * hef }, strength); const open = part.q.phi * part.q.Rn / part.demand; const bars = cage?.served ? cage.state.phi * cage.state.Rn / T : 0
    // 17.5.2.1: the bars may be used instead of the concrete breakout strength; the two are not added.
    cage?.trace('tension', { T, concrete: part.q.phi * part.q.Rn, demand: part.demand, parts: part.parts, used: bars > open })
    if (bars > open) { aci.check('rebar', g, cage.state, T, [...lead, given('φN_{cbg}', part.q.phi * part.q.Rn, 'kN', 'ACI 318-19 17.6.2', ['chóp bê tông, chỉ để so sánh: thép dọc cho tỉ số nhỏ hơn', 'concrete breakout, for comparison only: the bars give the lower ratio'])]); cage.told() } else checkPart(aci, 'breakout', [...lead, ...state], part)
  }
  if (conc.As > 0) aci.note('Cốt thép neo phải được neo đủ chiều dài theo Chương 25 ở cả hai phía mặt vỡ (ACI 318-19 17.5.2.1(a)). Phần thuyết minh R17.5.2.1(a) coi là hữu hiệu các thanh cách tâm neo không quá 0,5h_{ef}; nghiên cứu làm căn cứ dùng thanh đến No. 5 (16 mm).', 'Anchor reinforcement must be developed to Chapter 25 on both sides of the breakout surface (ACI 318-19 17.5.2.1(a)). Commentary R17.5.2.1(a) counts bars within 0.5h_{ef} of the anchor centreline as effective; the research behind it used bars up to No. 5 (16 mm).')
  aci.check('pullout', g, A.pullout({ r, fc: conc.fc, cracked: conc.cracked, eh }), Tmax, [...lead, ...state])
  if (!eh) {
    const cx = Math.min(x.a, x.b); const cy = Math.min(y.a, y.b)
    const q = A.blowout({ r, fc: conc.fc, hef, ca1: cx, n: y.n, s: y.s, ca2: cy }); if (q) aci.check('blowout', g, q, q.one ? Tmax : Math.min(T, y.n * Tmax), lead)
    const w = A.blowout({ r, fc: conc.fc, hef, ca1: cy, n: rows ?? x.n, s: x.s, ca2: cx }, ['Bê tông vỡ mặt bên theo phương ngang', 'Side-face blowout, transverse edge']); if (w) aci.check('blowoutSide', g, w, w.one ? Tmax : Math.min(T, (rows ?? x.n) * Tmax), lead)
  }
  return () => Math.max(...ids.map(id => ratioOf(aci, id)))
}
/** Strength of a whole group in pryout: its separate parts below the critical spacing, each as strong as the weakest one. */
function wholeGroup(x, y, critical, strength) { const p = A.separate(x, y, critical); return p.parts * strength(p.x, p.y).Rn }
/**
 * Shear limit states. x along the force, its edge a ahead of it. Load cases of R17.7.2.1 and Fig. R17.7.2.1b:
 * s ≥ c_a1,1: V/n_r on the near row and V on the far row (Cases 1 and 2); s < c_a1,1: V on the near row (Case 3).
 * welded: anchors welded to the attachment, only the far row with the whole V (17.7.2.1.4). The steel strength follows the
 * same surfaces (17.7.1.1): one row, or every anchor where welded with s < 0.6c_a1,1. The same cases are used for the
 * lines along a side edge, where the code gives no cases of its own.
 */
function anchorShear(aci, { r, x, y, hef, conc, V, lead, post = null, steel, le, kcp, phi, hooked = false, welded = false, pry = null, state = [], cage = null }) {
  const g = 'anchor'; const rows = x.n > 1; const all = !rows || (welded && x.s < 0.6 * x.a); const nv = all ? x.n * y.n : y.n
  aci.check('aciShear', g, steel ?? A.steelShear(r, conc.grout > 0, undefined, phi), V / nv, [...lead, step('V_{u,i}', all ? 'V_{u}/n' : 'V_{u}/n_{y}', '[V] / [n]', { V, n: nv }, V / nv, 'kN', rows ? 'ACI 318-19 17.7.1.1, R17.7.2.1' : '')])
  const base = { ha: conc.h, r, hef, fc: conc.fc, cracked: conc.cracked, le, ...(cage && { phi: cage.phiV, edgeBar: cage.edgeBar }) }
  // edges: the edge ahead of the shear, or both side edges, of which the worse one is kept (17.7.2.1(d)).
  const lines = (q, edges, across, parallel, [near, far], [nearLabel, farLabel]) => {
    const one = (id, label, trials) => {
      const worst = trials.map(t => { const cut = A.separate({ n: 1 }, across, 3 * t.ca1); return { ...t, cut, b: A.breakoutShear({ ...base, ca1: t.ca1, y: cut.y, parallel }, label) } }).reduce((m, t) => (t.D / t.cut.ny / t.b.Rn > m.D / m.cut.ny / m.b.Rn ? t : m))
      const { ca1, D, more, cut, b } = worst; const plain = cage?.ties(ca1, parallel, across.n); const all = cage?.ties(ca1, parallel, across.n, true) ?? null; const rc = D / cut.ny / (b.phi * b.Rn); const by = t => (t && !t.none ? D * t.raise / (t.phi * t.Rn) : Infinity)
      // The top legs are called on only where neither the concrete nor the ties alone are enough: the same bars also work in tension and bending.
      const legs = Boolean(all?.topLegs) && Math.min(rc, by(plain)) > 1 && by(all) < Math.min(rc, by(plain)); const ties = legs ? all : plain
      // 17.5.2.1(b): the ties may be used instead of the concrete; the two are not added. A cage is centred, so both side edges are alike.
      const used = by(ties) < rc; cage?.trace(id, { label, ca1, D, parts: cut.ny, concrete: b.phi * b.Rn * cut.ny, used, ties, all, legs })
      if (ties?.none) cage.untied(ties.none, label, all)
      else if (used) { if (legs) cage.legsUsed(by(ties)); cage.tiesUsed(); aci.check(id.replace('Breakout', 'Ties'), g, limit([`${legs ? 'Đai và chân L' : 'Đai'} chịu cắt thay ${label[0].charAt(0).toLowerCase()}${label[0].slice(1)}`, `${legs ? 'Ties and top legs' : 'Ties'} in place of ${label[1].charAt(0).toLowerCase()}${label[1].slice(1)}`], ties.Rn, ties.phi, 'kN', 'ACI 318-19 17.5.2.1(b), 17.5.3', ties.steps), D * ties.raise, [...lead, ...more, ...ties.demand(D), given('φV_{cbg}', b.phi * b.Rn * cut.ny, 'kN', 'ACI 318-19 17.7.2', ['bê tông vỡ do cắt, chỉ để so sánh: đai cho tỉ số nhỏ hơn', 'concrete breakout, for comparison only: the ties give the lower ratio'])]); return }
      aci.check(id, g, b, D / cut.ny, [...lead, ...(id === 'shearBreakout' ? state : []), ...more, ...(cut.ny > 1 ? [step('V_{ua}', 'V_{u,1}/n', '[V] / [n]', { V: D, n: cut.ny }, D / cut.ny, 'kN', 'ACI 318-19 Table 17.5.1.3.1')] : [])])
    }
    if (!welded || q.n === 1) one(near, nearLabel, edges.map(c => { const merged = q.n > 1 && q.s < c; return { ca1: c, D: merged ? V : V / q.n, more: q.n === 1 ? [] : [merged ? given('V_{u,1}', V, 'kN', 'ACI 318-19 Fig. R17.7.2.1b', ['s < c_{a1,1}, trường hợp 3: toàn bộ V', 's < c_{a1,1}, Case 3: the whole V']) : step('V_{u,1}', 'V_{u}/n_{r}', '[V] / [n]', { V, n: q.n }, V / q.n, 'kN', 'ACI 318-19 Fig. R17.7.2.1b')] } }))
    if (q.n > 1) one(far, farLabel, edges.map(c => ({ ca1: c + (q.n - 1) * q.s, D: V, more: [given('V_{u,1}', V, 'kN', welded ? 'ACI 318-19 17.7.2.1.4' : 'ACI 318-19 Fig. R17.7.2.1b', ['hàng xa mép chịu toàn bộ V', 'the far row takes the whole V'])] })))
  }
  lines(x, [x.a], y, false, ['shearBreakout', 'shearBreakoutBack'], [['Bê tông vỡ do cắt, hàng neo sát mép', 'Concrete breakout in shear, row next to the edge'], ['Bê tông vỡ do cắt, hàng neo xa mép', 'Concrete breakout in shear, far row']])
  lines(y, [...new Set([y.a, y.b])], x, true, ['shearBreakoutSide', 'shearBreakoutSideBack'], [['Bê tông vỡ do cắt song song mép bên', 'Concrete breakout, shear parallel to the side edge'], ['Bê tông vỡ do cắt song song mép bên, dãy neo xa mép', 'Concrete breakout, shear parallel to the side edge, far line']])
  aci.check('pryout', g, pry ?? A.pryout(wholeGroup(x, y, 3 * hef, (p, q) => A.breakoutTension({ x: p, y: q, hef, fc: conc.fc, cracked: conc.cracked, post, hooked })), hef, undefined, kcp, x.n * y.n), V, lead)
  return () => Math.max(...['aciShear', 'shearBreakout', 'shearBreakoutBack', 'shearBreakoutSide', 'shearBreakoutSideBack', 'shearTies', 'shearTiesBack', 'shearTiesSide', 'shearTiesSideBack', 'pryout'].map(id => ratioOf(aci, id)))
}

/** Concrete of the Chapter 17 checks of cast-in anchors: f'_c not above 10 000 psi (17.3.1). */
const castIn = conc => ({ ...conc, fc: Math.min(conc.fc, A.CAST_FC) })
/** Phi of anchor steel, Table 17.5.3(a). Grade 8.8 has an elongation of 12 %, below the 14 % of a ductile element. */
const steelPhi = rod => (rod.ductile === false || rod.grade === '8.8' ? [0.65, 0.6] : [0.75, 0.65])
/** Table 17.9.2(a) for cast-in anchors, and the conditions of Chapter 17 that the input cannot show. */
function castRules(ctx, { rod, conc, spacing, edge, label, fcAbove = conc.fc > A.CAST_FC }) {
  const k = rod.torqued ? 6 : 4
  ctx.rule('fcMin', ["f'_{c} ≥ 17 MPa", "f'_{c} ≥ 17 MPa"], conc.fc, 17, 'min', 'ACI 318-19 19.2.1.1', 'MPa')
  ctx.rule(label, [`Khoảng cách neo ≥ ${k}d_{a}`, `Anchor spacing ≥ ${k}d_{a}`], spacing, k * rod.d, 'min', 'ACI 318-19 Table 17.9.2(a)')
  if (rod.torqued) ctx.rule('anchorEdge', ['Neo xiết căng: khoảng cách mép bê tông ≥ 6d_{a}', 'Torqued anchors: concrete edge distance ≥ 6d_{a}'], edge, 6 * rod.d, 'min', 'ACI 318-19 Table 17.9.2(a)')
  else ctx.note('Neo không xiết căng: khoảng cách neo ≥ 4d_{a}, khoảng cách mép không nhỏ hơn lớp bê tông bảo vệ theo ACI 318-19 20.5.1.3 (Table 17.9.2(a)). Neo xiết căng cần 6d_{a} cho cả hai.', 'Anchors not torqued: spacing ≥ 4d_{a} and an edge distance not less than the cover of ACI 318-19 20.5.1.3 (Table 17.9.2(a)). Torqued anchors need 6d_{a} for both.')
  if (fcAbove) ctx.note("f'_{c} lấy bằng 68,9 MPa (10 000 psi) trong các kiểm tra neo (ACI 318-19 17.3.1).", "f'_{c} is taken as 68.9 MPa (10 000 psi) in the anchor checks (ACI 318-19 17.3.1).")
  ctx.note(steelPhi(rod)[0] === 0.75 ? 'Thép neo coi là dẻo: φ = 0,75 khi kéo và 0,65 khi cắt. Chứng chỉ thép phải cho độ giãn dài ít nhất 14 % và độ thắt tiết diện ít nhất 30 % (ACI 318-19 2.3, Table 17.5.3(a)).' : 'Thép neo coi là không dẻo: φ = 0,65 khi kéo và 0,60 khi cắt (ACI 318-19 Table 17.5.3(a)). Cấp 8.8 có độ giãn dài nhỏ nhất 12 %, dưới mức 14 % của thép dẻo.', steelPhi(rod)[0] === 0.75 ? 'Anchor steel is taken as ductile: φ = 0.75 in tension and 0.65 in shear. The certificate must show an elongation of at least 14 % and a reduction of area of at least 30 % (ACI 318-19 2.3, Table 17.5.3(a)).' : 'Anchor steel is taken as not ductile: φ = 0.65 in tension and 0.60 in shear (ACI 318-19 Table 17.5.3(a)). Grade 8.8 has a minimum elongation of 12 %, below the 14 % of a ductile element.')
  ctx.note('Điều kiện áp dụng ACI 318-19 Chương 17: bê tông thường (λ_{a} = 1); lực cắt đi qua trọng tâm nhóm neo, không xoắn; mỗi neo có đai ốc hoặc bản neo riêng, không dùng chung một bản thép ở đầu chôn (17.1.5), hình dạng đầu neo hoặc móc đã được chứng minh đạt 1,4N_{p} trong bê tông không nứt (17.1.2); không có tải mỏi chu kỳ lớn hoặc va đập (17.1.4); không có neo khác ở gần hơn 3h_{ef} khi kéo hoặc 3c_{a1} khi cắt (17.2.1.1).', 'Conditions of ACI 318-19 Chapter 17: normalweight concrete (λ_{a} = 1); the shear passes through the centroid of the group, without torsion; each anchor has its own nut or plate, not one steel plate shared at the embedded end (17.1.5), and a head or hook geometry shown to reach 1.4N_{p} in uncracked concrete (17.1.2); no high-cycle fatigue or impact (17.1.4); no other anchors closer than 3h_{ef} in tension or 3c_{a1} in shear (17.2.1.1).')
}
/** How shear was shared between the rows. */
const shearNote = (ctx, welded) => ctx.note(welded ? 'Lực cắt: các neo coi như hàn vào bản thép, hàng xa mép chịu toàn bộ V khi kiểm tra bê tông vỡ (ACI 318-19 17.7.2.1.4). Coi vòng đệm hàn vào bản đế tương đương neo hàn vào bản là giả thiết của người thiết kế.' : 'Lực cắt: các neo không hàn vào bản thép. Khi s < c_{a1,1} hàng sát mép chịu toàn bộ V; khi s ≥ c_{a1,1} xét cả V/n_{r} trên hàng sát mép và V trên hàng xa mép (ACI 318-19 R17.7.2.1, Fig. R17.7.2.1b). Thép neo kiểm tra với một hàng vuông góc với V chịu toàn bộ V để phù hợp với mặt vỡ (17.7.1.1). Khi kiểm tra bê tông vỡ ở hai mép bên, cách chia V này được áp dụng tương tự cho các dãy neo song song mép, vì tiêu chuẩn không nêu riêng; thép neo không kiểm tra lại theo cách chia đó.', welded ? 'Shear: the anchors count as welded to the plate, and the far row takes the whole V in concrete breakout (ACI 318-19 17.7.2.1.4). Treating washers welded to the base plate as anchors welded to it is an assumption of the designer.' : 'Shear: the anchors are not welded to the plate. Where s < c_{a1,1} the near row takes the whole V; where s ≥ c_{a1,1} both V/n_{r} on the near row and V on the far row are checked (ACI 318-19 R17.7.2.1, Fig. R17.7.2.1b). The anchor steel is checked with one row across V taking the whole V, consistent with the breakout surface (17.7.1.1). For concrete breakout at the two side edges the same sharing is applied by analogy to the lines along the edge, as the code gives no rule; the anchor steel is not checked again for that sharing.')

/** Bearing length and rod tension. C = axial compression (tension negative), M ≥ 0. */
export function baseForces(ctx, { N, B, f, fc, ratio }, C, M) {
  const pn = Math.min(0.85 * fc * ratio, 1.7 * fc); const fp = ctx.available(pn, 0.65); const q = fp * B; const L = f + N / 2
  const steps = [step('√(A_{2}/A_{1})', '', '[r]', { r: ratio }, ratio, '', 'AISC 360-10 J8'), step('f_{p,max}', ctx.lrfd ? "0.65·0.85f'_{c}√(A_{2}/A_{1})" : "0.85f'_{c}√(A_{2}/A_{1})/2.31", ctx.lrfd ? '0.65 · min(0.85 · [fc] · [r] ; 1.7 · [fc])' : 'min(0.85 · [fc] · [r] ; 1.7 · [fc]) / 2.31', { fc, r: ratio }, fp, 'MPa', 'Eq. J8-2, DG1 4-3')]
  const small = C > 0 && M / C <= N / 2 - C / (2 * q)
  if (C > 0 && (small || C >= q * N)) {
    const e = Math.min(M / C, N / 2 * 0.999); const Y = N - 2 * e
    steps.push(step('e', 'M/P', '[M] / [P]', { M, P: C }, M / C, 'mm', 'DG1 Eq. 4-39'), step('Y', 'N − 2e', '[N] − 2 · [e]', { N, e }, Y, 'mm', 'DG1 Eq. 4-42'), step('f_{p}', 'P/(BY)', '[P] / ([B] · [Y])', { P: C, B, Y }, C / (B * Y), 'MPa', 'DG1 Eq. 4-44'))
    return { kind: 'LOW', Y, fp: C / (B * Y), fpmax: fp, pn, T: [0, 0], steps, q }
  }
  const drive = M + C * f // moment about the tension rods
  if (drive <= 0) { const T1 = -C / 2 + M / (2 * f); const T2 = -C / 2 - M / (2 * f); return { kind: 'UPLIFT', Y: 0, fp: 0, fpmax: fp, pn, T: [T1, Math.max(0, T2)], steps: [step('T', 'P/2 + M/(2f)', '[P] / 2 + [M] / (2 · [f])', { P: -C, M, f }, T1, 'kN', 'DG1 Eq. 4-67')], q } }
  const use = 2 * drive / (q * L * L)
  if (use > 1) return { kind: 'NONE', use, steps, q, L, drive, fpmax: fp, pn }
  const Y = L - Math.sqrt(L * L - 2 * drive / q); const T = Math.max(0, q * Y - C)
  steps.push(step('q_{max}', 'f_{p,max}B', '[f] · [B]', { f: fp, B }, q, 'N/mm', 'DG1 Eq. 4-37'), step('Y', '(f + N/2) − √((f + N/2)^{2} − 2(M + Pf)/q_{max})', '([f] + [N] / 2) − √(([f] + [N] / 2)^{2} − 2 · ([M] + [P] · [f]) / [q])', { f, N, M, P: C, q }, Y, 'mm', 'DG1 Eq. 4-58'), step('T', 'q_{max}Y − P', 'max(0 ; [q] · [Y] − [P])', { q, Y, P: C }, T, 'kN', 'DG1 Eq. 4-55'))
  return { kind: 'HIGH', Y, fp, fpmax: fp, pn, T: [T, 0], steps, q, use }
}

/**
 * Rods of a base. A simple base of an I or H column has two lines, one on each side of the web, with 2, 3 or 4 rows along N at pitch p,
 * all between the flanges; the other bases have two rows of `nb` rods at ±f. m: rows along N, nb: rods per row, s: spacing across.
 */
export function rodGrid({ column: c, plate: p }) {
  const between = Boolean(p.bolts) && c.shape !== 'HSS'; const m = between ? p.bolts / 2 : 2; const nb = between ? 2 : p.rods; const s = between ? p.g : p.s; const f = between ? (m - 1) * p.p / 2 : p.N / 2 - p.edge; const pitch = between ? p.p : 2 * f
  const ys = Array.from({ length: nb }, (_, k) => (k - (nb - 1) / 2) * s); const xs = Array.from({ length: m }, (_, k) => -f + k * pitch)
  return { between, m, nb, s, f, pitch, n: m * nb, xs, ys, rods: xs.flatMap(x => ys.map(y => [x, y])) }
}
/** Bolts of a simple base that fit between the flanges of a column: the largest of M24, M20 and M16 with its gauge and pitch, or null. */
export function boltsInside(c, p) {
  for (const d of [24, 20, 16]) {
    const corner = A.FLATS[d] / Math.sqrt(3); const up = v => Math.ceil(v / 5) * 5; const down = v => Math.floor(v / 5) * 5
    const g = [up(Math.max(4 * d, c.tw + 2 * p.w + 2 * corner)), down(c.bf - 2 * corner)]; const q = [up(4 * d), down(c.d - 2 * c.tf - 2 * p.wf - 2 * corner)]
    if (g[0] <= g[1] && q[0] <= q[1]) return { d, g: Math.min(g[1], Math.max(g[0], 120)), p: Math.min(q[1], Math.max(q[0], 100)) }
  }
  return null
}
const tiesOf = new WeakMap(); const barsOf = new WeakMap() // the same for every load case of an input
/** Pedestal reinforcement for the anchor checks: what the bars replace, the φ and ψ they give, and the notes that say so. */
function cageOf(ctx, i, grid) {
  if (!i.cage?.on) return null
  if (!barsOf.has(i)) barsOf.set(i, Cage.anchorBars(i, grid.rods)); const b = barsOf.get(i); const ties = Cage.topTies(i).ok && Cage.tiesCross(i, grid.rods)
  const edgeBar = i.cage.dt >= 12.7 && ties
  if (b.supplementary || ties) ctx.note(`φ của bê tông vỡ chóp lấy theo cột có cốt thép bổ sung trong Table 17.5.3(b): ${b.supplementary ? 'kéo 0,75 vì mỗi neo có thép dọc cắt qua mặt vỡ trong phạm vi 0,5h_{ef}' : 'kéo 0,70'}; ${ties ? 'cắt 0,75 vì đỉnh bệ có đủ đai cắt qua mặt vỡ' : 'cắt 0,70'}. Tuột neo, bật ngược và vỡ mặt bên vẫn dùng 0,70.`, `φ of concrete breakout follows Table 17.5.3(b) with supplementary reinforcement: ${b.supplementary ? 'tension 0.75, as every anchor has a longitudinal bar across the breakout surface within 0.5h_{ef}' : 'tension 0.70'}; ${ties ? 'shear 0.75, as the pedestal top has the required ties across the breakout surface' : 'shear 0.70'}. Pullout, pryout and side-face blowout keep 0.70.`)
  if (edgeBar) ctx.note('Trong bê tông nứt dùng ψ_{c,V} = 1,2 nhờ đai từ 12,7 mm giữa neo và mép (ACI 318-19 Table 17.7.2.5.1).', 'In cracked concrete ψ_{c,V} = 1.2 is used, thanks to ties of 12.7 mm or more between anchor and edge (ACI 318-19 Table 17.7.2.5.1).')
  const tieOf = (ca1, side, n, legs = false) => { if (legs && i.cage.end !== 'PAIR') return null; const key = `${side} ${ca1} ${n} ${legs}`; const kept = tiesOf.get(i) ?? new Map(); tiesOf.set(i, kept); if (!kept.has(key)) kept.set(key, Cage.tieAnchors(i, grid, ca1, side, side ? n : undefined, legs)); return kept.get(key) }
  const untied = (why, [vi, en], all) => { const L = all?.legged; const late = L && !all.topLegs; const out = !late ? null : L.d.z > 127 ? ['nằm sâu hơn 127 mm', 'lie deeper than 127 mm'] : !L.pairs.some(k => k.some(q => q.off <= all.near + 1e-9)) ? ['cách neo quá min(0,5c_{a1}; 0,3c_{a2})', 'are farther from the anchors than min(0.5c_{a1}; 0.3c_{a2})'] : L.pairs.some(k => k.some(q => q.ok)) ? ['chỉ có ở một phần các neo', 'serve only some of the anchors'] : ['không đủ chiều dài neo ở hai phía mặt vỡ, thiếu lớp bảo vệ ở góc hoặc trùng bu lông', 'lack development on the two sides of the surface, cover at the corner, or clearance from the bolts']; const [moreVi, moreEn] = out ? [` Chân L cũng không thay được bê tông vì ${out[0]}.`, ` The top legs cannot replace it either, as they ${out[1]}.`] : ['', '']; ctx.note(`${vi}: đai không được tính thay bê tông vì ${why === 'reach' ? 'có neo không có nhánh đai nào cách tâm neo trong phạm vi min(0,5c_{a1}; 0,3c_{a2})' : 'các nhánh đai gần neo không đủ l_{dh} ở hai phía mặt vỡ, hoặc móc đai thiếu lớp bảo vệ'} (ACI 318-19 17.5.2.1(b)).${moreVi} Bê tông vỡ do cắt vẫn phải đạt.`, `${en}: the ties do not count in place of the concrete because ${why === 'reach' ? 'some anchor has no tie leg within min(0.5c_{a1}; 0.3c_{a2})' : 'the legs near the anchors lack l_{dh} on both sides of the breakout surface, or their hooks lack cover'} (ACI 318-19 17.5.2.1(b)).${moreEn} Concrete breakout in shear still has to pass.`) }
  const tiesUsed = () => ctx.note('Các kiểm tra "Đai chịu cắt thay bê tông vỡ": đai làm cốt thép neo chịu cắt (ACI 318-19 17.5.2.1(b), Fig. R17.5.2.1b(ii)). Chỉ tính các nhánh đai song song với lực đẩy vỡ, trong 127 mm từ đỉnh bệ, cách tâm neo không quá min(0,5c_{a1}; 0,3c_{a2}) và neo đủ l_{dh} ở cả hai phía mặt vỡ. Các nhánh này chịu toàn bộ lực cắt thay cho bê tông, hai khả năng không cộng với nhau. Vì đai nằm thấp hơn lực cắt nên lực trong đai lớn hơn V (R17.5.2.1): T_{r} = V(1 + e_{s}/z) theo cân bằng mô men; cánh tay đòn z = 0,85·min(2h_{ef}; 2c_{a1}) là giả thiết của mô hình vì ACI không cho giá trị. Ở mép bên, đai chịu toàn bộ V dù lực chạy song song với mép. Đai móc phải ôm thép dọc ở cả hai đầu.', 'The checks "Ties in place of concrete breakout": ties as anchor reinforcement in shear (ACI 318-19 17.5.2.1(b), Fig. R17.5.2.1b(ii)). Only the legs along the breakout force count that lie within 127 mm of the pedestal top, not more than min(0.5c_{a1}; 0.3c_{a2}) from an anchor and developed over l_{dh} on both sides of the breakout surface. They take the whole shear in place of the concrete; the two strengths are not added. The ties lie below the shear, so their force is larger than V (R17.5.2.1): T_{r} = V(1 + e_{s}/z) from moment equilibrium; the lever arm z = 0.85·min(2h_{ef}; 2c_{a1}) is an assumption of the model, as ACI gives no value. At a side edge the ties take the whole V although it runs along the edge. Crossties have to engage a longitudinal bar at both ends.')
  if (Cage.crosstieMeetsLeg(i, grid.rods)) ctx.note('Có lớp đai móc nằm cùng độ sâu với chân L cắt ngang nó: đổi độ sâu chân L hoặc bước đai ở đỉnh bệ.', 'A layer of crossties lies at the depth of a top leg that crosses it: change the depth of the legs or the spacing of the top ties.')
  let legged = null; const legsUsed = u => { legged = Math.max(legged ?? 0, u); ctx.note(`Chân L ở đỉnh bệ được tính cùng với đai khi chịu cắt thay bê tông, vì bê tông và riêng đai đều không đủ. Cùng thanh đó còn chịu kéo và uốn: các tỉ số được cộng tuyến tính tại đầu neo (giả thiết thiên về an toàn).${i.cage.db > 19.1 ? ' ACI 318-19 R17.5.2.1(b) không khuyến nghị cốt thép neo chịu cắt lớn hơn No. 6 (19 mm).' : ''}`, `The top legs count together with the ties in shear in place of the concrete, as neither the concrete nor the ties alone are enough. The same bars also work in tension and bending: the ratios are added linearly at the anchor heads (an assumption on the safe side).${i.cage.db > 19.1 ? ' ACI 318-19 R17.5.2.1(b) does not recommend anchor reinforcement larger than No. 6 (19 mm) in shear.' : ''}`) }
  if (i.cage.end === 'PAIR') {
    const force = n => Number((1.25 * i.cage.fy * Math.PI * i.cage.db ** 2 / 4 / 1000).toFixed(1)).toLocaleString(n); const U = Cage.legLayout(i, grid.rods); const dirs = [U.N, U.B].filter(Boolean)
    if (i.cage.join === 'WELD') ctx.note(`Điều kiện thi công: mối hàn hai chân L phải truyền được ít nhất 1,25f_{y} của thanh, tức ${force('vi-VN')} kN mỗi thanh (ACI 318-19 25.5.7.1), theo quy trình hàn AWS D1.4 và có chứng chỉ thành phần hóa học của thép (26.6.4.2(a)). Phần mềm không tính mối hàn này.`, `Condition for construction: the weld of the two top legs has to carry at least 1.25f_{y} of the bar, ${force('en-US')} kN per bar (ACI 318-19 25.5.7.1), to a welding procedure of AWS D1.4 and with the chemical analysis of the bar steel (26.6.4.2(a)). This software does not check that weld.`)
    else if (i.cage.join === 'TACK') ctx.note('Hàn đính không được tính là mối nối: mỗi thanh L tự neo. ACI 318-19 26.6.4.2(b) không cho hàn đính các thanh giao nhau để lắp dựng, trừ khi kỹ sư thiết kế cho phép.', 'A tack weld does not count as a splice: each L is developed on its own. ACI 318-19 26.6.4.2(b) does not allow welding of crossing bars for assembly unless the licensed design professional permits it.')
    else if (dirs.some(d => !Cage.legLengths(i, d).joined)) ctx.note('Đoạn chồng của hai chân L ngắn hơn chiều dài nối chồng loại B (ACI 318-19 25.5.2.1): mỗi thanh L được tính riêng.', 'The overlap of the two top legs is shorter than a Class B lap splice (ACI 318-19 25.5.2.1): each L is counted on its own.')
    if (dirs.some(d => d.hit)) ctx.note('Một chân L nằm trùng vị trí bu lông neo mà không dẫn được sang bên với độ dốc 1:6; chân này không được tính. Cần dịch thép dọc.', 'A top leg lies in line with an anchor and cannot be led past it at a slope of 1 in 6; it does not count. Move the longitudinal bar.')
  }
  let used = false; const told = () => ctx.note('Cốt thép neo: các thép dọc cách tâm neo không quá 0,5h_{ef} và neo đủ chiều dài ở cả hai phía mặt vỡ chịu toàn bộ lực kéo thay cho chóp bê tông (ACI 318-19 17.5.2.1). Khi đó nứt hay không nứt không còn ảnh hưởng đến kiểm tra chóp bê tông. Hai khả năng không cộng với nhau. Mỗi nhóm neo con phải có đủ thép dọc trong tầm với của nó: số thanh được tính là n_{s}, theo nhóm con bất lợi nhất. Nghiên cứu làm căn cứ cho 0,5h_{ef} dùng thanh đến No. 5 (16 mm).', 'Anchor reinforcement: the longitudinal bars within 0.5h_{ef} of an anchor and developed on both sides of the breakout surface take the whole tension in place of concrete breakout (ACI 318-19 17.5.2.1). Whether the concrete is cracked then no longer affects the breakout check. The two strengths are not added. Every part of the anchor group needs enough bars within its own reach: n_{s} bars are counted, from the worst part. The research behind 0.5h_{ef} used bars up to No. 5 (16 mm).')
  if (!b.tied) ctx.note('Các thép góc không tính là cốt thép neo: móc ở góc có lớp bảo vệ dưới 63,5 mm, cần đai bước không quá 3d_{bar} suốt đoạn l_{dh} (ACI 318-19 25.4.3.4).', 'The corner bars do not count as anchor reinforcement: their hooks have less than 63.5 mm of cover and would need ties at no more than 3d_{bar} along l_{dh} (ACI 318-19 25.4.3.4).')
  if (Cage.crosstieHits(i, grid.rods)) ctx.note('Đai móc nằm trùng vị trí bu lông neo: cần dịch đai sang bên cạnh bu lông khi bố trí thép.', 'A crosstie lies in line with an anchor bolt: move it beside the bolt when detailing the bars.')
  if (!b.served && !b.byCorner) ctx.note('Thép dọc không được tính là cốt thép neo: có neo không có thanh nào vừa nằm trong 0,5h_{ef} vừa neo đủ chiều dài ở hai phía mặt vỡ. Bê tông vỡ chóp vẫn được kiểm tra.', 'The longitudinal bars do not count as anchor reinforcement: some anchor has no bar that is both within 0.5h_{ef} and developed on both sides of the breakout surface. Concrete breakout is still checked.')
  return { ...b, trace: (id, d) => ctx.trace?.set(id, d), phi: b.supplementary ? 0.75 : 0.7, phiV: ties ? 0.75 : 0.7, edgeBar, told: () => { told(); used = true }, used: () => used, ties: tieOf, tiesUsed, untied, legsUsed, legged: () => legged }
}

function runBase(ctx, i, load, lugged) {
  const { column: c, plate: p, conc, rod: g } = i; const V0 = Math.abs(load.V); const C = -load.N; const hss = c.shape === 'HSS'; const grid = rodGrid(i); const { f, nb, s, m: rowsN, pitch, between } = grid
  const arm = lugged ? conc.grout + i.lug.h / 2 : 0; const Ml = V0 * arm; const M = Math.abs(load.M ?? 0) + Ml; const r = A.rod(g)
  const ratio = Math.max(1, Math.min(2, conc.N / p.N, conc.B / p.B)); const z = baseForces(ctx, { N: p.N, B: p.B, f, fc: conc.fc, ratio }, C, M)
  const extra = lugged && Ml ? [step('M', 'M + V(t_{g} + h_{sl}/2)', '[M] + [V] · ([g] + [h] / 2)', { M: Math.abs(load.M ?? 0), V: V0, g: conc.grout, h: i.lug.h }, M, 'kN·m', 'DG1 4.3.3')] : []
  // Bearing
  if (z.kind === 'NONE') { ctx.interaction('equilibrium', 'base', ['Bản đế không đủ lớn để cân bằng mô men', 'Base plate too small for moment equilibrium'], z.use, [...extra, ...z.steps, step(['Tỉ số', 'Ratio'], '2(M + Pf)/(q_{max}(f + N/2)^{2})', '2 · [D] / ([q] · [L]^{2})', { D: z.drive, q: z.q, L: z.L }, z.use, '', 'DG1 Eq. 4-59')], 'DG1 Eq. 4-59'); return { T: 0 } }
  if (z.kind === 'LOW') ctx.check('bearing', 'base', limit(['Ép mặt bê tông dưới bản đế', 'Concrete bearing under the base plate'], z.pn, 0.65, 'MPa', 'J8', [given('f_{p,n}', z.pn, 'MPa', 'Eq. J8-2')]), z.fp, [...extra, ...z.steps])
  if (z.kind === 'HIGH') ctx.interaction('equilibrium', 'base', ['Cân bằng mô men với ứng suất ép mặt lớn nhất', 'Moment equilibrium at the maximum bearing stress'], z.use, [...extra, ...z.steps, step(['Tỉ số', 'Ratio'], '2(M + Pf)/(q_{max}(f + N/2)^{2})', '2 · ([M] + [P] · [f]) / ([q] · ([f] + [N] / 2)^{2})', { M, P: C, f, q: z.q, N: p.N }, z.use, '', 'DG1 Eq. 4-59')], 'DG1 Eq. 4-59')
  // Plate at the bearing side
  const m = (p.N - 0.95 * c.d) / 2; const n = (p.B - (hss ? 0.95 : 0.8) * c.bf) / 2
  const mn = P.plateFlexure({ t: p.B, d: p.t, Fy: p.Fy }, ['Bản đế chịu uốn', 'Base plate flexure'])
  if (z.fp > 0) {
    let l = Math.max(m, n, 0); const steps = [step('m', '(N − 0.95d)/2', '([N] − 0.95 · [d]) / 2', { N: p.N, d: c.d }, m, 'mm', 'DG1 Eq. 4-10'), step('n', hss ? '(B − 0.95b)/2' : '(B − 0.8b_{f})/2', `([B] − ${hss ? '0.95' : '0.8'} · [b]) / 2`, { B: p.B, b: c.bf }, n, 'mm', 'DG1 Eq. 4-11')]
    if (!hss && M === 0) { const X = Math.min(1, 4 * c.d * c.bf / (c.d + c.bf) ** 2 * z.fp / z.fpmax); const lam = Math.min(1, 2 * Math.sqrt(X) / (1 + Math.sqrt(1 - X))); const ln = lam * Math.sqrt(c.d * c.bf) / 4; l = Math.max(l, ln); steps.push(step("λn'", '2√X/(1 + √(1 − X))·√(db_{f})/4', 'min(1 ; 2 · √([X]) / (1 + √(1 − [X]))) · √([d] · [b]) / 4', { X, d: c.d, b: c.bf }, ln, 'mm', 'DG1 Eq. 4-12')) }
    const full = z.Y >= l; const Mp = p.B * (full ? z.fp * l * l / 2 : z.fp * z.Y * (l - z.Y / 2))
    ctx.check('plateBearing', 'base', { ...mn, label: ['Bản đế chịu uốn phía ép mặt, trên bề rộng B', 'Base plate flexure at the bearing side, over width B'] }, Mp, [...z.steps, ...steps, full ? step('M_{pl}', 'f_{p}l^{2}B/2', '[f] · [l]^{2} · [B] / 2', { f: z.fp, l, B: p.B }, Mp, 'kN·m', 'DG1 Eq. 4-47') : step('M_{pl}', 'f_{p}Y(l − Y/2)B', '[f] · [Y] · ([l] − [Y] / 2) · [B]', { f: z.fp, Y: z.Y, l, B: p.B }, Mp, 'kN·m', 'DG1 Eq. 4-48')])
  }
  // Tension side
  const T = z.T[0]; const x = f - c.d / 2 + (hss ? 0 : c.tf / 2); const inside = between || (hss ? x <= 0 : f < c.d / 2 - c.tf); const ru = between ? 2 * T / grid.n : T / nb; const rodLead = between ? [step('r_{t}', 'N/n', '[N] / [n]', { N: 2 * T, n: grid.n }, ru, 'kN', 'DG1 4.3.2')] : [...extra, ...z.steps, step('r_{t}', 'T/n_{b}', '[T] / [n]', { T, n: nb }, ru, 'kN')]
  const weldUnit = W.filletUnit({ w: p.w, Fexx: i.weld.Fexx })
  let be = 2 * c.bf
  if (T > 0) {
    if (inside && hss) ctx.review('plateTension', 'base', ['Bản đế chịu uốn phía neo kéo', 'Base plate flexure at the tension rods'], ['Neo nằm trong lòng cột hộp: phương pháp không áp dụng.', 'Rods inside the HSS outline: the method does not apply.'])
    else if (inside) {
      const a = (s - c.tw) / 2; const rest = Math.max(0, c.d / 2 - c.tf - f); const b = between ? Math.min(a, pitch / 2) + Math.min(a, rest, rowsN > 2 ? pitch / 2 : Infinity) : Math.min(2 * a, 2 * f); be = b; const Mr = ru * a
      ctx.check('plateTension', 'base', P.plateFlexure({ t: b, d: p.t, Fy: p.Fy }, ['Bản đế chịu uốn quanh bụng cột do một neo', 'Base plate flexure about the web, one rod']), Mr, [...rodLead, step('a', '(g − t_{w})/2', '([g] − [t]) / 2', { g: s, t: c.tw }, a, 'mm', 'DG1 Example 4.7-3'), between ? rowsN > 2 ? step('b_{eff}', 'min(a; p/2) + min(a; p/2; d/2 − t_{f} − f)', 'min([a] ; [p] / 2) + min([a] ; [p] / 2 ; [c])', { a, p: pitch, c: rest }, b, 'mm', 'DG1 4.3.2') : step('b_{eff}', 'min(a; p/2) + min(a; d/2 − t_{f} − f)', 'min([a] ; [p] / 2) + min([a] ; [c])', { a, p: pitch, c: rest }, b, 'mm', 'DG1 4.3.2') : step('b_{eff}', 'min(2a; 2f)', 'min(2 · [a] ; 2 · [f])', { a, f }, b, 'mm', 'DG1 4.3.2'), step('M', 'r_{t}a', '[r] · [a]', { r: ru, a }, Mr, 'kN·m')])
      ctx.check('webTension', 'base', limit(['Bụng cột chịu kéo cục bộ tại neo', 'Column web tension at the rods'], c.Fy * c.tw * b, 0.9, 'kN', 'J4.1', [step('R_{n}', 'F_{y}t_{w}b_{eff}', '[Fy] · [t] · [b]', { Fy: c.Fy, t: c.tw, b }, c.Fy * c.tw * b, 'kN', 'Eq. J4-1')]), 2 * ru)
      if (nb !== 2) ctx.review('insideRods', 'base', ['Bố trí neo trong lòng cột', 'Rods inside the column'], ['Chỉ áp dụng cho 2 neo mỗi hàng, đối xứng qua bụng.', 'Applies to two rods per row, symmetric about the web.'])
    } else {
      be = Math.min(p.B, nb * 2 * x, (nb - 1) * s + 2 * x); const Mt = T * x
      ctx.check('plateTension', 'base', P.plateFlexure({ t: be, d: p.t, Fy: p.Fy }, ['Bản đế chịu uốn phía neo kéo', 'Base plate flexure at the tension rods']), Mt, [...rodLead, step('x', hss ? 'f − d/2' : 'f − d/2 + t_{f}/2', '[f] − [d] / 2 + [t] / 2', { f, d: c.d, t: hss ? 0 : c.tf }, x, 'mm', 'DG1 Eq. 4-61'), step('b_{eff}', 'min(B; 2n_{b}x; (n_{b} − 1)s + 2x)', 'min([B] ; 2 · [n] · [x] ; ([n] − 1) · [s] + 2 · [x])', { B: p.B, n: nb, x, s }, be, 'mm', 'DG1 4.3.2'), step('M_{pl}', 'T·x', '[T] · [x]', { T, x }, Mt, 'kN·m', 'DG1 Eq. 4-60')])
    }
    ctx.check('rodTension', 'anchor', limit(['Thân neo chịu kéo (AISC), một neo', 'Rod tension (AISC), one rod'], r.Fu * r.Ase, 0.75, 'kN', 'DG1 Eq. 4-22', [step('R_{n}', 'F_{u}A_{se,N}', '[Fu] · [A]', { Fu: r.Fu, A: r.Ase }, r.Fu * r.Ase, 'kN', 'DG1 Eq. 4-22')]), ru, rodLead)
  }
  // Column to plate welds
  const Ff = Math.max(0, (M - Ml) / (c.d - (hss ? c.tw : c.tf)) + load.N / 2)
  if (Ff > 0 && !(inside && !(load.M > 0))) { const len = hss ? Math.min(c.bf, be) : Math.min(2 * c.bf - c.tw, 2 * be); ctx.check('flangeWeld', 'welds', W.fillet({ w: p.wf, L: len, Fexx: i.weld.Fexx, theta: 90 }, ['Hàn cánh cột vào bản đế', 'Column flange to base plate weld']), Ff, [step('P_{f}', 'M/(d − t_{f}) + N/2', '[M] / ([d] − [t]) + [N] / 2', { M: M - Ml, d: c.d, t: hss ? c.tw : c.tf, N: load.N }, Ff, 'kN')]); W.filletRules(ctx, 'flangeWeld', ['Hàn cánh cột', 'Column flange weld'], { w: p.wf, thinner: Math.min(hss ? c.tw : c.tf, p.t) }) }
  const Lw = 2 * (c.d - 2 * (hss ? c.tw : c.tf)); const fv = V0 / Lw; const ft = inside && T > 0 ? ru / be : 0
  if (fv > 0 || ft > 0) { ctx.check('webWeld', 'welds', { ...weldUnit, label: ['Hàn bụng cột vào bản đế, trên đơn vị chiều dài', 'Column web to base plate weld, per unit length'] }, Math.hypot(fv, ft), [step('f_{v}', 'V/ΣL_{w}', '[V] / [L]', { V: V0, L: Lw }, fv, 'N/mm'), step('f_{t}', 'r_{t}/b_{eff}', '[r] / [b]', { r: ft ? ru : 0, b: be }, ft, 'N/mm', 'DG1 Example 4.7-3')]); W.filletRules(ctx, 'webWeld', ['Hàn bụng cột', 'Column web weld'], { w: p.w, thinner: Math.min(c.tw, p.t) }) }

  // Concrete side, strength level
  const { aci, k, join } = strengthLevel(ctx, i.factor); const aconc = castIn(conc); if (i.cage?.on) aconc.As = 0 /* hidden in the form: the bars of the cage count instead */; const phi = steelPhi(g); const bars = cageOf(ctx, i, grid); const conState = i.conc.state ? Cage.concreteState(ctx, i) : null; if (conState) aconc.cracked = conState.cracked; const state = conState?.steps ?? []; const cx = conc.N / 2 - f; const cy = (conc.B - (nb - 1) * s) / 2; const both = z.T[1] > 0
  const y = { a: cy, n: nb, s, b: cy }; let nRatio = () => 0; let vRatio = () => 0
  if (T > 0) {
    const Tt = z.T[0] + z.T[1]; const x2 = both ? { a: cx, n: rowsN, s: pitch, b: cx } : { a: cx, n: 1, s: 0, b: conc.N - cx }
    nRatio = anchorTension(aci, { state, cage: bars, r, x: x2, y, hef: g.hef, conc: aconc, phi: phi[0], T: k * Tt, Tmax: k * ru, e: both ? f * (z.T[0] - z.T[1]) / Tt : 0, eh: 0, lead: [given('T', Tt, 'kN', 'DG1', ['tổng lực kéo của các neo', 'total rod tension']), given('r_{t}', ru, 'kN'), ...raised('T', Tt, k), ...raised('r', ru, k)] })
  }
  const Vu = k * V0; const leadV = [given('V', V0, 'kN'), ...raised('V', V0, k)]
  if (V0 > 0 && lugged) {
    const { lug } = i; const fc = aconc.fc; const nt = (both ? 2 : 1) * nb; const he = Math.min(lug.h, 2 * lug.t); const Ae = lug.b * he; const Pu = k * C; const br = C >= 0 ? Math.min(2, 1 + 4 * Pu / (p.N * p.B * fc)) : Math.max(0, 1 + Pu / (nt * r.Ase * r.futa)); const Vbr = 1.7 * fc * Ae * br
    aci.check('lugBearing', 'shear', limit(['Bê tông ép mặt lên chốt chịu cắt', 'Concrete bearing on the shear lug'], Vbr, 0.65, 'kN', 'ACI 318-19 17.11.2', [step('A_{ef,sl}', 'b_{sl}·min(h_{sl}; 2t_{sl})', '[b] · min([h] ; 2 · [t])', { b: lug.b, h: lug.h, t: lug.t }, Ae, 'mm²', 'ACI 318-19 17.11.2.1.1'), C >= 0 ? step('ψ_{brg,sl}', "1 + 4P_{u}/(A_{bp}f'_{c}) ≤ 2", 'min(2 ; 1 + 4 · [P] / ([N] · [B] · [fc]))', { P: Pu, N: p.N, B: p.B, fc }, br, '', 'ACI 318-19 Eq. 17.11.2.2.1c') : step('ψ_{brg,sl}', '1 + P_{u}/(nN_{sa})', 'max(0 ; 1 + [P] / ([n] · [A] · [f]))', { P: Pu, n: nt, A: r.Ase, f: r.futa }, br, '', 'ACI 318-19 Eq. 17.11.2.2.1a'), step('V_{brg,sl}', "1.7f'_{c}A_{ef,sl}ψ_{brg,sl}", '1.7 · [fc] · [A] · [k]', { fc, A: Ae, k: br }, Vbr, 'kN', 'ACI 318-19 Eq. 17.11.2.1')]), Vu, leadV)
    const edge = (conc.N - lug.t) / 2; const c2 = (conc.B - lug.b) / 2; const thin = c2 < 1.5 * edge && conc.h < 1.5 * edge; const c1 = thin ? Math.min(edge, Math.max(c2 / 1.5, conc.h / 1.5)) : edge; const side = Math.min(1.5 * c1, c2); const deep = Math.min(he + 1.5 * c1, conc.h); const Av = deep * (lug.b + 2 * side) - Ae; const Ao = 4.5 * c1 * c1; const Vb = 3.7 * Math.sqrt(fc) * c1 ** 1.5; const ed = c2 >= 1.5 * c1 ? 1 : 0.7 + 0.3 * c2 / (1.5 * c1); const th = Math.max(1, Math.sqrt(1.5 * c1 / conc.h)); const cr = conc.cracked ? 1 : 1.4; const Rn = Av / Ao * ed * th * cr * Vb
    aci.check('lugBreakout', 'shear', limit(['Bê tông vỡ do chốt chịu cắt', 'Concrete breakout at the shear lug'], Rn, 0.65, 'kN', 'ACI 318-19 17.11.3', [thin ? step('c_{a1}', 'min(c_{a1}; max(c_{a2}/1.5; h_{a}/1.5))', 'min([e] ; max([c] / 1.5 ; [h] / 1.5))', { e: edge, c: c2, h: conc.h }, c1, 'mm', 'ACI 318-19 17.7.2.1.2') : given('c_{a1}', c1, 'mm', 'ACI 318-19 17.11.3'), step('A_{Vc}', '', '[a] · ([b] + 2 · [s]) − [Ae]', { a: deep, b: lug.b, s: side, Ae }, Av, 'mm²', 'ACI 318-19 17.11.3.1.1'), step('A_{Vco}', '4.5c_{a1}^{2}', '4.5 · [c]^{2}', { c: c1 }, Ao, 'mm²', 'ACI 318-19 Eq. 17.7.2.1.3'), step('V_{b}', "3.7√f'_{c}·c_{a1}^{1.5}", '3.7 · √([fc]) · [c]^{1.5}', { fc, c: c1 }, Vb, 'kN', 'ACI 318-19 Eq. 17.7.2.2.1b'), given('ψ_{ed,V}', ed, '', 'ACI 318-19 17.7.2.4'), given('ψ_{c,V}', cr, '', 'ACI 318-19 17.7.2.5'), given('ψ_{h,V}', th, '', 'ACI 318-19 17.7.2.6'), step('V_{cb,sl}', '(A_{Vc}/A_{Vco})ψ_{ed,V}ψ_{c,V}ψ_{h,V}V_{b}', '[A] / [Ao] · [a] · [b] · [c] · [V]', { A: Av, Ao, a: ed, b: cr, c: th, V: Vb }, Rn, 'kN', 'ACI 318-19 17.11.3')]), Vu, leadV)
    // Steel of the lug
    const lugM = [step('M_{sl}', 'V(t_{g} + h_{sl}/2)', '[V] · ([g] + [h] / 2)', { V: V0, g: conc.grout, h: lug.h }, Ml, 'kN·m', 'DG1 4.3.3')]
    const sy = P.shearYield({ Agv: lug.b * lug.t, Fy: lug.Fy }, ['Chốt: chảy dẻo do cắt', 'Shear lug: shear yielding']); const my = P.plateFlexure({ t: lug.b, d: lug.t, Fy: lug.Fy }, ['Chốt: chảy dẻo do uốn', 'Shear lug: flexural yielding'])
    ctx.check('lugShear', 'shear', sy, V0); ctx.check('lugRupture', 'shear', P.shearRupture({ Anv: lug.b * lug.t, Fu: lug.Fu }, ['Chốt: phá hoại do cắt', 'Shear lug: shear rupture']), V0); ctx.check('lugFlexure', 'shear', my, Ml, lugM)
    const a = ctx.available(my.Rn, my.phi); const b = ctx.available(sy.Rn, sy.phi); const u = Ml / a + (V0 / b) ** 4
    ctx.interaction('lugInteraction', 'shear', ['Chốt: uốn và cắt đồng thời', 'Shear lug: flexure with shear'], u, [step(['Tỉ số', 'Ratio'], 'M_{r}/M_{c} + (V_{r}/V_{c})^{4}', '[M] / [a] + ([V] / [b])^{4}', { M: Ml, a, V: V0, b }, u, '', 'DG1 Example 4.7-5')], 'AISC Manual Part 9')
    const wa = lug.t + 2 * lug.w / 3; const rv = V0 / (2 * lug.b); const rm = Ml / (wa * lug.b); const unit = W.filletUnit({ w: lug.w, Fexx: i.weld.Fexx })
    ctx.check('lugWeld', 'shear', { ...limit(['Hàn chốt vào bản đế, hai phía, trên đơn vị chiều dài', 'Lug to base plate fillets, both sides, per unit length'], 1.5 * unit.Rn, 0.75, 'N/mm', 'J2.4', [...unit.steps, step('1.5r_{n}', '', '1.5 · [r]', { r: unit.Rn }, 1.5 * unit.Rn, 'N/mm', 'Eq. J2-5')]) }, Math.hypot(rv, rm), [...lugM, step('r', '√((V/2b_{sl})^{2} + (M_{sl}/ab_{sl})^{2})', '√(([V] / (2 · [b]))^{2} + ([M] / (([t] + 2 · [w] / 3) · [b]))^{2})', { V: V0, b: lug.b, M: Ml, t: lug.t, w: lug.w }, Math.hypot(rv, rm), 'N/mm', 'DG1 Example 4.7-5')])
    W.filletRules(ctx, 'lugWeld', ['Hàn chốt', 'Shear lug weld'], { w: lug.w, thinner: Math.min(lug.t, p.t) })
    const near = p.N / 2 - z.Y / 2; const Mb = Ml * Math.max(f, near) / (f + near)
    ctx.check('lugPlate', 'shear', P.plateFlexure({ t: lug.b, d: p.t, Fy: p.Fy }, ['Bản đế uốn cục bộ tại chốt', 'Base plate local bending at the lug']), Mb, [...lugM, step('M', 'M_{sl}·max(f; N/2 − Y/2)/(f + N/2 − Y/2)', '[M] · max([f] ; [r]) / ([f] + [r])', { M: Ml, f, r: near }, Mb, 'kN·m', 'DG1 Example 4.7-5')])
    ctx.rule('lugThickness', ['Bản đế không mỏng hơn chốt', 'Base plate at least as thick as the lug'], p.t, lug.t, 'min', 'DG1 Example 4.7-5'); if (T > 0) { ctx.rule('lugDepth', ['h_{ef} ≥ 2,5h_{sl}', 'h_{ef} ≥ 2.5h_{sl}'], g.hef, 2.5 * lug.h, 'min', 'ACI 318-19 17.11.1.1.8'); ctx.rule('lugSpacing', ['h_{ef} ≥ 2,5c_{sl}', 'h_{ef} ≥ 2.5c_{sl}'], g.hef, 2.5 * f, 'min', 'ACI 318-19 17.11.1.1.8') }
    ctx.note('Toàn bộ lực cắt truyền qua chốt; không cộng lực ma sát và lực cắt của neo. Neo và vòng đệm coi là không hàn vào bản đế; nếu hàn, ACI 318-19 17.11.1.1.3 yêu cầu kể một phần V cho neo khi xét kéo và cắt đồng thời. Chốt ở giữa bệ nên chỉ kiểm tra vỡ bê tông về phía mép trước mặt, không kiểm tra song song mép bên (17.11.3.2). Bản đế cần lỗ thoát vữa ít nhất 25 mm ở mỗi cạnh dài của chốt (ACI 318-19 17.11.1.2).', 'The lug takes the whole shear; friction and rod shear are not added. The rods and their washers are taken as not welded to the base plate; if they are, ACI 318-19 17.11.1.1.3 puts a share of V on the rods in the interaction check. The lug is centred in the pedestal, so breakout is checked only towards the edge ahead and not parallel to the side edges (17.11.3.2). The base plate needs an inspection hole of at least 25 mm along each long side of the lug (ACI 318-19 17.11.1.2).')
  } else if (V0 > 0 && i.shear === 'FRICTION') {
    const Ac = p.B * (z.Y || 0); const Cc = Math.max(0, k * (C + T)); const fr = Math.min(0.65 * 0.4 * Cc, 0.75 * Math.min(0.2 * conc.fc, 5.5) * Ac)
    aci.checks.push({ id: 'friction', group: 'shear', label: ['Ma sát giữa bản đế và bê tông', 'Friction between base plate and concrete'], demand: Vu, capacity: fr, unit: 'kN', ratio: fr > 0 ? Vu / fr : 99, status: Vu <= fr ? 'PASS' : 'FAIL', clause: 'DG1 Eq. 4-30', steps: [...leadV, given('C', Cc, 'kN', 'DG1', ['hợp lực ép dưới bản đế', 'compression under the base plate']), step('φV_{n}', "min(0.65μC; 0.75·min(0.2f'_{c}; 5.5)A_{c})", 'min(0.65 · 0.4 · [C] ; 0.75 · min(0.2 · [fc] ; 5.5) · [A])', { C: Cc, fc: conc.fc, A: Ac }, fr, 'kN', 'DG1 Eq. 4-30')] })
    ctx.note('Ma sát dùng μ = 0,4 với lực nén nhỏ nhất đi cùng lực cắt. Không dùng ma sát cho lực động đất nếu tiêu chuẩn không cho phép (ASCE 7 Chương 13, 15).', 'Friction uses μ = 0.4 and must be paired with the least compression acting together with the shear. Do not use friction for seismic shear where the code does not allow it (ASCE 7 Chapters 13 and 15).')
  } else if (V0 > 0) {
    const rows = between && i.shearRows === '2' ? rowsN : Number(i.shearRows); const nv = rows * nb; const v = V0 / nv; const lever = i.washer > 0 ? (p.t + i.washer / 2) / 2 : 0; const Mr = v * lever; const Z = r.d ** 3 / 6; const fv2 = v / r.Ab
    const Fn = ctx.available(r.Fnt, 0.75); const Fv = ctx.available(r.Fnv, 0.75); const tension = T > 0 ? ru : 0; const ft = tension / r.Ab + Mr / Z; const u = Math.sqrt((ft / Fn) ** 2 + (fv2 / Fv) ** 2)
    ctx.check('rodShear', 'anchor', limit(['Thân neo chịu cắt (AISC), một neo', 'Rod shear (AISC), one rod'], r.Fnv * r.Ab, 0.75, 'kN', 'J3.6', [step('R_{n}', 'F_{nv}A_{b}', '[F] · [A]', { F: r.Fnv, A: r.Ab }, r.Fnv * r.Ab, 'kN', 'Eq. J3-1')]), v, [step('V_{i}', 'V/n', '[V] / [n]', { V: V0, n: nv }, v, 'kN')])
    ctx.interaction('rodCombined', 'anchor', ['Thân neo: kéo, uốn và cắt đồng thời', 'Rod: tension, bending and shear'], u, [step('M_{r}', 'V_{i}·(t_{p} + t_{w}/2)/2', '[V] · [e]', { V: v, e: lever }, Mr, 'kN·m', 'DG1 4.3.3'), step('f_{t}', 'r_{t}/A_{b} + 6M_{r}/d^{3}', '[r] / [A] + 6 · [M] / [d]^{3}', { r: tension, A: r.Ab, M: Mr, d: r.d }, ft, 'MPa', 'DG1 Eq. 4-28'), step('f_{v}', 'V_{i}/A_{b}', '[V] / [A]', { V: v, A: r.Ab }, fv2, 'MPa', 'DG1 Eq. 4-27'), given('F_{t}', Fn, 'MPa', 'Table J3.2', ctx.lrfd ? '0.75F_{nt}' : 'F_{nt}/2.00'), given('F_{v}', Fv, 'MPa', 'Table J3.2', ctx.lrfd ? '0.75F_{nv}' : 'F_{nv}/2.00'), step(['Tỉ số', 'Ratio'], '√((f_{t}/F_{t})^{2} + (f_{v}/F_{v})^{2})', '√(([a] / [b])^{2} + ([c] / [d])^{2})', { a: ft, b: Fn, c: fv2, d: Fv }, u, '', 'Eq. C-J3-4a')], 'J3.7')
    vRatio = anchorShear(aci, { state, cage: bars, r, x: rows > 1 ? { a: cx, n: rows, s: pitch, b: cx } : { a: cx, n: 1, s: 0, b: conc.N - cx }, y, hef: g.hef, conc: aconc, V: Vu, lead: leadV, phi: phi[1], welded: g.welded === true }); shearNote(ctx, g.welded === true)
    ctx.note('Neo chịu cắt cần vòng đệm bản có lỗ tiêu chuẩn hàn vào bản đế, để các neo cùng làm việc khi lỗ bản đế lớn hơn neo (DG1 4.3.3).', 'Rods in shear need plate washers with standard holes welded to the base plate, so that they act together in the oversized holes (DG1 4.3.3).')
    if (!i.washer) ctx.note('Chưa kể mô men uốn thân neo do vòng đệm bản (chiều dày vòng đệm nhập 0).', 'Rod bending from the plate washers is not included (washer thickness entered as 0).')
  }
  if (!lugged) A.anchorInteraction(aci, 'anchor', nRatio(), vRatio()); join()
  // Detailing
  castRules(ctx, { rod: g, conc, spacing: Math.min(nb > 1 ? s : Infinity, pitch), edge: Math.min(cx, cy), label: 'rodSpacing' }); ctx.rule('rodEdge', ['Neo đến mép bản đế ≥ 1,5d_{a}', 'Rod to plate edge ≥ 1.5d_{a}'], Math.min(p.N / 2 - f, (p.B - (nb - 1) * s) / 2), 1.5 * r.d, 'min', 'DG1 4.5')
  ctx.rule('embed', ['h_{ef} nhỏ hơn chiều cao bệ', 'h_{ef} within the pedestal depth'], g.hef, conc.h - 50, 'max', ''); ctx.rule('rodCount', ['Ít nhất 4 neo', 'At least four rods'], grid.n, 4, 'min', 'DG1 4.2', '')
  if (between) {
    const corner = A.FLATS[g.d] / Math.sqrt(3) // half the width across corners of the nut
    ctx.rule('insideFlange', ['Đai ốc hàng ngoài cùng nằm trong hai cánh, không chạm đường hàn cánh', 'Nuts of the outer rows between the flanges, clear of the flange weld'], f + corner, c.d / 2 - c.tf - p.wf, 'max', '')
    ctx.rule('insideWeb', ['Đai ốc không chạm đường hàn bụng cột', 'Nuts clear of the web weld'], s / 2 - corner, c.tw / 2 + p.w, 'min', ''); ctx.rule('insideWidth', ['Hai dãy bu lông nằm trong bề rộng cánh', 'Both bolt lines within the flange width'], s / 2 + corner, c.bf / 2, 'max', '')
    if (T > 0) ctx.note(`Lực kéo chia đều cho ${grid.n} bu lông: bản đế coi là đủ cứng và lực đặt đúng tâm. Bỏ qua lực bẩy (prying) theo DG1 4.3.2, vì chiều dài tự do của neo lớn.`, `The uplift is shared equally by the ${grid.n} bolts: the plate is taken as stiff and the force as concentric. Prying is neglected as in DG1 4.3.2, because of the long free length of the anchors.`)
  }
  if (hss) ctx.rule('outsideTube', ['Đai ốc nằm ngoài thành cột hộp, không chạm đường hàn', 'Nuts outside the HSS wall, clear of its weld'], f - c.d / 2, A.FLATS[g.d] / Math.sqrt(3) + p.wf, 'min', '')
  if (i.cage?.on) { Cage.cageRules(ctx, i, grid.rods, Math.max(g.plate, 2 * A.FLATS[g.d] / Math.sqrt(3))); Cage.cageStrength(ctx, i, load, k, bars); if (bars.used() || bars.legged() !== null) Cage.barsTogether(ctx, i, k * Math.max(0, load.N), k * V0, bars, bars.legged(), bars.used()) }
  if (T > 0 && z.kind === 'HIGH') ctx.note('Lực kéo neo tính theo khối ứng suất ép mặt đều của DG1, không phải phân tích đàn hồi mà ACI 318-19 17.2.1 yêu cầu khi bê tông khống chế. Cách này có thể cho lực kéo thấp hơn phân tích đàn hồi; khi kiểm tra bê tông của neo khống chế và tỉ số gần 1, cần phân tích đàn hồi có kể độ cứng bản đế.', 'Rod tension follows the uniform bearing block of DG1, which is not the elastic analysis that ACI 318-19 17.2.1 asks for where concrete governs. It can give a lower tension than an elastic analysis; where a concrete check of the anchors governs with a ratio near 1, make an elastic analysis with the stiffness of the base plate.')
  if (i.cage?.on) ctx.note('Chưa kiểm tra: neo kháng chấn (ACI 318-19 17.10), móng dưới bệ, chẻ tách bê tông. Nội lực tại chân bệ chưa kể trọng lượng bệ và lực đất.', 'Not checked: seismic anchorage (ACI 318-19 17.10), the footing below the pedestal, concrete splitting. The forces at the base of the pedestal leave out its own weight and soil pressure.')
  else ctx.note('Chưa kiểm tra: neo kháng chấn (ACI 318-19 17.10), thép dọc và lực cắt của bệ, chẻ tách bê tông.', 'Not checked: seismic anchorage (ACI 318-19 17.10), pedestal reinforcement and shear, concrete splitting.')
  return { Y: z.Y, T, kind: z.kind, fp: z.fp }
}

function baseFigure(i, r, vi, lugged) {
  // With bars and ties the pedestal is drawn in full, so that the number and the spacing of the ties can be read.
  const cage = i.cage?.on ? i.cage : null; const tall = cage ? 560 : 390; const f = F.canvas(760, tall); const { column: c, plate: p, conc } = i; const grid = rodGrid(i); const k = cage ? fit(conc.N, conc.h + p.t + conc.grout, 270, 410) : fit(Math.min(conc.N, p.N * 1.7), 700, 360, 330); const hef = cage ? i.rod.hef : Math.min(i.rod.hef, 420 / k * 0.45); const v = f.view(215, 120, k); const w = (cage ? conc.N : Math.min(conc.N, p.N * 1.7)) / 2; const e = grid.f; const y1 = p.t + conc.grout; const hss = c.shape === 'HSS'
  v.rect(-w, y1, 2 * w, cage ? conc.h : 250 / k - y1, F.CONCRETE); if (cage) Cage.cageElevation(v, i, y1, grid.rods); v.rect(-p.N / 2, p.t, p.N, conc.grout, '#f3efe4'); v.rect(-c.d / 2, -95 / k, c.d, 95 / k, F.LIGHT); const tf = hss ? c.tw : c.tf; v.rect(-c.d / 2, -95 / k, tf, 95 / k); v.rect(c.d / 2 - tf, -95 / k, tf, 95 / k); v.rect(-p.N / 2, 0, p.N, p.t, F.PLATE)
  for (const x of grid.xs) { v.line(x, -28 / k, x, y1 + hef, F.BOLT, 3); v.line(x - 9 / k, y1 + hef, x + 9 / k, y1 + hef, F.BOLT, 4) }
  if (lugged) v.rect(-i.lug.t / 2, p.t, i.lug.t, conc.grout + i.lug.h, F.PLATE)
  if (cage) { v.dimV(w + 14 / k, y1, y1 + hef, `hef = ${show(i.rod.hef)}`); v.dimV(-w - 12 / k, y1, y1 + conc.h, show(conc.h), -1) } else v.text(e, y1 + hef + 16 / k, `hef = ${show(i.rod.hef)}`)
  const K = cage ? fit(conc.N, conc.B, 290, 290) : fit(Math.min(conc.N, p.N * 1.4), Math.min(conc.B, p.B * 1.4), 290, 290); const q = f.view(585, 175, K); const a = (cage ? conc.N : Math.min(conc.N, p.N * 1.4)) / 2; const b = (cage ? conc.B : Math.min(conc.B, p.B * 1.4)) / 2
  q.rect(-a, -b, 2 * a, 2 * b, F.CONCRETE); q.rect(-p.N / 2, -p.B / 2, p.N, p.B, F.LIGHT)
  if (r?.geometry?.Y > 0) q.rect(p.N / 2 - Math.min(p.N, r.geometry.Y), -p.B / 2, Math.min(p.N, r.geometry.Y), p.B, '#d9c9a8')
  q.rect(-c.d / 2, -c.bf / 2, tf, c.bf); q.rect(c.d / 2 - tf, -c.bf / 2, tf, c.bf)
  if (hss) for (const y of [-c.bf / 2, c.bf / 2 - c.tw]) q.rect(-c.d / 2, y, c.d, c.tw); else q.rect(-c.d / 2, -c.tw / 2, c.d, c.tw)
  for (const [x, y] of grid.rods) q.bolt(x, y, i.rod.d)
  if (cage) Cage.cagePlan(q, i, grid.rods)
  if (lugged) q.rect(-i.lug.t / 2, -i.lug.b / 2, i.lug.t, i.lug.b, F.PLATE)
  f.text(585, 345, `${show(p.N)} × ${show(p.B)} × ${show(p.t)}, ${grid.n} M${i.rod.d}${grid.between ? `, g = ${show(p.g)}, p = ${show(p.p)}` : ''}`); if (cage) Cage.cageText(i, vi).forEach((t, n) => f.text(585, 385 + 18 * n, t, { fill: n ? Cage.TIE : Cage.BAR })); f.text(585, 362, vi ? 'Mặt bằng (phần tô: vùng ép mặt)' : 'Plan (shaded: bearing area)'); f.text(215, tall - 5, vi ? 'Mặt đứng' : 'Elevation')
  return f
}
const columnBase = [pick('column.shape', 'Tiết diện cột', 'Column shape', 'I', [['I', 'I, H', 'I, H'], ['HSS', 'Hộp chữ nhật (HSS)', 'Rectangular HSS']]), num('column.d', 'Chiều cao d', 'Depth d', 300), num('column.bf', 'Bề rộng b_{f}', 'Width b_{f}', 300), num('column.tf', 'Dày cánh t_{f}', 'Flange thickness t_{f}', 15, { show: f => f.column.shape === 'I' }), num('column.tw', 'Dày bụng (thành) t_{w}', 'Web (wall) thickness t_{w}', 10), num('column.Fy', 'F_{y} (MPa)', 'F_{y} (MPa)', 345)]
const isOpen = f => f.column.shape !== 'HSS'
const plateBase = v => [num('plate.N', 'Chiều dài N (theo phương uốn)', 'Length N (bending direction)', v.N), num('plate.B', 'Bề rộng B', 'Width B', v.B), num('plate.t', 'Dày t_{p}', 'Thickness t_{p}', v.t), ...F.steelFields('plate').slice(0, 1), ...(v.bolts ? [pick('plate.bolts', 'Số bu lông (hai dãy đối xứng qua bụng, giữa hai cánh)', 'Number of bolts (two lines about the web, between the flanges)', v.bolts, [4, 6, 8].map(n => [n, `${n} (2 × ${n / 2})`, `${n} (2 × ${n / 2})`]), { show: isOpen }), num('plate.g', 'Khoảng cách hai dãy qua bụng g', 'Gauge across the web g', v.g, { show: isOpen }), num('plate.p', 'Bước bu lông dọc bụng p', 'Bolt pitch along the web p', v.p, { show: isOpen })] : []),
  ...[num('plate.rods', 'Số neo mỗi hàng (hai hàng)', 'Rods per row (two rows)', 2, { integer: true, min: 1, max: 8 }), num('plate.s', 'Khoảng cách neo trong hàng', 'Rod spacing in a row', v.s), num('plate.edge', 'Từ tâm neo đến mép bản theo phương N', 'Rod centre to plate edge along N', v.edge ?? 60)].map(f => (v.bolts ? { ...f, show: q => !isOpen(q) } : f)), F.weldField('plate.wf', 'Chân hàn cánh cột', 'Column flange fillet', 10), F.weldField('plate.w', 'Chân hàn bụng cột, hai phía', 'Column web fillet, both sides', 8), F.fexx()]
const shearFields = [pick('shear', 'Truyền lực cắt', 'Shear transfer', 'RODS', [['RODS', 'Neo chịu cắt', 'Anchor rods'], ['FRICTION', 'Ma sát', 'Friction']]), pick('shearRows', 'Số hàng neo chịu cắt', 'Rod rows in shear', '2', [['1', 'Một hàng sát mép', 'One row, next to the edge'], ['2', 'Tất cả các hàng', 'All rows']], { show: f => f.shear === 'RODS' }), zero('washer', 'Vòng đệm bản hàn: chiều dày', 'Welded plate washer thickness', 10, { show: f => f.shear === 'RODS' })]
const errors = i => { const q = rodGrid(i); return [...(q.between ? [...(q.f >= i.plate.N / 2 ? ['plate.p'] : []), ...(q.s >= i.plate.B || q.s <= i.column.tw ? ['plate.g'] : [])] : [...(q.f <= 0 ? ['plate.edge'] : []), ...((q.nb - 1) * q.s >= i.plate.B ? ['plate.s'] : [])]), ...(i.plate.N < i.column.d ? ['plate.N'] : []), ...(i.plate.B < i.column.bf ? ['plate.B'] : []), ...(i.conc.N < i.plate.N ? ['conc.N'] : []), ...(i.conc.B < i.plate.B ? ['conc.B'] : []), ...(i.rod.plate >= Math.min(q.nb > 1 ? q.s : Infinity, q.pitch) ? ['rod.plate'] : []), ...(i.cage ? Cage.cageErrors(i) : [])] }
const basis = ['AISC Design Guide 1, ấn bản 3 (2024), ký hiệu DG1; AISC 360-10 J2, J3, J4, J8; phần neo trong bê tông theo ACI 318-19 Chương 17 như DG1 trình bày.', 'AISC Design Guide 1, 3rd edition (2024), cited as DG1; AISC 360-10 J2, J3, J4 and J8; anchorage to concrete by ACI 318-19 Chapter 17 as presented in DG1.']
const anchorBarsOf = i => Cage.anchorBars(i, rodGrid(i).rods)
/** What the anchor checks with the largest ratio used: the forces, the strength of the concrete and that of the bars or ties. */
function traceOf(i, result, lugged) {
  const kept = new Map(); const wanted = new Set(result.checks.filter(k => /^(rebar|breakout|shearBreakout|shearTies)/.test(k.id)).map(k => k.case))
  for (const [n, load] of i.cases.entries()) {
    if (!wanted.has(String(load.name || n + 1))) continue
    const ctx = context(i); ctx.trace = new Map(); runBase(ctx, i, load, lugged)
    for (const [id, d] of ctx.trace) if (!kept.has(id) || (d.D ?? d.T) > (kept.get(id).D ?? kept.get(id).T)) kept.set(id, { ...d, case: String(load.name || n + 1) })
  }
  return kept
}
const makeBase = ({ id, title, scope, v, loads, cases, lugged = false, conc, caged = false }) => ({
  id, title, scope, basis, loads, cases,
  sections: [{ title: ['Cột', 'Column'], fields: columnBase }, { title: ['Bản đế', 'Base plate'], fields: plateBase(v) }, { title: ['Bu lông neo', 'Anchor rods'], fields: [...rodFields(false, lugged ? 500 : caged ? 600 : 450), ...(lugged ? [] : shearFields), factorField] }, ...(lugged ? [{ title: ['Chốt chịu cắt', 'Shear lug'], fields: [num('lug.b', 'Bề rộng b_{sl}', 'Width b_{sl}', 250), num('lug.h', 'Chiều sâu trong bê tông h_{sl}', 'Depth in the concrete h_{sl}', 80), num('lug.t', 'Dày t_{sl}', 'Thickness t_{sl}', 40), F.weldField('lug.w', 'Chân hàn, hai phía', 'Fillet leg, both sides', 14), ...F.steelFields('lug')] }] : []), { title: ['Bê tông', 'Concrete'], fields: concrete(conc, caged) }, ...(caged ? [{ title: ['Cốt thép bệ móng (cổ cột) quanh neo', 'Pedestal reinforcement around the anchors'], fields: Cage.cageFields }] : [])],
  ...(caged && { upgrade }), geometryErrors: errors, run: (ctx, i, load) => runBase(ctx, i, load, lugged), figure: (i, r, vi) => baseFigure(i, r, vi, lugged),
  ...(caged && { details: (i, r, words) => (i.cage.on ? cageDetails(i, rodGrid(i), anchorBarsOf(i), traceOf(i, r, lugged), words) : null) }),
})
/** Files of the simple base from before the choice of 4, 6 or 8 bolts hold the rod spacing and the edge distance instead of g and p. With other than two rods per row the number of bolts is left open, so that the page asks for it. */
function upgrade(form) {
  const out = Cage.upgradeForm(form); const p = out.plate
  return p && p.bolts === undefined && Number.isFinite(p.N) && Number.isFinite(p.edge) && Number.isFinite(p.s) && p.N > 2 * p.edge ? { ...out, plate: { ...p, bolts: p.rods === 2 || out.column?.shape === 'HSS' ? 4 : null, g: p.s, p: p.N - 2 * p.edge } } : out
}
export const simpleBase = makeBase({ id: 'simple_base', caged: true, title: ['Chân cột khớp', 'Simple column base'], scope: ['Bản đế chịu nén hoặc kéo đúng tâm và lực cắt theo phương N. Cột I, H: 4, 6 hoặc 8 bu lông thành hai dãy đối xứng qua bụng, nằm giữa hai cánh. Có thép dọc và đai của bệ móng quanh neo. Không gồm uốn, bản đế có sườn, neo khoan cấy.', 'Base plate under concentric compression or uplift and shear along N. I and H columns: 4, 6 or 8 bolts in two lines about the web, between the flanges. Longitudinal bars and ties of the pedestal around the anchors are included. Bending, stiffened base plates and post-installed anchors are not covered.'], v: { N: 420, B: 420, t: 30, s: 120, edge: 150, bolts: 4, g: 120, p: 100 }, conc: { N: 650, B: 650 }, loads: [F.LOAD.N, F.LOAD.V], cases: [{ N: -1500, V: 30 }, { N: 120, V: 20 }] })
export const momentBase = makeBase({ id: 'moment_base', title: ['Chân cột chịu mô men', 'Moment column base'], scope: ['Bản đế chịu N, M và V theo phương N, hai hàng neo ngoài cánh cột. Ứng suất ép mặt phân bố đều. Không gồm uốn hai phương, bản đế có sườn, neo khoan cấy, kháng chấn.', 'Base plate under N, M and V along N with two rod rows outside the flanges. Uniform bearing stress. Biaxial bending, stiffened plates, post-installed anchors and seismic design are not covered.'], v: { N: 550, B: 500, t: 45, s: 300 }, loads: [F.LOAD.N, F.LOAD.M, F.LOAD.V], cases: [{ N: -600, M: 150, V: 30 }, { N: -100, M: 60, V: 30 }], conc: { N: 1300, B: 1300 } })
export const shearLug = makeBase({ id: 'shear_lug', lugged: true, title: ['Chân cột có chốt chịu cắt', 'Column base with shear lug'], scope: ['Bản đế chịu N, M và V; toàn bộ V truyền qua một chốt bản thép ở giữa bản đế. Mô men do lệch tâm của chốt được cộng vào bản đế và neo.', 'Base plate under N, M and V; the whole V passes through one plate lug at the centre of the base. The moment of the lug eccentricity is added to the base plate and rods.'], v: { N: 500, B: 450, t: 45, s: 300 }, loads: [F.LOAD.N, F.LOAD.V, F.LOAD.M], cases: [{ N: -600, V: 90 }], conc: { N: 1200, B: 1200 } })

const anchorGroup = hooked => ({
  id: hooked ? 'hooked_anchor' : 'headed_anchor', title: hooked ? ['Neo chữ L, J', 'Hooked cast-in anchors'] : ['Neo chôn sẵn có mũ', 'Headed cast-in anchors'],
  scope: hooked ? ['Nhóm neo L, J chôn sẵn chịu kéo, cắt và mô men. Móc thường không phát huy hết cường độ kéo của neo; DG1 khuyến nghị chỉ dùng cho chân cột chịu nén.', 'Cast-in L or J anchors in tension, shear and moment. A hook usually cannot develop the rod; DG1 recommends it only for bases in compression.'] : ['Nhóm neo chôn sẵn có đai ốc hoặc bản neo, chịu kéo N, cắt V theo phương x và mô men M trong mặt phẳng x. Bản thép coi là cứng.', 'Cast-in anchors with nuts or anchor plates under tension N, shear V along x and moment M in the x plane. The attachment is taken as rigid.'],
  basis: ['ACI 318-19 Chương 17 (dạng SI), cách trình bày theo AISC Design Guide 1, ấn bản 3. Hệ số φ khi không có cốt thép bổ sung.', 'ACI 318-19 Chapter 17 (SI form), in the presentation of AISC Design Guide 1, 3rd edition. φ factors without supplementary reinforcement.'],
  sections: [{ title: ['Neo', 'Anchors'], fields: [...rodFields(hooked), num('nx', 'Số hàng theo phương x (phương V)', 'Rows along x (direction of V)', 2, { integer: true, min: 1, max: 6 }), num('sx', 'Khoảng cách theo x', 'Spacing along x', 200, { show: f => f.nx > 1 }), num('ny', 'Số neo mỗi hàng theo y', 'Anchors per row along y', 2, { integer: true, min: 1, max: 6 }), num('sy', 'Khoảng cách theo y', 'Spacing along y', 200, { show: f => f.ny > 1 }), factorField] },
    { title: ['Bê tông', 'Concrete'], fields: [num('conc.fc', "f'_{c} (MPa)", "f'_{c} (MPa)", 25), num('cx1', 'Mép c_{x1} theo chiều V dương: hàng ngoài đến mép', 'Edge c_{x1} ahead of positive V: outer row to edge', 400), num('cx2', 'Mép c_{x2} phía sau (theo chiều V âm)', 'Edge c_{x2} behind (ahead of negative V)', 400), num('cy1', 'Mép bên 1', 'Side edge 1', 400), num('cy2', 'Mép bên 2', 'Side edge 2', 400), ...concrete().slice(3)] }],
  loads: [F.LOAD.N, F.LOAD.V, F.LOAD.M], cases: [hooked ? { N: 60, V: 40 } : { N: 150, V: 30 }],
  geometryErrors: i => (!hooked && i.rod.plate >= Math.min(i.nx > 1 ? i.sx : Infinity, i.ny > 1 ? i.sy : Infinity) ? ['rod.plate'] : []),
  run(ctx, i, load) {
    const r = A.rod(i.rod); const conc = castIn(i.conc); const phi = steelPhi(i.rod); const welded = !hooked && i.rod.welded === true; const { aci, k, join } = strengthLevel(ctx, i.factor); const n = i.nx * i.ny; const M = Math.abs(load.M); const xs = Array.from({ length: i.nx }, (_, q) => (q - (i.nx - 1) / 2) * i.sx); const I = i.ny * xs.reduce((a, x) => a + x * x, 0); const V = Math.abs(load.V)
    // As for the expansion anchor: positive V acts towards edge cx1, positive M pulls the rows next to cx1.
    const [ahead, behind] = load.V < 0 ? [i.cx2, i.cx1] : [i.cx1, i.cx2]; const [front, back] = load.M < 0 ? [i.cx2, i.cx1] : [i.cx1, i.cx2]
    if (M > 0 && !I) { ctx.review('moment', 'anchor', ['Neo chịu mô men', 'Anchors in bending'], ['Cần ít nhất hai hàng neo theo phương x.', 'At least two rows along x are needed.']); return {} }
    const all = xs.map(x => load.N / n + (I ? M * x / I : 0)); const pulled = all.filter(t => t > 1e-9); let nr = () => 0; let vr = () => 0; const y = { a: i.cy1, n: i.ny, s: i.sy, b: i.cy2 }
    if (pulled.length) {
      const T = i.ny * pulled.reduce((a, b) => a + b, 0); const top = Math.max(...pulled); const m = pulled.length; const first = i.nx - m; const mean = xs.slice(first).reduce((a, x) => a + x, 0) / m; const e = Math.abs(i.ny * all.slice(first).reduce((a, t, q) => a + t * xs[first + q], 0) / T - mean)
      const x = { a: front, n: m, s: i.sx, b: back + first * i.sx }
      nr = anchorTension(aci, { r, x, y, hef: i.rod.hef, conc, phi: phi[0], T: k * T, Tmax: k * top, e, eh: hooked ? i.rod.eh : 0, lead: [step('r_{t}', 'N/n + M·x/Σx^{2}', '[N] / [n] + [M] · [x] / [I]', { N: load.N, n, M, x: Math.max(...xs), I: I || 1 }, top, 'kN'), given('T', T, 'kN', '', ['tổng lực kéo của nhóm', 'tension of the group']), ...raised('T', T, k)] })
    }
    if (V > 0) vr = anchorShear(aci, { r, x: { a: ahead, n: i.nx, s: i.sx, b: behind }, y, hef: i.rod.hef, conc, phi: phi[1], hooked, welded, V: k * V, lead: [given('V', V, 'kN', '', load.V < 0 ? ['V âm: hướng về mép c_{x2}', 'negative V: acts towards edge c_{x2}'] : ['V dương: hướng về mép c_{x1}', 'positive V: acts towards edge c_{x1}']), ...raised('V', V, k)] })
    if (!aci.checks.length) aci.checks.push({ id: 'none', group: 'anchor', label: ['Neo không chịu kéo hoặc cắt', 'No tension or shear in the anchors'], demand: 0, capacity: 1, unit: '', ratio: 0, status: 'PASS', clause: '', steps: [] })
    A.anchorInteraction(aci, 'anchor', nr(), vr()); join()
    castRules(ctx, { rod: i.rod, conc: i.conc, spacing: Math.min(i.nx > 1 ? i.sx : 1e4, i.ny > 1 ? i.sy : 1e4), edge: Math.min(i.cx1, i.cx2, i.cy1, i.cy2), label: 'spacing' }); if (V > 0 && i.nx * i.ny > 1) shearNote(ctx, welded)
    ctx.rule('embed', ['h_{ef} nhỏ hơn chiều cao cấu kiện', 'h_{ef} within the member depth'], i.rod.hef, i.conc.h - 50, 'max', '')
    if (hooked) { ctx.rule('hookMin', ['e_{h} ≥ 3d_{a}', 'e_{h} ≥ 3d_{a}'], i.rod.eh, 3 * r.d, 'min', 'ACI 318-19 17.6.3.2.2'); ctx.rule('hookMax', ['e_{h} ≤ 4,5d_{a}', 'e_{h} ≤ 4.5d_{a}'], i.rod.eh, 4.5 * r.d, 'max', 'ACI 318-19 17.6.3.2.2') }
    ctx.note('Trục trung hòa của mô men lấy qua trọng tâm nhóm neo. Quy ước dấu: V dương hướng về mép c_{x1}, mô men dương gây kéo các hàng phía mép c_{x1}; giá trị âm thì ngược lại. Chưa kiểm tra: động đất (ACI 318-19 17.10), chẻ tách, bản thép.', 'The neutral axis for the moment passes through the centroid of the group. Signs: positive V acts towards edge c_{x1} and a positive moment pulls the rows next to edge c_{x1}; negative values do the opposite. Not checked: seismic design (ACI 318-19 17.10), splitting, the attachment plate.')
    return {}
  },
  figure(i, r, vi) {
    const f = F.canvas(760, 360); const Lx = i.cx1 + i.cx2 + (i.nx - 1) * i.sx; const Ly = i.cy1 + i.cy2 + (i.ny - 1) * i.sy; const k = fit(Lx, Ly, 330, 280); const v = f.view(40, 30, k)
    v.rect(0, 0, Lx, Ly, F.CONCRETE); for (let a = 0; a < i.nx; a++) for (let b = 0; b < i.ny; b++) v.bolt(Lx - i.cx1 - a * i.sx, i.cy1 + b * i.sy, i.rod.d)
    v.dimH(Ly + 6 / k, Lx - i.cx1, Lx, show(i.cx1)); f.text(40 + Lx * k / 2, 350, vi ? 'Mặt bằng, V dương hướng sang phải' : 'Plan, positive V acts to the right')
    const K = fit(500, i.conc.h, 230, 270); const q = f.view(610, 50, K); q.rect(-230, 0, 460, i.conc.h, F.CONCRETE); q.line(0, -30, 0, i.rod.hef, F.BOLT, 4); if (hooked) q.line(0, i.rod.hef, i.rod.eh + i.rod.d, i.rod.hef, F.BOLT, 4); else q.line(-i.rod.d, i.rod.hef, i.rod.d, i.rod.hef, F.BOLT, 6); q.dimV(150, 0, i.rod.hef, show(i.rod.hef)); f.text(610, 350, `M${i.rod.d}`)
    return f
  },
})
export const headedAnchor = anchorGroup(false)
export const hookedAnchor = anchorGroup(true)

import { ANCHOR_PRODUCTS, concreteField, concreteNotes, productOf, productValues, spacingAt } from './anchor-products.mjs'

// ---- post-installed mechanical expansion anchors: ACI 318-19 Chapter 17 with product data qualified to ACI 355.2 ----
const ISO_AREA = { 8: 36.6, 10: 58, 12: 84.3, 16: 157, 20: 245, 24: 353 }
/** Critical edge distance (17.9.5) and smallest edge distance (Table 17.9.2(b)) in the absence of product data, as multiples of h_ef and d_a. */
const EXPANSION = { TORQUE: { cac: 4, edge: 8 }, DISP: { cac: 4, edge: 10 }, UNDERCUT: { cac: 2.5, edge: 6 }, SCREW: { cac: 4, edge: 6, screw: true } }
const CATEGORY_PHI = { 1: 0.65, 2: 0.55, 3: 0.45 }
const groutStep = (rod, Vsa) => (rod.grout ? [step('V_{sa}', '0.80V_{sa}', '0.80 · [V]', { V: Vsa }, 0.8 * Vsa, 'kN', 'ACI 318-19 17.7.1.2.1')] : [])
/** Limits common to every post-installed anchor: k_c, concrete strength, diameter, and how shear is shared. */
function postInstalled(ctx, { rod, fc, cracked, active, rows }) {
  if (active && cracked) ctx.rule('kcMax', ['k_{c} ≤ 10 cho bê tông nứt (dạng SI, 24 theo đơn vị inch-pound)', 'k_{c} ≤ 10 for cracked concrete (SI form, 24 in inch-pound units)'], rod.kc, 10, 'max', 'ACI 318-19 17.6.2.2.2', '')
  else if (active && rod.kuncr > 12.6) ctx.review('kcUncracked', 'anchor', ['k_{c} cho bê tông không nứt', 'k_{c} for uncracked concrete'], ['k_{c} đã nhập lớn hơn 12,6, tức 30 theo đơn vị inch-pound, là giá trị lớn nhất cho bê tông không nứt đã đọc được trong tài liệu công khai. Kiểm tra lại đơn vị: công thức ở đây dùng dạng SI (24 inch-pound tương ứng 10).', 'The entered k_{c} is above 12.6, which is 30 in inch-pound units, the largest value for uncracked concrete found in public documents. Check the units: the formula here is the SI form (24 in inch-pound units is 10).'])
  else if (active && rod.kuncr > 10) ctx.note('k_{c} cho bê tông không nứt lớn hơn 10 là tích k_{c}ψ_{c,N} của báo cáo sản phẩm, chỉ dùng được cho sản phẩm đã đánh giá cả trong bê tông nứt và không nứt. Sản phẩm chỉ đánh giá cho bê tông không nứt có giới hạn 10 (ACI 318-19 17.6.2.2.2, 17.6.2.5.1(a)).', 'A k_{c} above 10 for uncracked concrete is the product k_{c}ψ_{c,N} of the report and holds only for a product qualified in both cracked and uncracked concrete. For a product qualified in uncracked concrete only the limit is 10 (ACI 318-19 17.6.2.2.2, 17.6.2.5.1(a)).')
  if (fc > 55) ctx.review('fcTests', 'anchor', ["f'_{c} lớn hơn 55 MPa", "f'_{c} above 55 MPa"], ['ACI 318-19 17.3.1 chỉ cho dùng neo lắp sau trong bê tông mạnh hơn 8000 psi (55 MPa) khi có thử nghiệm chứng minh.', 'ACI 318-19 17.3.1 allows post-installed anchors in concrete stronger than 8000 psi (55 MPa) only with tests that show acceptable performance.'])
  if (rod.d > 101.6) ctx.review('diameter', 'anchor', ['Đường kính neo lớn hơn 101,6 mm', 'Anchor diameter above 101.6 mm'], ['Phương pháp vỡ bê tông của ACI 318-19 chỉ được công nhận đến d_{a} = 4 in. (17.3.2).', 'The concrete breakout method of ACI 318-19 is accepted up to d_{a} = 4 in. (17.3.2).'])
  if (rows) shearNote(ctx, false)
}
const fieldOf = key => expansionAnchor.sections.flatMap(s => s.fields).find(f => f.key === key)
export const expansionAnchor = {
  id: 'expansion_anchor', title: ['Neo nở cơ học', 'Expansion anchors'],
  scope: ['Nhóm neo nở cơ học lắp sau (nở bằng mô men xiết hoặc bằng chuyển vị) chịu kéo N, cắt V theo phương x và mô men M trong mặt phẳng x. Cường độ kéo tuột, cấp neo và các hệ số riêng lấy từ báo cáo đánh giá sản phẩm theo ACI 355.2. Bản thép coi là cứng.', 'Post-installed mechanical expansion anchors (torque-controlled or displacement-controlled) under tension N, shear V along x and moment M in the x plane. Pullout strength, anchor category and product factors come from the evaluation report of the product to ACI 355.2. The attachment is taken as rigid.'],
  basis: ['ACI 318-19 Chương 17 (dạng SI) cho neo lắp sau, hệ số φ khi không có cốt thép bổ sung. Số liệu sản phẩm theo ACI 355.2; riêng Hilti HSA chỉ có đánh giá ETA theo EN 1992-4 nên dùng gần đúng, có ghi chú.', 'ACI 318-19 Chapter 17 (SI form) for post-installed anchors, φ factors without supplementary reinforcement. Product data to ACI 355.2; Hilti HSA has an ETA to EN 1992-4 only and is used as a noted approximation.'],
  sections: [{ title: ['Neo', 'Anchors'], fields: [
    pick('rod.product', 'Sản phẩm (điền sẵn số liệu, vẫn sửa được)', 'Product (fills the data, still editable)', 'HSL3-M16', [['', 'Nhập tay', 'Manual input'], ...ANCHOR_PRODUCTS.map(p => [p.key, p.name, p.name])], { fill: productValues }),
    pick('rod.type', 'Loại neo', 'Anchor type', 'TORQUE', [['TORQUE', 'Nở bằng mô men xiết', 'Torque-controlled'], ['DISP', 'Nở bằng chuyển vị (đóng)', 'Displacement-controlled']]),
    num('rod.d', 'Đường kính neo d_{a} (đường kính ngoài, kể cả ống nở)', 'Anchor diameter d_{a} (outside diameter, sleeve included)', 16),
    zero('rod.Ase', 'A_{se} theo sản phẩm (mm², 0: theo ren ISO của d_{a})', 'A_{se} of the product (mm², 0: ISO thread of d_{a})'),
    zero('rod.Nsa', 'Kéo đứt thép N_{sa} theo sản phẩm (kN, 0: A_{se}f_{uta})', 'Steel tension N_{sa} of the product (kN, 0: A_{se}f_{uta})'),
    num('rod.fy', 'f_{ya} (MPa)', 'f_{ya} (MPa)', 640), num('rod.fu', 'f_{uta} (MPa)', 'f_{uta} (MPa)', 800), tick('rod.ductile', 'Thép neo dẻo', 'Ductile steel element', true),
    num('rod.hef', 'Chiều sâu chôn hiệu quả h_{ef}', 'Effective embedment h_{ef}', 100),
    pick('rod.category', 'Cấp neo theo ACI 355.2', 'Anchor category (ACI 355.2)', '1', [['1', 'Cấp 1', 'Category 1'], ['2', 'Cấp 2', 'Category 2'], ['3', 'Cấp 3', 'Category 3']]),
    zero('rod.Npcr', 'Kéo tuột N_{p,cr} tại cường độ tham chiếu (kN, 0: không có)', 'Pullout N_{p,cr} at the reference strength (kN, 0: none)', 0, { show: f => f.conc.cracked }),
    zero('rod.Npun', 'Kéo tuột N_{p,uncr} tại cường độ tham chiếu (kN, 0: không có)', 'Pullout N_{p,uncr} at the reference strength (kN, 0: none)', 0, { show: f => !f.conc.cracked }),
    num('rod.fcp', 'Cường độ bê tông tham chiếu của N_{p} (MPa)', 'Reference concrete strength of N_{p} (MPa)', 17.2, { show: f => (f.conc.cracked ? f.rod.Npcr : f.rod.Npun) > 0 }),
    num('rod.ncr', "Số mũ n của (f'_{c}/f_{ref}), bê tông nứt", "Exponent n of (f'_{c}/f_{ref}), cracked", 0.5, { show: f => f.conc.cracked && f.rod.Npcr > 0 }),
    num('rod.nun', "Số mũ n của (f'_{c}/f_{ref}), bê tông không nứt", "Exponent n of (f'_{c}/f_{ref}), uncracked", 0.5, { show: f => !f.conc.cracked && f.rod.Npun > 0 }),
    zero('rod.pmax', "Giới hạn trên của (f'_{c}/f_{ref})^{n} theo sản phẩm (0: không có)", "Upper limit of (f'_{c}/f_{ref})^{n} of the product (0: none)", 0, { show: f => (f.conc.cracked ? f.rod.Npcr : f.rod.Npun) > 0 }),
    tick('rod.grout', 'Có lớp vữa đệm dưới bản thép (V_{sa} nhân 0,80)', 'Built-up grout pad under the plate (V_{sa} times 0.80)', false),
    zero('rod.Vsa', 'Cắt thép V_{sa} theo sản phẩm (kN, 0: 0,6A_{se}f_{uta})', 'Steel shear V_{sa} of the product (kN, 0: 0.6A_{se}f_{uta})'),
    tick('rod.noPullout', 'Báo cáo sản phẩm ghi kéo tuột không khống chế', 'The product report states that pullout does not govern', false, { show: f => !((f.conc.cracked ? f.rod.Npcr : f.rod.Npun) > 0) }),
    num('rod.kc', 'k_{c} cho bê tông nứt (7 nếu không có số liệu sản phẩm)', 'k_{c} for cracked concrete (7 without product data)', 7, { show: f => f.conc.cracked }),
    zero('rod.kuncr', 'k_{c} cho bê tông không nứt theo sản phẩm, ψ_{c,N} = 1 (0: k_{c} = 7 với ψ_{c,N} = 1,4)', 'k_{c} for uncracked concrete from the product, ψ_{c,N} = 1 (0: k_{c} = 7 with ψ_{c,N} = 1.4)', 0, { show: f => !f.conc.cracked }),
    tick('rod.sleeve', 'Neo có ống lót tách rời thân neo (l_{e} = 2d_{a} khi tính cắt)', 'Distance sleeve separate from the expansion sleeve (l_{e} = 2d_{a} in shear)', false, { show: f => f.rod.type === 'TORQUE' }),
    zero('rod.cac', 'Khoảng cách mép tới hạn c_{ac} (0: 4h_{ef})', 'Critical edge distance c_{ac} (0: 4h_{ef})', 0, { show: f => !f.conc.cracked }),
    num('nx', 'Số hàng theo phương x (phương V)', 'Rows along x (direction of V)', 2, { integer: true, min: 1, max: 6 }), num('sx', 'Khoảng cách theo x', 'Spacing along x', 150, { show: f => f.nx > 1 }), num('ny', 'Số neo mỗi hàng theo y', 'Anchors per row along y', 2, { integer: true, min: 1, max: 6 }), num('sy', 'Khoảng cách theo y', 'Spacing along y', 150, { show: f => f.ny > 1 }), factorField] },
  { title: ['Bê tông', 'Concrete'], fields: [concreteField(),
    num('conc.fc', "f'_{c} mẫu trụ 150 × 300 (MPa)", "f'_{c}, 150 × 300 cylinder (MPa)", 25), num('cx1', 'Mép c_{x1} theo chiều V dương: hàng ngoài đến mép', 'Edge c_{x1} ahead of positive V: outer row to edge', 200), num('cx2', 'Mép c_{x2} phía sau (theo chiều V âm)', 'Edge c_{x2} behind (ahead of negative V)', 200), num('cy1', 'Mép bên 1', 'Side edge 1', 200), num('cy2', 'Mép bên 2', 'Side edge 2', 200), num('conc.h', 'Chiều dày cấu kiện h_{a}', 'Member thickness h_{a}', 300), tick('conc.cracked', 'Bê tông có nứt ở tải trọng sử dụng', 'Concrete cracked at service load', true)] }],
  loads: [F.LOAD.N, F.LOAD.V, F.LOAD.M], cases: [{ N: 28, V: 9 }],
  // The thread area follows from d_a only for a stud of an ISO size; a sleeve anchor or another size needs A_se, or both N_sa and V_sa.
  // A_se is not larger than the gross area of d_a, anchors do not overlap, and an ASD force is never lowered on its way to strength level.
  geometryErrors: i => [...((i.rod.Ase > 0 || (i.rod.Nsa > 0 && i.rod.Vsa > 0) || (ISO_AREA[i.rod.d] && !(i.rod.type === 'TORQUE' && i.rod.sleeve))) && !(i.rod.Ase > Math.PI * i.rod.d ** 2 / 4) ? [] : ['rod.Ase']),
    ...(i.nx > 1 && i.sx <= i.rod.d ? ['sx'] : []), ...(i.ny > 1 && i.sy <= i.rod.d ? ['sy'] : []), ...(i.method === 'ASD' && i.factor < 1 ? ['factor'] : [])],
  run(ctx, i, load) {
    const rod = i.rod; const kind = EXPANSION[rod.type] ?? EXPANSION.TORQUE; const Ase = rod.Ase > 0 ? rod.Ase : ISO_AREA[rod.d] ?? 0; const r = { d: rod.d, Ase, futa: Math.min(rod.fu, 1.9 * rod.fy, 860) }
    // The library row governs installation limits and product notes only while the anchor is still that product.
    const row = productOf(rod.product); const product = row && row.d === rod.d && row.hef === rod.hef && row.type === rod.type ? row : null; const eta = product && !product.aci
    const phiC = CATEGORY_PHI[rod.category] ?? 0.45; const cracked = i.conc.cracked; const cac = rod.cac > 0 ? rod.cac : kind.cac * rod.hef; const post = cracked ? { kc: rod.kc, psi: 1, cac, phi: phiC } : rod.kuncr > 0 ? { kc: rod.kuncr, psi: 1, cac, phi: phiC } : { kc: 7, psi: 1.4, cac, phi: phiC }
    const fc = Math.min(i.conc.fc, eta ? product.fcRange[1] : 55); const conc = { ...i.conc, fc, grout: 0 }
    const { aci, k, join } = strengthLevel(ctx, i.factor); const g = 'anchor'; const nx = i.nx; const ny = i.ny; const sx = nx > 1 ? i.sx : 0; const sy = ny > 1 ? i.sy : 0; const n = nx * ny; let M = Math.abs(load.M); const V = Math.abs(load.V)
    // A positive moment pulls the rows next to edge cx1, a negative one those next to cx2.
    const [front, back] = load.M < 0 ? [i.cx2, i.cx1] : [i.cx1, i.cx2]
    // A positive shear acts towards edge cx1, a negative one towards cx2: the edge ahead of the shear is the one that breaks out.
    const [ahead, behind] = load.V < 0 ? [i.cx2, i.cx1] : [i.cx1, i.cx2]
    const xs = Array.from({ length: nx }, (_, q) => (q - (nx - 1) / 2) * sx); const I = ny * xs.reduce((a, x) => a + x * x, 0)
    if (M > 0 && !I) { ctx.review('moment', g, ['Neo chịu mô men', 'Anchors in bending'], ['Cần ít nhất hai hàng neo theo phương x để chịu mô men. Các kiểm tra còn lại chưa kể mô men này.', 'At least two rows along x are needed to carry the moment. The other checks leave this moment out.']); M = 0 }
    const all = xs.map(x => load.N / n + (I ? M * x / I : 0)); const pulled = all.filter(t => t > 1e-9); let nr = () => 0; let vr = () => 0; const y = { a: i.cy1, n: ny, s: sy, b: i.cy2 }
    if (pulled.length) {
      const T = ny * pulled.reduce((a, b) => a + b, 0); const top = Math.max(...pulled); const m = pulled.length; const first = nx - m; const mean = xs.slice(first).reduce((a, x) => a + x, 0) / m; const e = Math.abs(ny * all.slice(first).reduce((a, t, q) => a + t * xs[first + q], 0) / T - mean)
      const x = { a: front, n: m, s: sx, b: back + first * sx }
      const lead = [step('r_{t}', 'N/n + M·x/Σx^{2}', '[N] / [n] + [M] · [x] / [I]', { N: load.N, n, M, x: Math.max(...xs), I: I || 1 }, top, 'kN'), given('T', T, 'kN', '', ['tổng lực kéo của nhóm', 'tension of the group']), ...raised('T', T, k)]
      const each = k === 1 ? lead : [...lead, step('r_{t,u}', 'k·r_{t}', '[k] · [r]', { k, r: top }, k * top, 'kN')] // demand of one anchor
      aci.check('aciSteel', g, rod.Nsa > 0 ? limit(['Thân neo chịu kéo, một neo', 'Anchor steel in tension, one anchor'], rod.Nsa * 1000, rod.ductile ? 0.75 : 0.65, 'kN', 'ACI 318-19 17.6.1', [given('N_{sa}', rod.Nsa * 1000, 'kN', product?.source ?? 'ACI 355.2', ['theo báo cáo sản phẩm', 'from the product report'])]) : A.steelTension(r, ['Thân neo chịu kéo, một neo', 'Anchor steel in tension, one anchor'], rod.ductile ? 0.75 : 0.65), k * top, each)
      groupTension(aci, 'breakout', { x, y, T: k * T, Tmax: k * top, e, lead, critical: 3 * rod.hef }, (p, q, ec) => A.breakoutTension({ x: p, y: q, hef: rod.hef, fc, cracked, e: ec, post }))
      const Np = cracked ? rod.Npcr : rod.Npun
      if (Np > 0) { const n = cracked ? rod.ncr : rod.nun; const rise = Math.min((fc / rod.fcp) ** n, rod.pmax > 0 ? rod.pmax : Infinity); const Rn = Np * 1000 * rise; aci.check('pullout', g, limit(['Kéo tuột, một neo', 'Pullout, one anchor'], Rn, phiC, 'kN', 'ACI 318-19 17.6.3.2.1', [given(cracked ? 'N_{p,cr}' : 'N_{p,uncr}', Np * 1000, 'kN', product?.source ?? 'ACI 355.2', ['theo báo cáo sản phẩm', 'from the product report']), given('f_{ref}', rod.fcp, 'MPa', '', ['cường độ bê tông tham chiếu của N_{p}', 'reference concrete strength of N_{p}']), ...(rod.pmax > 0 ? [given('k_{max}', rod.pmax, '', product?.source ?? 'ACI 355.2', ["giới hạn trên của (f'_{c}/f_{ref})^{n} theo sản phẩm", "upper limit of (f'_{c}/f_{ref})^{n} of the product"])] : []), step('N_{pn}', rod.pmax > 0 ? "N_{p}·min((f'_{c}/f_{ref})^{n}; k_{max})" : "N_{p}(f'_{c}/f_{ref})^{n}", rod.pmax > 0 ? '[N] · min(([fc] / [ref])^{[n]} ; [max])' : '[N] · ([fc] / [ref])^{[n]}', rod.pmax > 0 ? { N: Np * 1000, fc, ref: rod.fcp, n, max: rod.pmax } : { N: Np * 1000, fc, ref: rod.fcp, n }, Rn, 'kN', 'ACI 318-19 17.6.3.2.1')]), k * top, each) } else if (!rod.noPullout) ctx.review('pullout', g, ['Kéo tuột', 'Pullout'], ['Chưa nhập cường độ kéo tuột của sản phẩm. Cường độ này chỉ lấy được từ thử nghiệm theo ACI 355.2 (ACI 318-19 17.6.3.2.1); hãy nhập N_{p} hoặc đánh dấu khi báo cáo ghi kéo tuột không khống chế.', 'No pullout strength of the product was entered. It can only come from tests to ACI 355.2 (ACI 318-19 17.6.3.2.1): enter N_{p}, or tick the box where the report states that pullout does not govern.']); else aci.note('Kéo tuột không kiểm tra vì báo cáo sản phẩm ghi kéo tuột không khống chế (ACI 318-19 17.6.3.2.1).', 'Pullout is not checked because the product report states that it does not govern (ACI 318-19 17.6.3.2.1).')
      if (eta && !cracked) {
        // Splitting to the ETA (EN 1992-4 7.2.1.7): N⁰ = min(pullout; cone) on the area set by c_cr,sp, with ψ_h,sp = 1.
        const cs = cac; const span = q => A.reach(q.a, q.n, q.s, q.b, cs / 1.5); const Ao = 4 * cs * cs; const area = Math.min(x.n * y.n * Ao, span(x) * span(y)); const c = Math.min(x.a, x.b, y.a, y.b)
        const cone = post.kc * post.psi * Math.sqrt(fc) * rod.hef ** 1.5; const N0 = Np > 0 ? Math.min(Np * 1000 * Math.min((fc / rod.fcp) ** (cracked ? rod.ncr : rod.nun), rod.pmax > 0 ? rod.pmax : Infinity), cone) : cone
        const ps = Math.min(1, 0.7 + 0.3 * c / cs); const pe = 1 / (1 + e / cs); const Rn = N0 * area / Ao * ps * pe
        aci.check('splitting', g, limit(['Chẻ tách bê tông (theo ETA)', 'Concrete splitting (to the ETA)'], Rn, phiC, 'kN', 'EN 1992-4 7.2.1.7', [given('c_{cr,sp}', cs, 'mm', product.source), step('N^{0}_{sp}', 'min(N_{pn}; k_{c}ψ_{c,N}√f\'_{c}·h_{ef}^{1.5})', '[N]', { N: N0 }, N0, 'kN', product.source),
          step('A_{c,N}', 'L_{x}L_{y} ≤ n·(2c_{cr,sp})^{2}', 'min([x] · [y] ; [n] · 4 · [c]^{2})', { x: span(x), y: span(y), n: x.n * y.n, c: cs }, area, 'mm²', 'EN 1992-4 7.2.1.7'), step('ψ_{s,N}', '0.7 + 0.3c/c_{cr,sp} ≤ 1', 'min(1 ; 0.7 + 0.3 · [c] / [cs])', { c, cs }, ps, '', 'EN 1992-4 7.2.1.4'), step('ψ_{ec,N}', "1/(1 + e'_{N}/c_{cr,sp})", '1 / (1 + [e] / [cs])', { e, cs }, pe, '', 'EN 1992-4 7.2.1.4'),
          step('N_{sp}', 'N^{0}_{sp}(A_{c,N}/A^{0}_{c,N})ψ_{s,N}ψ_{ec,N}', '[N] · [A] / [Ao] · [s] · [e]', { N: N0, A: area, Ao, s: ps, e: pe }, Rn, 'kN', 'EN 1992-4 7.2.1.7')]), k * T, lead)
      }
      nr = () => Math.max(...['aciSteel', 'breakout', 'pullout', 'splitting'].map(id => ratioOf(aci, id)))
    }
    if (V > 0) {
      const Vsa = rod.Vsa > 0 ? rod.Vsa * 1000 : 0.6 * r.Ase * r.futa; const Rn = rod.grout ? 0.8 * Vsa : Vsa
      const steel = limit(['Thân neo chịu cắt, một neo', 'Anchor steel in shear, one anchor'], Rn, rod.ductile ? 0.65 : 0.6, 'kN', 'ACI 318-19 17.7.1', [rod.Vsa > 0 ? given('V_{sa}', Vsa, 'kN', product?.source ?? 'ACI 355.2', ['theo báo cáo sản phẩm', 'from the product report']) : step('V_{sa}', '0.6A_{se,V}f_{uta}', '0.6 · [A] · [f]', { A: r.Ase, f: r.futa }, Vsa, 'kN', 'ACI 318-19 Eq. 17.7.1.2b'), ...groutStep(rod, Vsa)])
      vr = anchorShear(aci, { r, x: { a: ahead, n: nx, s: sx, b: behind }, y, hef: rod.hef, conc, V: k * V, lead: [given('V', V, 'kN', '', load.V < 0 ? ['V âm: hướng về mép c_{x2}', 'negative V: acts towards edge c_{x2}'] : ['V dương: hướng về mép c_{x1}', 'positive V: acts towards edge c_{x1}']), ...raised('V', V, k)], post, steel, le: rod.type === 'TORQUE' && rod.sleeve ? 2 * r.d : undefined, kcp: eta ? Math.min(product.k8, A.kcpOf(rod.hef)) : null })
    }
    if (!aci.checks.length) aci.checks.push({ id: 'none', group: g, label: ['Neo không chịu kéo hoặc cắt', 'No tension or shear in the anchors'], demand: 0, capacity: 1, unit: '', ratio: 0, status: 'PASS', clause: '', steps: [] })
    A.anchorInteraction(aci, g, nr(), vr()); join()
    postInstalled(ctx, { rod, fc: i.conc.fc, cracked, active: pulled.length > 0 || V > 0, rows: n > 1 && V > 0 })
    if (i.conc.fc > 55) ctx.note("f'_{c} lấy bằng 55 MPa khi tính bê tông: neo lắp sau trong bê tông mạnh hơn phải có thử nghiệm riêng (ACI 318-19 17.3.1).", "f'_{c} is taken as 55 MPa in the concrete checks: post-installed anchors in stronger concrete need their own tests (ACI 318-19 17.3.1).")
    // The SI coefficient is the inch-pound one divided by 2.4: reports give at most 24 (SI 10) cracked and 30 (SI 12.6) uncracked.
    if (pulled.length || V > 0) { if (post.kc > (cracked ? 10 : 12.6)) ctx.note(`k_{c} = ${show(post.kc)} lớn hơn mọi giá trị ở dạng SI (N, mm, MPa): báo cáo sản phẩm ghi k = 24 theo đơn vị inch-pound tương ứng 10 ở dạng SI. Công thức ở đây dùng dạng SI, nên nếu đây là giá trị inch-pound thì cường độ vỡ bê tông do kéo và bật ngược do cắt bị tính cao gấp khoảng 2,4 lần. Phải nhập giá trị SI của báo cáo.`.replace(/(\d)\.(\d)/, '$1,$2'), `k_{c} = ${show(post.kc)} is above every value of the SI form (N, mm, MPa): a report value of 24 in inch-pound units is 10 in SI. The formula here is the SI form, so if this is an inch-pound value, tension breakout and pryout are overstated about 2.4 times. Enter the SI value of the report.`) }
    const cmin = Math.min(i.cx1, i.cx2, i.cy1, i.cy2); const smin = Math.min(nx > 1 ? i.sx : 1e4, ny > 1 ? i.sy : 1e4)
    ctx.rule('fcMin', ["f'_{c} ≥ 17 MPa", "f'_{c} ≥ 17 MPa"], i.conc.fc, 17, 'min', 'ACI 318-19 19.2.1.1', 'MPa')
    if (product) {
      // Installation limits of the product replace the general ones of 17.9.
      const of = [`theo ${product.source}`, `to ${product.source}`]; const need = spacingAt(product, cmin)
      ctx.rule('edge', [`Khoảng cách mép ≥ c_{min} của sản phẩm (${of[0]})`, `Edge distance ≥ c_{min} of the product (${of[1]})`], cmin, product.pts[0], 'min', product.source)
      if ((nx > 1 || ny > 1) && Number.isFinite(need)) ctx.rule('spacing', [`Khoảng cách neo ≥ s_{min} của sản phẩm ứng với khoảng cách mép này (${of[0]})`, `Anchor spacing ≥ s_{min} of the product at this edge distance (${of[1]})`], smin, need, 'min', product.source)
      ctx.rule('thick', [`Chiều dày cấu kiện ≥ h_{min} của sản phẩm (${of[0]})`, `Member thickness ≥ h_{min} of the product (${of[1]})`], i.conc.h, product.hmin, 'min', product.source)
      if (eta) ctx.rule('fcRange', [`f'_{c} ≥ ${product.fcRange[0]} MPa: phạm vi C20/25 đến C50/60 của ${product.source}`, `f'_{c} ≥ ${product.fcRange[0]} MPa: range C20/25 to C50/60 of ${product.source}`], i.conc.fc, product.fcRange[0], 'min', product.source, 'MPa')
      const changed = Object.entries(productValues(product.key)).filter(([key, v]) => { const f = fieldOf(key); const now = key.split('.').reduce((o, q) => o?.[q], i); return !(f?.show && !f.show(i)) && now !== v && !(Number.isNaN(now) && v === 0) }).map(([key]) => fieldOf(key)?.label ?? [key, key])
      ctx.note(`Số liệu neo lấy từ thư viện: ${product.name}, ${product.source}. Phải đối chiếu với báo cáo hiện hành của nhà sản xuất trước khi dùng.`, `Anchor data from the library: ${product.name}, ${product.source}. Check against the current report of the manufacturer before use.`)
      if (changed.length) ctx.note(`Các giá trị đã sửa khác với thư viện: ${changed.map(c => c[0]).join('; ')}.`, `Values changed from the library: ${changed.map(c => c[1]).join('; ')}.`)
      if (!product.aci) ctx.note(`${product.source} là đánh giá theo EN 1992-4 (giá trị đặc trưng), không phải ACI 355.2 mà ACI 318-19 17.1.2 yêu cầu. Ở đây dùng gần đúng: hình học, thép N_{Rk,s} và V_{Rk,s}, kéo tuột N_{Rk,p} tại C20/25 và c_{cr,sp} lấy từ ETA; k_{c} = 7 với ψ_{c,N} = 1,4 và các hệ số φ lấy theo ACI 318-19 với cấp neo 1 (γ_{inst} = 1,0), thép coi là không dẻo. Chẻ tách gần mép kiểm tra theo dạng của EN 1992-4 với ψ_{h,sp} = 1; bật ngược do cắt lấy k_{cp} là giá trị nhỏ hơn giữa k_{8} của ETA và k_{cp} của ACI 318-19 17.7.3; f'_{c} tính toán không quá 50 MPa (C50/60).`, `${product.source} is an assessment to EN 1992-4 (characteristic values), not the ACI 355.2 qualification that ACI 318-19 17.1.2 asks for. Used here as an approximation: geometry, steel N_{Rk,s} and V_{Rk,s}, pullout N_{Rk,p} at C20/25 and c_{cr,sp} from the ETA; k_{c} = 7 with ψ_{c,N} = 1.4 and the φ factors of ACI 318-19 for category 1 (γ_{inst} = 1.0), steel taken as not ductile. Splitting near edges is checked in the form of EN 1992-4 with ψ_{h,sp} = 1; pryout uses the lower of k_{8} of the ETA and k_{cp} of ACI 318-19 17.7.3; f'_{c} is limited to 50 MPa (C50/60).`)
      if (product.uncrackedOnly && cracked) ctx.review('crackedProduct', g, ['Sản phẩm trong bê tông nứt', 'Product in cracked concrete'], [`${product.name} chỉ được đánh giá cho bê tông không nứt (${product.source}). Hãy chọn sản phẩm có đánh giá cho bê tông nứt hoặc chứng minh bê tông không nứt.`, `${product.name} is assessed for uncracked concrete only (${product.source}). Choose a product assessed for cracked concrete, or show that the concrete stays uncracked.`])
    } else {
      if (row) ctx.note(`Đường kính, chiều sâu chôn hoặc loại neo đã sửa khác với ${row.name}: không dùng giới hạn lắp đặt và ghi chú của sản phẩm này nữa, các số liệu còn lại là số liệu nhập tay.`, `The diameter, embedment or type was changed from ${row.name}: the installation limits and notes of that product no longer apply, and the remaining data count as manual input.`)
      if (nx > 1 || ny > 1) ctx.rule('spacing', kind.screw ? ['Khoảng cách neo ≥ max(0,6h_{ef}; 6d_{a})', 'Anchor spacing ≥ max(0.6h_{ef}; 6d_{a})'] : ['Khoảng cách neo ≥ 6d_{a}', 'Anchor spacing ≥ 6d_{a}'], smin, kind.screw ? Math.max(0.6 * rod.hef, 6 * r.d) : 6 * r.d, 'min', 'ACI 318-19 Table 17.9.2(a)')
      if (kind.screw) { ctx.rule('screwMin', ['h_{ef} ≥ max(5d_{a}; 38 mm) của vít neo', 'h_{ef} ≥ max(5d_{a}; 38 mm) for a screw anchor'], rod.hef, Math.max(5 * r.d, 38), 'min', 'ACI 318-19 17.3.4'); ctx.rule('screwMax', ['h_{ef} ≤ 10d_{a} của vít neo', 'h_{ef} ≤ 10d_{a} for a screw anchor'], rod.hef, 10 * r.d, 'max', 'ACI 318-19 17.3.4') }
      ctx.rule('edge', [`Khoảng cách mép ≥ ${kind.edge}d_{a} khi không có số liệu sản phẩm`, `Edge distance ≥ ${kind.edge}d_{a} without product data`], cmin, kind.edge * r.d, 'min', 'ACI 318-19 Table 17.9.2(b)')
      ctx.rule('embed', ['h_{ef} ≤ max(2h_{a}/3; h_{a} − 100)', 'h_{ef} ≤ max(2h_{a}/3; h_{a} − 100)'], rod.hef, Math.max(2 * i.conc.h / 3, i.conc.h - 100), 'max', 'ACI 318-19 17.9.4')
    }
    concreteNotes(ctx, i)
    ctx.note('Trục trung hòa của mô men lấy qua trọng tâm nhóm neo. Quy ước dấu: V dương hướng về mép c_{x1}, V âm hướng về mép c_{x2} (vỡ bê tông do cắt kiểm tra với mép ở phía lực cắt hướng tới); mô men dương gây kéo các hàng neo phía mép c_{x1}, mô men âm gây kéo các hàng phía mép c_{x2}, không phụ thuộc dấu của V. Bê tông thường (λ_{a} = 1); trong bê tông nứt, sản phẩm phải được đánh giá cho bê tông nứt theo ACI 355.2 và vết nứt phải được khống chế bằng cốt thép bố trí theo ACI 318-19 24.3.2 hoặc cốt thép bó tương đương (17.6.2.5.2). Khoảng cách, mép và chiều dày nhỏ hơn giới hạn trên chỉ dùng được khi báo cáo sản phẩm cho phép; khoảng cách mép còn không nhỏ hơn lớp bê tông bảo vệ và hai lần cỡ hạt cốt liệu lớn nhất. Chưa kiểm tra: động đất (ACI 318-19 17.10), tải dài hạn, tải mỏi chu kỳ lớn và va đập (17.1.4), bản thép, cánh tay đòn khi có lớp đệm. Lắp đặt: theo hướng dẫn của nhà sản xuất, người lắp đủ năng lực, có giám sát (ACI 318-19 17.2.5, 26.7.2, 26.13.1.5); không tháo ra lắp lại neo cơ học (17.1.3).', 'The neutral axis for the moment passes through the centroid of the group. Sign convention: a positive V acts towards edge c_{x1}, a negative V towards edge c_{x2} (shear breakout is checked at the edge the shear acts towards); a positive moment pulls the rows next to edge c_{x1}, a negative one those next to edge c_{x2}, whatever the sign of V. Normalweight concrete (λ_{a} = 1); in cracked concrete the product must be qualified for cracked concrete to ACI 355.2, and cracking must be controlled by reinforcement distributed to ACI 318-19 24.3.2 or equivalent confinement (17.6.2.5.2). Spacing, edge distance and thickness below the limits above are allowed only where the product report gives them; the edge distance is also not less than the cover and twice the largest aggregate size. Not checked: seismic design (ACI 318-19 17.10), sustained load, high-cycle fatigue and impact (17.1.4), the attachment plate, a lever arm over a levelling layer. Installation: to the manufacturer\'s instructions, by qualified installers and with inspection (ACI 318-19 17.2.5, 26.7.2, 26.13.1.5); mechanical anchors are not removed and reset (17.1.3).')
    return {}
  },
  figure(i, r, vi) {
    const f = F.canvas(760, 360); const nx = i.nx; const sx = nx > 1 ? i.sx : 0; const sy = i.ny > 1 ? i.sy : 0; const Lx = i.cx1 + i.cx2 + (nx - 1) * sx; const Ly = i.cy1 + i.cy2 + (i.ny - 1) * sy; const d = i.rod.d; const h = i.conc.h; const hef = Math.min(i.rod.hef, h)
    const k = fit(Lx, Ly, 290, 250); const v = f.view(60, 30, k); const low = Ly + 6 / k
    v.rect(0, 0, Lx, Ly, F.CONCRETE); for (let a = 0; a < nx; a++) for (let b = 0; b < i.ny; b++) v.bolt(Lx - i.cx1 - a * sx, i.cy1 + b * sy, d)
    v.dimH(low, Lx - i.cx1, Lx, `cx1 = ${show(i.cx1)}`); if (nx > 1) v.dimH(low, Lx - i.cx1 - sx, Lx - i.cx1, show(sx)); v.dimH(low, 0, i.cx2, `cx2 = ${show(i.cx2)}`)
    v.dimV(-8 / k, 0, i.cy1, show(i.cy1), -1); if (i.ny > 1) v.dimV(-8 / k, i.cy1, i.cy1 + sy, show(sy), -1); v.dimV(-8 / k, Ly - i.cy2, Ly, show(i.cy2), -1)
    f.text(60 + Lx * k / 2, 350, vi ? 'Mặt bằng, V dương hướng sang phải (về mép cx1)' : 'Plan, positive V acts to the right (towards cx1)')
    // Section along x through one line of anchors, with the true length of the concrete.
    const up = 2 * d; const K = fit(Lx, h + up, 230, 250); const q = f.view(440, 40 + up * K, K); q.rect(0, 0, Lx, h, F.CONCRETE)
    for (let a = 0; a < nx; a++) {
      const x = Lx - i.cx1 - a * sx; q.rect(x - d / 2, -up, d, up + hef, F.BOLT)
      if (i.rod.type === 'UNDERCUT') q.poly([[x - 0.5 * d, hef - 1.8 * d], [x + 0.5 * d, hef - 1.8 * d], [x + 1.05 * d, hef - 0.5 * d], [x + 1.05 * d, hef], [x - 1.05 * d, hef], [x - 1.05 * d, hef - 0.5 * d]], F.BOLT)
      else if (i.rod.type === 'SCREW') for (let z = hef - 0.4 * d; z > 0.3 * hef; z -= 0.6 * d) q.line(x - 0.65 * d, z, x + 0.65 * d, z - 0.25 * d, F.INK, 1.2)
      else q.poly([[x - 0.5 * d, hef - 1.6 * d], [x + 0.5 * d, hef - 1.6 * d], [x + 0.85 * d, hef], [x - 0.85 * d, hef]], F.BOLT)
    }
    q.dimV(-8 / K, 0, h, `ha = ${show(h)}`, -1); q.dimV(Lx + 8 / K, 0, hef, `hef = ${show(i.rod.hef)}`)
    f.text(440 + Lx * K / 2, 350, `${vi ? 'Mặt cắt' : 'Section'}, da = ${show(d)}`)
    return f
  },
}

// Shared by the other anchorage calculators.
export { CATEGORY_PHI, ISO_AREA, anchorShear, anchorTension, baseFigure, checkPart, groupTension, groutStep, postInstalled, wholeGroup, columnBase, concrete, factorField, plateBase, raised, ratioOf, rodFields, runBase, shearFields, strengthLevel }
