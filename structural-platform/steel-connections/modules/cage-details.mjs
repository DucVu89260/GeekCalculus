/**
 * Explanation of the pedestal reinforcement around the anchors: which bars and tie legs count, which do not and why, with the formula,
 * the numbers and the source of every condition. It only presents what `anchorBars` and `tieAnchors` of pedestal.mjs found and the
 * strengths the anchor checks used; nothing is decided here.
 *
 * Lines: { kind: 'heading' | 'text', value }, { kind: 'table', head, rows }, { kind: 'step', step }, { kind: 'figure', title, ...canvas }.
 */
import { given, step } from '../engine/core.mjs'
import * as F from './base.mjs'

const YES = '#1b7f4d'; const NO = '#b3261e'; const SURFACE = '#1f2f45'; const ZONE = '#355e86'
const same = (a, b) => Math.abs(a - b) < 0.05
/** Marks of the groups: 1, 2, 3 for bars and A, B, C for tie legs. */
const letter = k => String.fromCharCode(65 + k)

/** Bars that are mirror images of each other, nearest to an anchor first. `best` is the nearest anchor for which the bar counts, or the nearest one. */
export function barGroups(b) {
  const groups = []
  for (const pair of b.pairs) {
    const blocked = b.hooked && !b.tied && b.corner(pair[0]); const near = [...pair].sort((p, q) => p.r - q.r); const ok = blocked ? [] : near.filter(q => q.ok); const best = ok[0] ?? near[0]
    const old = groups.find(g => same(Math.abs(g.best.x), Math.abs(best.x)) && same(Math.abs(g.best.y), Math.abs(best.y)))
    if (old) old.bars.push(pair[0]); else groups.push({ best, serves: ok.length, blocked, corner: b.corner(pair[0]), counted: ok.length > 0, bars: [pair[0]] })
  }
  return groups.sort((p, q) => p.best.r - q.best.r).map((g, k) => ({ ...g, mark: String(k + 1) }))
}
/** Tie legs of one line of anchors, by layer and by distance from the anchors. */
export function legGroups(t) {
  const groups = []
  for (const pair of t.pairs) {
    const near = [...pair].sort((p, q) => p.off - q.off); const ok = near.filter(q => q.ok); const best = ok[0] ?? near[0]
    const old = groups.find(g => same(g.best.z, best.z) && same(g.best.off, best.off) && g.best.edge === best.edge && g.serves === ok.length)
    if (old) old.legs.push(best.v); else groups.push({ best, serves: ok.length, counted: ok.length > 0, legs: [best.v] })
  }
  const lines = [...new Set(groups.map(g => g.best.off.toFixed(1)))].sort((a, b) => a - b)
  return groups.map(g => ({ ...g, mark: letter(lines.indexOf(g.best.off.toFixed(1))) })).sort((p, q) => p.best.z - q.best.z || p.best.off - q.best.off)
}

export function cageDetails(i, grid, b, trace, { vi, n: format }) {
  const m = (a, c) => (vi ? a : c); const n = (v, d = 0) => format(v, d); const { cage: c, conc } = i; const hef = i.rod.hef
  const text = value => ({ kind: 'text', value }); const head = value => ({ kind: 'heading', value }); const line = s => ({ kind: 'step', step: s }); const table = (h, rows) => ({ kind: 'table', head: h, rows })
  const sign = ok => (ok ? '✓' : '✗') /* after a no-break space */; const blocks = []; const add = (...lines) => blocks.push(...lines.flat().filter(Boolean))
  const own = s => (s.label === 'n_{s}' ? { ...s, clause: m('Giả thiết, dựa trên ACI 318-19 17.2.1', 'Assumption, based on ACI 318-19 17.2.1') } : s.label === 'T_{r}' ? { ...s, clause: m('Giả thiết (cân bằng mô men), dựa trên ACI 318-19 R17.5.2.1', 'Assumption (moment equilibrium), based on ACI 318-19 R17.5.2.1') } : s.label === 'z' ? { ...s, clause: m('Giả thiết', 'Assumption') } : s)
  const ratio = v => n(v, 3); const pm = v => (Math.abs(v) < 0.5 ? '0' : `±${n(Math.abs(v))}`)

  add(text(m('Cốt thép chỉ được dùng thay bê tông vỡ khi nằm đủ gần neo và neo đủ chiều dài ở cả hai phía mặt vỡ. Mặt vỡ đi từ đầu neo (khi kéo) hoặc từ thân neo ở mặt bê tông (khi cắt) với độ dốc 1:1,5. Các bảng dưới xét từng thanh; kích thước ghi bằng mm.',
    'Reinforcement may replace concrete breakout only where it lies close enough to an anchor and is developed on both sides of the breakout surface. The surface runs at a slope of 1 in 1.5 from the anchor head (tension) or from the anchor at the concrete surface (shear). The tables below go through every bar; dimensions in mm.')))

  if (i.method === 'ASD') add(text(m(`Lực kéo và lực cắt trong phần này đã nhân ${n(i.factor, 2)} để về mức cường độ của ACI 318.`, `Tension and shear in this part are already multiplied by ${n(i.factor, 2)} to reach the strength level of ACI 318.`)))

  // ---- bars in tension ----
  const d = b.d; const groups = barGroups(b); const limit = 0.5 * hef; const needed = b.hooked ? 'l_{dh}' : 'l_{d}'; const t = trace.get('tension')
  add(head(m('Thép dọc chịu kéo: thanh nào được tính', 'Longitudinal bars in tension: which bars count')))
  add(line(given('c_{b}', Math.min(b.clear + c.db / 2, b.spacing / 2), 'mm', 'ACI 318-19 25.4.2.4', m('min(c_{c} + d_{tie} + d_{bar}/2; nửa bước thanh)', 'min(c_{c} + d_{tie} + d_{bar}/2; half the bar spacing)'))),
    line(given('(c_{b} + K_{tr})/d_{bar}', d.conf, '', 'ACI 318-19 25.4.2.4', m('không quá 2,5; lấy K_{tr} = 0, thiên về an toàn', 'not above 2.5; K_{tr} = 0, on the safe side'))),
    line(given('ψ_{s}', d.size, '', 'ACI 318-19 Table 25.4.2.5', m('0,8 cho thanh đến 19 mm (No. 6), 1,0 cho thanh lớn hơn', '0.8 up to 19 mm (No. 6), 1.0 for larger bars'))),
    line(given('ψ_{g}', d.grade, '', 'ACI 318-19 Table 25.4.2.5', m('1,0 khi f_{y} ≤ 420; 1,15 khi ≤ 550; 1,3 khi lớn hơn', '1.0 for f_{y} ≤ 420; 1.15 up to 550; 1.3 above'))),
    line(d.straight))
  if (b.hooked) add(line(given('ψ_{r}', d.pr, '', 'ACI 318-19 Table 25.4.3.2', m(`1,0 khi bước thanh ≥ 6d_{bar}, nếu không 1,6 (không xét A_{th} ≥ 0,4A_{hs}); ở đây s = ${n(b.spacing)}`, `1.0 for a spacing ≥ 6d_{bar}, else 1.6 (A_{th} ≥ 0.4A_{hs} is not considered); here s = ${n(b.spacing)}`))),
    line(given('ψ_{o}', d.po, '', 'ACI 318-19 Table 25.4.3.2', m(`1,0 khi lớp bảo vệ bên ≥ 63,5 mm, nếu không 1,25; ở đây ${n(b.clear)}`, `1.0 for a side cover ≥ 63.5 mm, else 1.25; here ${n(b.clear)}`))),
    line(given('ψ_{c}', d.pc, '', 'ACI 318-19 Table 25.4.3.2', m("f'_{c}/103,4 + 0,6 khi f'_{c} < 41,4 MPa, nếu không 1,0", "f'_{c}/103.4 + 0.6 for f'_{c} < 41.4 MPa, else 1.0"))), line(d.hook))
  const why = (g, rods) => {
    if (g.counted) return m(`Được tính, cho ${g.serves}/${rods} neo`, `Counts, for ${g.serves} of ${rods} anchors`)
    const q = g.best; const out = []
    if (q.r > limit + 1e-9) out.push(m('quá xa neo', 'too far from the anchors'))
    if (q.top < b.need - 1e-9) out.push(m(`phía trên thiếu ${n(b.need - q.top)}`, `${n(b.need - q.top)} short above`))
    if (q.bottom < d.ld - 1e-9) out.push(m(`phía dưới thiếu ${n(d.ld - q.bottom)}`, `${n(d.ld - q.bottom)} short below`))
    if (g.blocked) out.push(m('móc ở góc thiếu đai ôm (25.4.3.4)', 'corner hook without the ties of 25.4.3.4'))
    return m(`Không tính: ${out.join('; ')}`, `Does not count: ${out.join('; ')}`)
  }
  add(table([m('Thanh', 'Bar'), m('Vị trí', 'Position'), `r ≤ 0.5h_{ef} = ${n(limit)}`.replace('0.5', m('0,5', '0.5')), `l_{top} = h_{ef} − r/${m('1,5', '1.5')} − c_{c} ≥ ${needed} = ${n(b.need)}`, `l_{bot} = h_{a} − h_{ef} + r/${m('1,5', '1.5')} + l_{f} ≥ l_{d} = ${n(d.ld)}`, m('Kết luận', 'Result')],
    groups.map(g => { const q = g.best; return [`${g.mark} (× ${g.bars.length})`, `x = ${pm(q.x)}, y = ${pm(q.y)}${g.corner ? m(', góc', ', corner') : ''}`,
      `√(${n(Math.abs(q.x - q.a))}^{2} + ${n(Math.abs(q.y - q.b))}^{2}) = ${n(q.r)} ${sign(q.r <= limit + 1e-9)}`, `${n(hef)} − ${n(q.r)}/${m('1,5', '1.5')} − ${n(c.cover)} = ${n(q.top)} ${sign(q.top >= b.need - 1e-9)}`,
      `${n(conc.h)} − ${n(hef)} + ${n(q.r)}/${m('1,5', '1.5')} + ${n(c.down)} = ${n(q.bottom)} ${sign(q.bottom >= d.ld - 1e-9)}`, why(g, grid.n)] })))
  add(text(m('r là khoảng cách tim thanh đến tim neo gần nhất, hoặc đến neo gần nhất mà thanh được tính. Mỗi thanh được xét với từng neo.' + (b.hooked ? ' Móc của các thanh không ở góc phải quay vào trong bệ; móc ở góc coi là nằm dọc mặt bệ.' : ''), 'r is the distance from the bar axis to the nearest anchor axis, or to the nearest anchor the bar counts for. Every bar is checked against every anchor.' + (b.hooked ? ' Hooks of bars that are not at a corner have to turn into the pedestal; corner hooks are taken to lie along a face.' : ''))))
  const figureT = tensionFigure(i, grid, b, groups, { m, n }); add(figureT)
  const φNs = b.state.phi * b.state.Rn
  if (b.served) {
    const from = b.steps.findIndex(s => s.label === 'n'); add(b.steps.slice(from).map(own).map(line), text(m(`n_{s}: các neo chịu kéo bằng nhau, nên mỗi nhóm con a_{i} trong ${grid.n} neo phải đủ thanh trong tầm với để nhận phần a_{i}/n_{a} của lực. Nhóm con bất lợi nhất có ${b.share.anchors} neo và ${b.share.bars} thanh.`, `n_{s}: the anchors are pulled equally, so every part of a_{i} out of ${grid.n} anchors needs enough bars within reach for its share a_{i}/n_{a} of the force. The worst part has ${b.share.anchors} anchor(s) and ${b.share.bars} bar(s).`)),
      line(b.state.steps.at(-1)), line(step('φN_{n}', '0.75N_{n}', '0.75 · [N]', { N: b.state.Rn }, φNs, 'kN', 'ACI 318-19 17.5.3')))
  } else { const cornersOnly = b.byCorner && groups.every(g => g.corner || g.best.r > limit); add(text(m(cornersOnly ? 'Chỉ các thanh góc ở đủ gần neo, mà móc ở góc không được tính: thép dọc không thay được chóp bê tông.' : 'Có neo không có thanh nào đạt đủ các điều kiện trên: thép dọc không thay được chóp bê tông.', cornersOnly ? 'Only corner bars are close enough to the anchors, and their hooks do not count: the bars cannot replace concrete breakout.' : 'Some anchor has no bar that meets all the conditions above: the bars cannot replace concrete breakout.')), advice(b, groups, { m, n, hef, conc, c })) }
  if (!t) add(text(m('Các tổ hợp đã nhập không có lực kéo nhổ, nên khả năng này chưa dùng trong kiểm tra nào.', 'None of the load cases has uplift, so no check uses this strength.')))
  else {
    const rc = t.demand / t.concrete; const rs = b.served ? t.T / φNs : null
    add(line(given('T', t.T, 'kN', '', m(`lực kéo cả nhóm neo, tổ hợp ${t.case}`, `tension of the anchor group, combination ${t.case}`))), line(given('φN_{cbg}', t.concrete, 'kN', 'ACI 318-19 17.6.2', t.parts > 1 ? m('chóp bê tông của phần neo bất lợi nhất', 'concrete breakout of the worst part of the group') : m('chóp bê tông, không kể thép dọc', 'concrete breakout, without the bars'))),
      text(rs === null ? m(`Kiểm tra theo chóp bê tông: tỉ số ${ratio(rc)}.`, `The check uses concrete breakout: ratio ${ratio(rc)}.`) : m(`Tỉ số theo thép dọc ${ratio(rs)}, theo chóp bê tông ${ratio(rc)}. ACI cho phép dùng một trong hai, không cộng: kiểm tra dùng ${t.used ? 'thép dọc' : 'chóp bê tông'} vì tỉ số nhỏ hơn.`, `Ratio with the bars ${ratio(rs)}, with concrete breakout ${ratio(rc)}. ACI allows either one, not the sum: the check uses ${t.used ? 'the bars' : 'concrete breakout'}, which gives the lower ratio.`)))
  }

  // ---- ties in shear ----
  const shear = ['shearBreakout', 'shearBreakoutBack', 'shearBreakoutSide', 'shearBreakoutSideBack'].filter(id => trace.get(id)?.ties).map(id => [id, trace.get(id)])
  add(head(m('Đai chịu cắt: nhánh đai nào được tính', 'Ties in shear: which tie legs count')))
  if (!shear.length) add(text(i.shear === 'FRICTION' ? m('Lực cắt truyền bằng ma sát: neo và đai không nhận lực cắt này.', 'Shear is carried by friction: anchors and ties take none of it.') : m('Các tổ hợp đã nhập không có lực cắt.', 'None of the load cases has shear.')))
  else {
    const gov = shear.reduce((p, q) => (share(q[1]) > share(p[1]) ? q : p)); const one = shear[0][1].ties
    add(text(m(`Đai làm việc như móc neo ở hai đầu: mỗi nhánh cần l_{dh} ở cả phía mép (l_{1}) và phía trong (l_{2}). Chỉ xét các lớp đai cách đỉnh bệ không quá ${n(one.top)} mm${one.deep ? `; ${one.deep} lớp sâu hơn không tính` : ''}. e là khoảng cách từ nhánh đến tim neo, z_{i} là độ sâu của lớp đai, b là chiều dài bệ theo phương của nhánh.`, `A tie works as a bar hooked at both ends: each leg needs l_{dh} on the edge side (l_{1}) and on the inner side (l_{2}). Only layers within ${n(one.top)} mm of the pedestal top are considered${one.deep ? `; ${one.deep} deeper layer(s) are left out` : ''}. e is the distance from the leg to the anchor axis, z_{i} the depth of the layer and b the pedestal length along the leg.`)))
    const factors = q => { const { d, above } = q.pairs[0][0]; return [line(given('ψ_{r}', d.pr, '', 'ACI 318-19 Table 25.4.3.2', m(`1,0 khi s ≥ 6d_{tie}, nếu không 1,6 (không xét A_{th} ≥ 0,4A_{hs}); s là khoảng cách nhỏ nhất giữa các lớp đai hoặc giữa các nhánh, ở đây ${n(q.spacing)}`, `1.0 for s ≥ 6d_{tie}, else 1.6 (A_{th} ≥ 0.4A_{hs} is not considered); s is the smallest spacing of tie layers or of legs, here ${n(q.spacing)}`))),
      line(given('ψ_{o}', d.po, '', 'ACI 318-19 Table 25.4.3.2', m(`1,0 khi bê tông phủ trên đai ≥ 6d_{tie}, nếu không 1,25; lớp trên cùng có ${n(above)}`, `1.0 for a cover above the tie ≥ 6d_{tie}, else 1.25; the top layer has ${n(above)}`))),
      line(given('ψ_{c}', d.pc, '', 'ACI 318-19 Table 25.4.3.2', m("f'_{c}/103,4 + 0,6 khi f'_{c} < 41,4 MPa, nếu không 1,0", "f'_{c}/103.4 + 0.6 for f'_{c} < 41.4 MPa, else 1.0"))), line(d.hook)] }
    let printed = null
    for (const [id, s] of shear) {
      const q = s.ties; const rows = legGroups(q); const main = id === gov[0]
      add(head(`${m('Đai thay cho', 'Ties in place of')}: ${lower(s.label[vi ? 0 : 1])}, c_{a1} = ${n(s.ca1)}`))
      add(line(step('e_{max}', 'min(0.5c_{a1}; 0.3c_{a2})', 'min(0.5 · [a] ; 0.3 · [b])', { a: q.ca1, b: q.ca2 }, q.near, 'mm', 'ACI 318-19 R17.5.2.1(b)')))
      if (q.pairs.length && printed !== q.spacing) { add(factors(q)); printed = q.spacing }
      const reason = g => { if (g.counted) return m(`Được tính, cho ${g.serves}/${q.at.length} neo`, `Counts, for ${g.serves} of ${q.at.length} anchors`); const p = g.best; const out = []
        if (p.off > q.near + 1e-9) out.push(m('quá xa neo', 'too far from the anchors')); if (p.front < p.d.ldh - 1e-9) out.push(m(`phía mép thiếu ${n(p.d.ldh - p.front)}`, `${n(p.d.ldh - p.front)} short on the edge side`)); if (p.back < p.d.ldh - 1e-9) out.push(m(`phía trong thiếu ${n(p.d.ldh - p.back)}`, `${n(p.d.ldh - p.back)} short on the inner side`))
        if (p.edge && c.cover < 63.5 && p.above < 63.5) out.push(m('móc ở góc thiếu lớp bảo vệ 63,5 mm (25.4.3.4)', 'corner hook with less than 63.5 mm of cover (25.4.3.4)'))
        return m(`Không tính: ${out.join('; ')}`, `Does not count: ${out.join('; ')}`) }
      if (!rows.length) add(text(m(`Không có lớp đai nào trong ${n(q.top)} mm từ đỉnh bệ.`, `No tie layer lies within ${n(q.top)} mm of the pedestal top.`)))
      else add(table([m('Nhánh', 'Leg'), 'z_{i}', `e ≤ ${n(q.near, 1)}`, `l_{1} = c_{a1} − √(e^{2} + z_{i}^{2})/${m('1,5', '1.5')} − c_{c}`, 'l_{2} = b − 2c_{c} − l_{1}', 'l_{dh}', m('Kết luận', 'Result')],
        rows.map(g => { const p = g.best; return [`${g.mark} (× ${g.legs.length})`, n(p.z), `${n(p.off, 1)} ${sign(p.off <= q.near + 1e-9)}`, `${n(q.ca1)} − ${n(Math.hypot(p.off, p.z))}/${m('1,5', '1.5')} − ${n(c.cover)} = ${n(p.front)} ${sign(p.front >= p.d.ldh - 1e-9)}`, `${n(q.length)} − ${n(2 * c.cover)} − ${n(p.front)} = ${n(p.back)} ${sign(p.back >= p.d.ldh - 1e-9)}`, n(p.d.ldh), reason(g)] })))
      if (main && rows.length) add(shearFigure(i, grid, q, rows, { m, n }))
      if (q.none) add(text(m('Có neo không có nhánh đai nào đạt đủ các điều kiện trên: đai không thay được bê tông.', 'Some anchor has no leg that meets all the conditions above: the ties cannot replace the concrete.')), moved(q, rows, { m, n }))
      else { const from = q.steps.findIndex(k => k.label === 'n'); const steps = main ? [...q.steps.slice(from), ...q.demand(s.D)] : [...q.steps.slice(from + 1), q.demand(s.D).at(-1)]; add(steps.map(own).map(line), line(step('φV_{n}', '0.75V_{n}', '0.75 · [V]', { V: q.Rn }, q.phi * q.Rn, 'kN', 'ACI 318-19 17.5.3'))) }
      const rc = s.D / s.concrete; const rt = q.none ? null : s.D * q.raise / (q.phi * q.Rn)
      add(line(given('φV_{cbg}', s.concrete, 'kN', 'ACI 318-19 17.7.2', m(`bê tông vỡ do cắt, lực cắt ${n(s.D / 1000, 2)} kN, tổ hợp ${s.case}`, `concrete breakout in shear, shear ${n(s.D / 1000, 2)} kN, combination ${s.case}`))),
        text(rt === null ? m(`Kiểm tra theo bê tông: tỉ số ${ratio(rc)}.`, `The check uses the concrete: ratio ${ratio(rc)}.`) : m(`Tỉ số theo đai ${ratio(rt)}, theo bê tông ${ratio(rc)}: kiểm tra dùng ${s.used ? 'đai' : 'bê tông'} vì tỉ số nhỏ hơn.`, `Ratio with the ties ${ratio(rt)}, with the concrete ${ratio(rc)}: the check uses ${s.used ? 'the ties' : 'the concrete'}, which gives the lower ratio.`)))
    }
  }

  // ---- sources ----
  const CODE = m('Điều khoản bắt buộc', 'Code provision'); const NOTE = m('Chú giải, không bắt buộc', 'Commentary, not mandatory'); const GUIDE = m('Tài liệu hướng dẫn', 'Design guide'); const OWN = m('Giả thiết của phần mềm', 'Assumption of this software')
  add(head(m('Căn cứ của từng quy định', 'Where each rule comes from')), table([m('Quy định', 'Rule'), m('Nguồn', 'Source'), m('Loại', 'Kind')], [
    [m('Dùng cốt thép thay bê tông vỡ khi neo đủ ở hai phía mặt vỡ; không cộng hai khả năng', 'Reinforcement developed on both sides of the surface replaces breakout; the two are not added'), 'ACI 318-19 17.5.2.1', CODE],
    [m('φ = 0,75 cho cốt thép neo', 'φ = 0.75 for anchor reinforcement'), 'ACI 318-19 17.5.2.1.1, 17.5.3', CODE],
    [m('Chiều dài neo thẳng và có móc; móc ở đầu tự do cần lớp bảo vệ 63,5 mm hoặc đai ôm', 'Straight and hooked development; hooks at a free end need 63.5 mm of cover or enclosing ties'), 'ACI 318-19 25.4.2, 25.4.3', CODE],
    [m('f_{y} tính toán không quá 550 MPa', 'Design f_{y} not above 550 MPa'), 'ACI 318-19 Table 20.2.2.4(a)', CODE],
    [m('Thép dọc hữu hiệu khi cách neo không quá 0,5h_{ef}', 'Bars within 0.5h_{ef} of an anchor are effective'), 'ACI 318-19 R17.5.2.1(a)', NOTE],
    [m('Nhánh đai hữu hiệu khi cách neo không quá min(0,5c_{a1}; 0,3c_{a2})', 'Tie legs within min(0.5c_{a1}; 0.3c_{a2}) of an anchor are effective'), 'ACI 318-19 R17.5.2.1(b)', NOTE],
    [m('Lực trong đai lớn hơn V vì đai nằm thấp hơn lực cắt', 'The force in the ties is larger than V, as they lie below it'), 'ACI 318-19 R17.5.2.1', NOTE],
    [m('Tính l_{top}, l_{bot} từ giao điểm của thanh với mặt vỡ dốc 1:1,5', 'l_{top} and l_{bot} from where the bar crosses the 1 in 1.5 surface'), 'DG1 Example 4.7-15', GUIDE],
    [m('T_{r} = V(1 + e_{s}/z) với cánh tay đòn z = 0,85·min(2h_{ef}; 2c_{a1}); ACI không cho công thức', 'T_{r} = V(1 + e_{s}/z) with the lever arm z = 0.85·min(2h_{ef}; 2c_{a1}); ACI gives no formula'), '—', OWN],
    [m('Chỉ tính đai trong 127 mm từ đỉnh bệ: mượn vùng bố trí đai của 10.7.6.1.5, điều này không giới hạn đai làm cốt thép neo', 'Only ties within 127 mm of the top count: the zone is borrowed from 10.7.6.1.5, which does not limit anchor reinforcement'), 'ACI 318-19 10.7.6.1.5', OWN],
    [m('Số thanh n_{s} theo nhóm neo con bất lợi nhất', 'Number of bars n_{s} from the worst part of the anchor group'), 'ACI 318-19 17.2.1', OWN],
    [m('l_{1}, l_{2} tính từ mặt nón dốc 1:1,5 quanh neo ở mặt bê tông', 'l_{1} and l_{2} from a 1 in 1.5 cone about the anchor at the surface'), 'ACI 318-19 R17.5.2.1(b)', OWN],
    [m('Đai ở mép bên chịu toàn bộ V dù lực chạy song song mép', 'Ties at a side edge take the whole V although it runs along the edge'), '—', OWN],
    [m('Móc của thanh không ở góc quay vào trong bệ nên không cần đai ôm của 25.4.3.4', 'Hooks of bars not at a corner turn into the pedestal, so the ties of 25.4.3.4 are not needed'), 'ACI 318-19 25.4.3.4', OWN],
    [m('Bỏ qua A_{th} khi lấy ψ_{r}, thiên về an toàn', 'A_{th} is ignored in ψ_{r}, on the safe side'), 'ACI 318-19 Table 25.4.3.2', OWN],
    [m('Cốt thép không phủ epoxy, bê tông thường: ψ_{e} = λ = 1', 'Uncoated bars, normalweight concrete: ψ_{e} = λ = 1'), 'ACI 318-19 Table 25.4.2.5, 25.4.3.2', OWN],
    [m('K_{tr} = 0 khi tính l_{d}', 'K_{tr} = 0 in l_{d}'), m('ACI 318-19 25.4.2.4 cho phép', 'permitted by ACI 318-19 25.4.2.4'), OWN],
  ]))
  return blocks
}
const lower = v => v.charAt(0).toLowerCase() + v.slice(1)
const share = s => (s.used ? s.D * s.ties.raise / (s.ties.phi * s.ties.Rn) : s.D / s.concrete)

/** What would serve an anchor that has no counted bar: the h_ef, and with it the pedestal height, at which its nearest bar counts. */
export function advice(b, groups, { m, n, hef, conc, c }) {
  const bars = b.pairs.filter(k => b.tied || !b.corner(k[0])); const open = b.pairs[0].map((_, k) => k).filter(k => !b.usable.some(p => p[k].ok)); if (!bars.length || !open.length) return null
  const q = open.map(k => bars.map(p => p[k]).reduce((a, p) => (p.r < a.r ? p : a))).reduce((a, p) => (p.r > a.r ? p : a)) // the anchor worst off
  const g = groups.find(k => k.bars.some(p => p.x === q.x && p.y === q.y)); const least = Math.max(2 * q.r, b.need + q.r / 1.5 + c.cover); const up = Math.ceil(Math.max(least, hef) / 10 - 1e-9) * 10; const tall = Math.ceil(Math.max(b.d.ld + up - q.r / 1.5 - c.down, up + 50) / 10 - 1e-9) * 10
  const at = `(x = ${n(q.a)}, y = ${n(q.b)})`; const L = b.hooked ? 'l_{dh}' : 'l_{d}'
  return { kind: 'text', hef: up, h: Math.max(tall, conc.h), value: m(`Neo ở ${at} chưa có thanh nào được tính. Để thanh ${g.mark} gần nhất được tính cho neo này: h_{ef} ≥ max(2r; ${L} + r/1,5 + c_{c}) = ${n(Math.ceil(least))} mm${tall > conc.h ? `, và với h_{ef} = ${n(up)} thì chiều cao bệ h_{a} ≥ ${n(tall)} mm` : ''}. Thanh nhỏ hơn hoặc đặt gần neo hơn sẽ cần ít hơn.`, `The anchor at ${at} has no counted bar. For its nearest bar, ${g.mark}, to count: h_{ef} ≥ max(2r; ${L} + r/1.5 + c_{c}) = ${n(Math.ceil(least))} mm${tall > conc.h ? `, and with h_{ef} = ${n(up)} a pedestal height h_{a} ≥ ${n(tall)} mm` : ''}. Smaller bars, or bars closer to the anchor, need less.`) }
}
/** How far the nearest leg is from being close enough, when distance alone keeps it out. */
function moved(t, rows, { m, n }) {
  // Closer to the anchor the leg is longer on the edge side and shorter on the inner side, so both are judged at the limit distance.
  const inner = p => p.back - (Math.hypot(p.off, p.z) - Math.hypot(t.near, p.z)) / 1.5
  const near = rows.filter(g => !g.counted && g.best.off > t.near && inner(g.best) >= g.best.d.ldh && g.best.front >= g.best.d.ldh && g.best.back >= g.best.d.ldh && (!g.best.edge || g.best.above >= 63.5)).sort((p, q) => p.best.off - q.best.off)[0]
  return near ? { kind: 'text', value: m(`Nhánh ${near.mark} chỉ vướng khoảng cách: cách neo ${n(near.best.off, 1)} mm, giới hạn ${n(t.near, 1)} mm. Đặt nhánh gần neo hơn ${n(near.best.off - t.near, 1)} mm thì đạt điều kiện này.`, `Distance alone keeps leg ${near.mark} out: it is ${n(near.best.off, 1)} mm from the anchor, the limit is ${n(t.near, 1)} mm. Placed ${n(near.best.off - t.near, 1)} mm closer, it meets this condition.`) } : null
}

// ---- sketches ----
const dash = { 'stroke-dasharray': '6 4' }
/** Outline of the circles of radius R about the anchors, inside the pedestal and outside the other circles. */
function zone(v, rods, R, a, b) {
  for (const [x0, y0] of rods) for (let k = 0; k < 72; k += 1) {
    const p = [k, k + 0.6].map(t => [x0 + R * Math.cos(t * Math.PI / 36), y0 + R * Math.sin(t * Math.PI / 36)])
    if (p.every(([x, y]) => Math.abs(x) <= a && Math.abs(y) <= b && rods.every(([u, w]) => Math.hypot(x - u, y - w) >= R - 1e-6))) v.line(...p[0], ...p[1], ZONE, 1.3)
  }
}
const legend = (f, x, y, rows) => rows.forEach(([color, label, more], k) => { f.view(0, 0, 1).line(x, y + 19 * k, x + 26, y + 19 * k, color, 3, more); f.text(x + 33, y + 4 + 19 * k, label, { 'text-anchor': 'start' }) })

function tensionFigure(i, grid, b, groups, { m, n }) {
  const { cage: c, conc } = i; const hef = i.rod.hef; const f = F.canvas(760, 500); const K = F.fit(conc.N, conc.B, 310, 320); const a = conc.N / 2; const w = conc.B / 2; const q = f.view(180, 40 + w * K, K)
  q.rect(-a, -w, 2 * a, 2 * w, F.CONCRETE); zone(q, grid.rods, 0.5 * hef, a, w)
  const size = Math.max(c.db, 9 / K)
  for (const g of groups) {
    const color = g.counted ? YES : NO
    if (g.counted || g.mark === groups[0].mark) { const p = g.best; q.line(p.x, p.y, p.a, p.b, color, 1.2, dash) }
    for (const p of g.bars) q.circle(p.x, p.y, size / 2, color)
  }
  for (const [x, y] of grid.rods) q.bolt(x, y, i.rod.d)
  // Marks stand off the face the bar is at, so that neighbours do not meet; a corner mark goes inwards both ways.
  const X = Math.max(...b.pairs.map(p => Math.abs(p[0].x))); const Y = Math.max(...b.pairs.map(p => Math.abs(p[0].y))); const gap = (size * K / 2 + 8) / K
  const lined = g => g.counted || g.mark === groups[0].mark // the group has a dashed line from one bar to its anchor
  const place = p => [p.x - (same(Math.abs(p.x), X) ? Math.sign(p.x) * gap : 0), p.y - (same(Math.abs(p.y), Y) ? Math.sign(p.y) * gap : 0)]
  const marks = groups.flatMap(g => g.bars.map(p => ({ g, p, at: place(p), line: lined(g) && p.x === g.best.x && p.y === g.best.y })))
  const lines = marks.filter(k => k.line).map(({ g: { best: o } }) => [o.x, o.y, o.a, o.b]); const clear = at => Math.min(...lines.map(([x, y, u, w]) => { const t = Math.max(0, Math.min(1, ((at[0] - x) * (u - x) + (at[1] - y) * (w - y)) / ((u - x) ** 2 + (w - y) ** 2 || 1))); return Math.hypot(at[0] - x - t * (u - x), at[1] - y - t * (w - y)) }))
  // A mark on a dashed line moves round its bar to the freest place.
  for (const k of marks) if (clear(k.at) * K < 9) {
    const free = at => Math.min(clear(at), ...marks.filter(o => o !== k).flatMap(o => [Math.hypot(at[0] - o.at[0], at[1] - o.at[1]), Math.hypot(at[0] - o.p.x, at[1] - o.p.y)]), ...grid.rods.map(([x, y]) => Math.hypot(at[0] - x, at[1] - y)), a - Math.abs(at[0]), w - Math.abs(at[1]))
    k.at = Array.from({ length: 16 }, (_, n16) => n16 * Math.PI / 8).map(t => [k.p.x + 1.15 * gap * Math.cos(t), k.p.y + 1.15 * gap * Math.sin(t)]).reduce((m0, at) => (free(at) > free(m0) + 1e-6 ? at : m0), k.at)
  }
  for (const { g, at } of marks) q.text(at[0], at[1] + 4.5 / K, g.mark, { fill: g.counted ? YES : NO, 'font-weight': 700 })
  f.text(180, 20, m('Mặt bằng đỉnh bệ', 'Plan of the pedestal')); legend(f, 30, Math.max(400, 2 * w * K + 70), [[YES, m('thanh được tính', 'bar that counts')], [NO, m('thanh không được tính', 'bar that does not count')], [ZONE, m(`phạm vi 0,5h_{ef} = ${n(0.5 * hef)} quanh neo`, `0.5h_{ef} = ${n(0.5 * hef)} around the anchors`), dash], [SURFACE, m('mặt vỡ 1:1,5', 'surface 1 in 1.5'), dash]])
  // Section through one bar and its anchor: the counted bar farthest from its anchor, else the nearest bar.
  const g = groups.filter(k => k.counted).at(-1) ?? groups[0]; const p = g.best; const end = conc.h + c.down; const left = 0.3 * hef; const right = Math.max(p.r + 0.18 * hef, 0.75 * hef); const k = F.fit(left + right, end, 195, 370); const v = f.view(430 + left * k, 45, k); const color = g.counted ? YES : NO
  v.rect(-left, 0, left + right, conc.h, F.CONCRETE); if (c.down > 0) v.rect(-left, conc.h, left + right, c.down, '#cfccc3')
  const reach = Math.min(1.5 * hef, right); v.line(0, hef, reach, hef - reach / 1.5, SURFACE, 2, dash)
  v.line(0, -12 / k, 0, hef, F.BOLT, 4); v.line(-9 / k, hef, 9 / k, hef, F.BOLT, 5)
  v.line(p.r, c.cover, p.r, end, color, 3); if (b.hooked) v.line(p.r, c.cover, p.r - Math.min(12 * c.db, 0.6 * p.r), c.cover, color, 3)
  const crosses = p.depth >= c.cover; if (crosses) v.circle(p.r, p.depth, 4 / k, SURFACE)
  v.dimV(-left - 12 / k, 0, hef, `hef = ${n(hef)}`, -1); const x = right + 14 / k
  if (crosses) { v.dimV(x, c.cover, p.depth, `ltop = ${n(p.top)}`); v.dimV(x, p.depth, end, `lbot = ${n(p.bottom)}`) } else { v.text(x, 20 / k, `ltop = ${n(p.top)} < 0:`, { 'text-anchor': 'start', fill: NO }); v.text(x, 38 / k, m('mặt vỡ không', 'the surface does'), { 'text-anchor': 'start', fill: NO }); v.text(x, 54 / k, m('cắt qua thanh', 'not cross the bar'), { 'text-anchor': 'start', fill: NO }) } v.dimH(end + 16 / k, 0, p.r, `r = ${n(p.r)}`)
  f.text(430 + (left + right) * k / 2, 20, m(`Mặt cắt qua neo và thanh ${g.mark}`, `Section through the anchor and bar ${g.mark}`))
  return { kind: 'figure', title: m('Thép dọc quanh neo và mặt vỡ khi kéo, mm', 'Bars around the anchors and the breakout surface in tension, mm'), width: f.width, height: Math.max(500, 2 * w * K + 145), shapes: f.shapes }
}

function shearFigure(i, grid, t, rows, { m, n }) {
  const { cage: c, conc } = i; const f = F.canvas(760, 470); const K = F.fit(conc.N, conc.B, 310, 300); const a = conc.N / 2; const w = conc.B / 2; const q = f.view(180, 40 + w * K, K)
  // u runs towards the edge of the breakout body, v along that edge.
  const at = (u, v) => (t.side ? [v, u] : [u, v]); const half = t.length / 2; const along = (t.side ? a : w); const front = half - t.ca1
  q.rect(-a, -w, 2 * a, 2 * w, F.CONCRETE)
  const marks = new Map(); for (const g of rows) for (const v of g.legs) { const old = marks.get(v); if (!old || (g.counted && !old.counted)) marks.set(v, g) }
  for (const [v, g] of marks) { const color = g.counted ? YES : NO; q.line(...at(-half + c.cover, v), ...at(half - c.cover, v), color, 2.4); const [x, y] = at(-half + c.cover, v); q.text(x + (t.side ? 8 / K : 12 / K), y + (t.side ? 12 / K : -5 / K), g.mark, { fill: color, 'font-weight': 700 }) }
  const lo = Math.min(...t.at); const hi = Math.max(...t.at); const cut = s => { const run = Math.min(1.5 * t.ca1, along - Math.abs(s > 0 ? hi : lo)); return [[front, s > 0 ? hi : lo], [front + run / 1.5, (s > 0 ? hi : lo) + s * run]] }
  for (const s of [-1, 1]) { const [p, r] = cut(s); q.line(...at(...p), ...at(...r), SURFACE, 2, dash) } q.line(...at(front, lo), ...at(front, hi), SURFACE, 2, dash)
  for (const [x, y] of grid.rods) q.bolt(x, y, i.rod.d)
  if (t.side) { q.dimV(-a - 10 / K, front, half, ''); q.text(-a, w + 17 / K, `ca1 = ${n(t.ca1)}`, { 'text-anchor': 'start', fill: F.MUTED }) } else q.dimH(w + 8 / K, front, half, `ca1 = ${n(t.ca1)}`)
  f.text(180, 20, m('Mặt bằng: nhánh đai và mặt vỡ', 'Plan: tie legs and breakout surface')); const foot = 2 * w * K + 90; legend(f, 30, foot, [[YES, m('nhánh đai được tính', 'leg that counts')], [NO, m('nhánh đai không được tính', 'leg that does not count')], [SURFACE, m('mặt vỡ 1:1,5', 'surface 1 in 1.5'), dash]])
  // Section along one leg: the one that governs, else the nearest to an anchor.
  const leg = t.far ?? rows[0].best; const g = rows.find(r => same(r.best.z, leg.z) && same(r.best.off, leg.off)) ?? rows[0]; const color = leg.ok ? YES : NO; const deep = Math.max(1.15 * t.top, leg.z + 60, 0.45 * t.length); const top = i.conc.grout; const k = F.fit(t.length, deep + top, 330, 260); const v = f.view(405, 75 + top * k, k); const X = t.length - t.ca1
  v.rect(0, 0, t.length, deep, F.CONCRETE); v.line(X, -top, X, deep, F.BOLT, 4)
  const layers = [...new Set(t.pairs.map(p => p[0].z))]; for (const z of layers) v.line(c.cover, z, t.length - c.cover, z, z === leg.z ? color : F.MUTED, z === leg.z ? 3 : 1.4)
  const surface = z => X + Math.hypot(leg.off, z) / 1.5; for (let z = 0; z < deep; z += deep / 24) { const z2 = Math.min(deep, z + deep / 38); if (surface(z2) <= t.length) v.line(surface(z), z, surface(z2), z2, SURFACE, 2) }
  const y = deep + 14 / k
  if (leg.front >= 0) { v.circle(surface(leg.z), leg.z, 4 / k, SURFACE); v.dimH(y, surface(leg.z), t.length - c.cover, `l1 = ${n(leg.front)}`); v.dimH(y, c.cover, surface(leg.z), `l2 = ${n(leg.back)}`) }
  else v.text(t.length / 2, y + 6 / k, m(`l1 = ${n(leg.front)} < 0: nhánh không cắt mặt vỡ`, `l1 = ${n(leg.front)} < 0: the leg does not cross the surface`), { fill: NO })
  v.dimV(-10 / k, 0, leg.z, `zi = ${n(leg.z)}`, -1)
  v.line(X - 60 / k, -top, X - 6 / k, -top, F.INK, 2); v.poly([[X - 4 / k, -top], [X - 14 / k, -top - 5 / k], [X - 14 / k, -top + 5 / k]], F.INK); v.text(X - 70 / k, -top + 4 / k, 'V', { 'font-weight': 700 })
  f.text(565, 20, m(`Mặt cắt dọc nhánh ${g.mark}, cách neo ${n(leg.off)}`, `Section along leg ${g.mark}, ${n(leg.off)} from the anchor`))
  return { kind: 'figure', title: m('Nhánh đai quanh neo và mặt vỡ khi cắt, mm', 'Tie legs around the anchors and the breakout surface in shear, mm'), width: f.width, height: Math.max(foot + 55, 75 + (top + deep) * k + 45), shapes: f.shapes }
}
