/**
 * Calculation report of the CFS beam page as plain data: headings, text, tables and calculation lines
 * {label, formula, value, clause}. In formulas and labels _{..} is a subscript and ^{..} a superscript.
 * Strengths are recomputed from the governing check, so a test can compare the report with the result.
 */
import { grossProperties } from '../../../../cold-formed/geometry.mjs'
import { FACTORS, available, flexuralStrength, shearStrength, webCripplingStrength } from '../../../../cold-formed/strength.mjs'
import { combinationName, spanBraces, toCheckInput, weakAxisOpen } from './beam-form.js'

export function buildReport({ form, library = [], result, method, locale = 'vi', title = '', author = '', date = '' }) {
  if (result?.status !== 'COMPUTED' || result[method]?.status !== 'COMPUTED') return null
  const m = (vi, en) => (locale === 'vi' ? vi : en)
  const n = (v, d = 2) => (Number.isFinite(v) ? v.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—')
  const kNm = v => `${n(Math.abs(v) / 1e6, 3)} kN·m`
  const kN = v => `${n(Math.abs(v) / 1e3, 3)} kN`
  const MPa = v => `${n(v, 1)} MPa`
  const input = toCheckInput(form, library)
  const { material } = input
  const lrfd = method === 'LRFD'
  const group = result[method]
  const geometry = result.analysis.geometry
  const sections = input.members.map(x => x.section)
  const nameOf = i => form.spanSections[i] || m('Tiết diện nhập', 'Entered section')
  const text = value => ({ kind: 'text', value })
  const calc = (label, formula, value, clause = '') => ({
    kind: 'calc', label, value,
    formula: locale === 'vi' ? formula.replace(/\b0\.(?=\d)/g, '0,').replace(/(\d)\.(\d{1,2})(?!\d)/g, '$1,$2') : formula,
    clause: locale === 'vi' ? clause.replace('Appendix', 'Phụ lục').replace('elastic analysis', 'phân tích đàn hồi').replace('continuously braced', 'giằng liên tục').replace('Table', 'Bảng') : clause,
  })
  const table = (head, rows) => ({ kind: 'table', head, rows })
  const sub = value => ({ kind: 'heading', value })
  const factor = f => (lrfd ? `φ = ${n(f.phi)}` : `Ω = ${n(f.omega)}`)
  const design = (symbol, nominal, f, show) => calc(lrfd ? `φ${symbol}_{n}` : `${symbol}_{n}/Ω`, factor(f), show(available(nominal, f, method)), lrfd ? 'B3.2.2' : 'B3.2.1')
  const verdict = ratio => `${n(ratio, 3)} ${ratio <= 1 ? '≤ 1' : '> 1'} → ${ratio <= 1 ? m('đạt', 'OK') : m('không đạt', 'not OK')}`
  const place = c => (c.support !== undefined ? `${m('gối', 'support')} ${c.support + 1}` : `x = ${n(c.x / 1000)} m`)
  const at = c => text(`${m('Tổ hợp', 'Combination')} ${c.combination}; ${place(c)}${c.member === undefined ? '' : `; ${m('thanh của nhịp', 'member of span')} ${c.member + 1}, ${nameOf(c.member)}`}.`)
  const blocks = []
  const add = (heading, ...lines) => blocks.push({ heading, lines: lines.flat().filter(Boolean) })

  // ---- input ----
  add(m('Cơ sở tính toán', 'Basis'),
    text(m(`Tiêu chuẩn: AISI S100-16 kèm S1-18, áp dụng cho Hoa Kỳ. Phương pháp ${method}. Cường độ uốn theo phương pháp bề rộng hữu hiệu.`, `Standard: AISI S100-16 with S1-18, US provisions. Method: ${method}. Flexural strength by the effective width method.`)),
    text(m('Uốn quanh trục x vuông góc bản bụng. Không xét lực dọc, uốn xiên, xoắn, lỗ khoét và liên kết.', 'Bending about the x axis, perpendicular to the web. Axial force, biaxial bending, torsion, holes and connections are not covered.')))
  add(m('Vật liệu', 'Material'),
    calc('F_{y}', m(`${form.material.grade}, giá trị khai báo ${n(material.specifiedFy, 0)} MPa`, `${form.material.grade}, specified ${n(material.specifiedFy, 0)} MPa`), MPa(material.Fy), material.clause),
    calc('F_{u}', m(`giá trị khai báo ${n(material.specifiedFu, 0)} MPa`, `specified ${n(material.specifiedFu, 0)} MPa`), MPa(material.Fu), material.clause),
    calc('E; G; μ', '', `${n(material.E, 0)} MPa; ${n(material.G, 0)} MPa; ${n(material.nu, 1)}`),
    text({ 'A3.1.1': m('Thép phải có chứng chỉ độ giãn dài ít nhất 10 % trên 50 mm.', 'Elongation of at least 10 % in 50 mm must be documented.'), 'A3.1.2': m('F_{y} và F_{u} lấy 90 % vì chưa chứng minh đủ độ dẻo.', 'F_{y} and F_{u} are taken at 90 % because full ductility is not demonstrated.'), 'A3.2.1': m('Dùng toàn bộ F_{y} dựa trên thí nghiệm độ dẻo do người dùng khai báo; chỉ cho xà gồ và dầm tường.', 'Full F_{y} relies on ductility tests declared by the user; purlins and girts only.') }[material.ductilityPath]))
  const distinct = [...new Map(sections.map((s, i) => [nameOf(i), s])).entries()]
  const props = distinct.map(([, s]) => ({ s: s.input, g: grossProperties(s) }))
  const row = (label, get, d = 1) => [label, ...props.map(p => { const v = get(p); return typeof v === 'string' ? v : n(v, d) })]
  add(m('Tiết diện nguyên', 'Gross sections'), table([m('Đại lượng', 'Quantity'), ...distinct.map(([name]) => name)], [
    row(m('Loại', 'Type'), p => p.s.type), row(m('Chiều cao (mm)', 'Depth (mm)'), p => p.s.depth),
    row(m('Cánh trên / dưới (mm)', 'Top / bottom flange (mm)'), p => (p.s.type === 'BOX' ? n(p.s.width, 1) : `${n(p.s.flangeTop, 1)} / ${n(p.s.flangeBottom, 1)}`)),
    row(m('Mép trên / dưới (mm)', 'Top / bottom lip (mm)'), p => (p.s.type === 'BOX' ? '—' : `${n(p.s.lipTop, 1)} / ${n(p.s.lipBottom, 1)}`)),
    row(m('Góc mép (°)', 'Lip angle (°)'), p => (p.s.type === 'BOX' ? '—' : n(p.s.lipAngleDeg, 0))),
    row(m('Chiều dày t (mm)', 'Thickness t (mm)'), p => p.s.thickness, 2), row(m('Bán kính trong R (mm)', 'Inside radius R (mm)'), p => p.s.insideRadius, 2),
    row('A (mm²)', p => p.g.A), row('I_{x} (cm⁴)', p => p.g.Ix / 1e4, 2), row('I_{y} (cm⁴)', p => p.g.Iy / 1e4, 2), row('I_{xy} (cm⁴)', p => p.g.Ixy / 1e4, 2),
    row(m('S_{x} thớ trên (cm³)', 'S_{x} top fibre (cm³)'), p => p.g.SxTop / 1e3, 2), row(m('S_{x} thớ dưới (cm³)', 'S_{x} bottom fibre (cm³)'), p => p.g.SxBottom / 1e3, 2),
    row('J (mm⁴)', p => p.g.J), row('C_{w} (cm⁶)', p => (p.s.type === 'BOX' ? '—' : p.g.Cw / 1e6)), row(m('Khối lượng (kg/m)', 'Mass (kg/m)'), p => p.g.A * 7.85e-3, 2),
  ]))
  const braceText = { CONTINUOUS: m('liên tục', 'continuous'), POINTS: m('tại các điểm giằng', 'at the brace points'), SUPPORTS: m('chỉ tại gối', 'at supports only') }
  add(m('Sơ đồ tính', 'Beam scheme'),
    text({ SIMPLE: m('Dầm đơn giản.', 'Simple beam.'), CONTINUOUS: m('Dầm liên tục, không nối chồng.', 'Continuous beam without laps.'), CONTINUOUS_LAPPED: m('Dầm liên tục có nối chồng. Trong đoạn nối, độ cứng là tổng của hai thanh và nội lực chia theo mô men quán tính.', 'Continuous beam with laps. In a lap the stiffness is the sum of both members and the forces are shared by moment of inertia.') }[form.scheme]),
    table([m('Nhịp', 'Span'), m('Chiều dài (mm)', 'Length (mm)'), m('Tiết diện', 'Section'), m('Điểm giằng, cách gối trái (mm)', 'Brace points from the left support (mm)')], form.spans.map((L, i) => [String(i + 1), n(L, 0), nameOf(i), spanBraces(form.braces[i], L).map(v => n(v, 0)).join('; ') || '—'])),
    geometry.laps.length && table([m('Gối', 'Support'), m('Nối trái (mm)', 'Lap left (mm)'), m('Nối phải (mm)', 'Lap right (mm)')], geometry.laps.map(l => [String(l.support + 1), n(l.left, 0), n(l.right, 0)])),
    text(m(`Giằng cánh trên: ${braceText[form.topBrace]}. Giằng cánh dưới: ${braceText[form.bottomBrace]}.`, `Top flange bracing: ${braceText[form.topBrace]}. Bottom flange bracing: ${braceText[form.bottomBrace]}.`)
      + (form.scheme === 'CONTINUOUS_LAPPED' ? ` ${form.lapsBraced ? m('Đoạn nối được coi là đã giằng.', 'Laps are treated as braced.') : m('Đoạn nối không được coi là đã giằng.', 'Laps are not treated as braced.')}` : '')
      + (form.inflectionPointAsBrace ? ` ${m('Điểm uốn được coi là điểm giằng; đây là giả thiết của kỹ sư.', 'Inflection points are treated as braces; this is an engineering assumption.')}` : '')),
    text(form.support.webBolted ? m('Phản lực truyền qua bu lông bản bụng nên không kiểm tra bẹp bụng.', 'Reactions enter through web bolts, so web crippling is not checked.') : m(`Cánh tựa lên gối, bề rộng gối N = ${n(form.support.bearingLength, 0)} mm, ${form.support.fastened ? 'có' : 'không'} bắt vào gối.`, `Flange bears on the support, N = ${n(form.support.bearingLength, 0)} mm, ${form.support.fastened ? 'fastened' : 'not fastened'}.`)))
  const names = { D: m('Tĩnh tải D', 'Dead load D'), L: m('Hoạt tải L', 'Live load L'), Lr: m('Hoạt tải mái Lr', 'Roof live load Lr'), S: m('Tuyết S', 'Snow S'), W: m('Gió W', 'Wind W'), E: m('Động đất E', 'Earthquake E') }
  const methods = [method, 'deflection']
  add(m('Tải trọng và tổ hợp', 'Loads and combinations'),
    text(m('Tải dương hướng xuống.', 'Positive loads act downwards.') + (form.selfWeight ? ` ${m('D gồm cả trọng lượng bản thân.', 'D includes self weight.')}` : '')),
    table([m('Loại tải', 'Load case'), 'kN/m', m('Phạm vi (mm)', 'Extent (mm)')], [...form.cases.map(k => [names[k], n(Number(form.loads[k]) || 0, 3), m('toàn dầm', 'full length')]), ...form.segmentLoads.map(l => [names[l.case], n(l.w, 3), `${n(l.x1, 0)} – ${n(l.x2, 0)}`])]),
    table([m('Nhóm', 'Group'), m('Tổ hợp', 'Combination')], methods.flatMap(k => form.combinations.filter(c => c.method === k).map((c, i) => [k === 'deflection' ? m('Độ võng', 'Deflection') : k, `${i + 1}: ${combinationName(c)}`]))),
    form.weakAxisLoads.length && text(m(`Còn thành phần tải vuông góc bản bụng, không tính trong thuyết minh này: ${form.weakAxisLoads.map(l => `${l.case} ${n(l.w, 3)} kN/m`).join('; ')}.`, `Load components across the web are not included in this report: ${form.weakAxisLoads.map(l => `${l.case} ${n(l.w, 3)} kN/m`).join('; ')}.`)))

  // ---- forces ----
  add(m('Nội lực', 'Internal forces'),
    text(m('Phân tích đàn hồi bậc nhất. Mô men dương gây nén thớ trên. Giá trị tại đoạn nối là tổng của hai thanh.', 'First-order elastic analysis. Positive moment compresses the top fibre. Values inside a lap are the total of both members.')),
    table([m('Tổ hợp', 'Combination'), 'M_{max} (kN·m)', 'M_{min} (kN·m)', '|V|_{max} (kN)', m('Phản lực lớn nhất / nhỏ nhất (kN)', 'Largest / smallest reaction (kN)')], result.analysis[method].combinations.map(c => {
      const R = c.reactions.map(r => r.R)
      return [c.id, `${n(c.extrema.M.max.value / 1e6, 3)} (x = ${n(c.extrema.M.max.x / 1e3)} m)`, `${n(c.extrema.M.min.value / 1e6, 3)} (x = ${n(c.extrema.M.min.x / 1e3)} m)`, n(Math.max(Math.abs(c.extrema.V.max.value), Math.abs(c.extrema.V.min.value)) / 1e3, 3), `${n(Math.max(...R) / 1e3, 3)} / ${n(Math.min(...R) / 1e3, 3)}`]
    })))

  // ---- checks ----
  const g = group.governing
  const recomputed = {}
  const strengthOf = (c, M) => flexuralStrength(sections[c.member], material, { sign: M >= 0 ? 'positive' : 'negative', Lb: c.Lb ?? 0, Cb: c.Cb ?? 1 })
  if (g.flexure) {
    const c = g.flexure
    const s = strengthOf(c, c.demand)
    recomputed.flexure = s.Mn
    const { global: G, local: L, distortional: D } = s
    const e = L.effective
    const box = sections[c.member].input.type === 'BOX'
    const lines = [at(c), text(m(`Cánh chịu nén: ${c.demand >= 0 ? 'trên' : 'dưới'}.`, `Compression flange: ${c.demand >= 0 ? 'top' : 'bottom'}.`)),
      sub(m('Chảy dẻo và mất ổn định tổng thể, F2', 'Yielding and global buckling, F2')),
      calc('M_{y}', 'S_{fy} F_{y}', kNm(G.My), 'F2.1-2')]
    if (G.Fcre === null) lines.push(calc('F_{n}', m('được giằng đủ, F_{n} = F_{y}', 'adequately braced, F_{n} = F_{y}'), MPa(G.Fn), G.clause))
    else {
      lines.push(calc('L_{b}; C_{b}', '', `${n(G.Lb, 0)} mm; ${n(G.Cb, 3)}`, form.cbAuto ? 'F2.1.1-2' : 'C_{b} = 1, F2.1.1'))
      if (G.terms) lines.push(
        calc('P_{e}', 'π^{2} E (I_{x} I_{y} − I_{xy}^{2}) / (I_{x} L_{b}^{2})', kN(G.terms.Pe)), calc('T', 'G J + π^{2} E C_{w} / L_{b}^{2}', `${n(G.terms.T / 1e6, 2)} N·m²`), calc('β', m('số hạng tiết diện không đối xứng', 'monosymmetry term'), `${n(G.terms.beta, 2)} mm`),
        calc('M_{cr}', c.demand >= 0 ? 'P_{e}/2 [−β + √(β^{2} + 4T/P_{e})]' : 'P_{e}/2 [β + √(β^{2} + 4T/P_{e})]', kNm(G.terms.Mcr), m('phân tích đàn hồi', 'elastic analysis')), calc('F_{cre}', 'C_{b} M_{cr} / S_{f}', MPa(G.Fcre), G.clause))
      else lines.push(calc('F_{cre}', box ? 'C_{b} π √(E G J I_{y}) / (L_{b} S_{f})' : 'C_{b} r_{o} A √(σ_{ey} σ_{t}) / S_{f}', MPa(G.Fcre), G.clause))
      const zone = G.Fcre >= 2.78 * material.Fy ? ['F_{cre} ≥ 2.78 F_{y}: F_{n} = F_{y}', 'F2.1-3'] : G.Fcre > 0.56 * material.Fy ? ['10/9 F_{y} [1 − 10 F_{y} / (36 F_{cre})]', 'F2.1-4'] : ['F_{cre} ≤ 0.56 F_{y}: F_{n} = F_{cre}', 'F2.1-5']
      lines.push(calc('F_{n}', zone[0], MPa(G.Fn), zone[1]))
    }
    lines.push(calc('M_{ne}', 'S_{f} F_{n} ≤ M_{y}', kNm(G.Mne), 'F2.1-1'),
      sub(m('Mất ổn định cục bộ, F3.1, tiết diện hữu hiệu tại ứng suất F_{n}', 'Local buckling, F3.1, effective section at stress F_{n}')))
    const { web, flange, lip } = { web: Object.entries(e.detail).find(([k]) => !['flange', 'lip'].includes(k))?.[1], flange: e.detail.flange, lip: e.detail.lip }
    if (web) lines.push(calc(m('Bụng', 'Web'), `k = ${n(web.k)}`, web.full ? m('hữu hiệu toàn bộ', 'fully effective') : `b_{1} = ${n(web.b1, 1)} mm; b_{2} = ${n(web.b2, 1)} mm`, '1.1.2'))
    if (flange) lines.push(calc(m('Cánh nén', 'Compression flange'), flange.k ? `k = ${n(flange.k)}${flange.RI === undefined ? '' : `; R_{I} = ${n(flange.RI)}`}` : 'w/t ≤ 0.328 S', `b = ${n(flange.b, 1)} mm`, flange.RI === undefined ? '1.1' : '1.3'))
    if (lip) lines.push(calc(m('Mép nén', 'Compression lip'), lip.k ? `k = ${n(lip.k)}` : '', `d_{s} = ${n(lip.reduced, 1)} mm`, '1.2.2; 1.3'))
    lines.push(calc('S_{e}; S_{et}', m('thớ nén; thớ kéo', 'compression; tension fibre'), `${n(e.Se / 1e3, 2)} cm³; ${n(e.Set / 1e3, 2)} cm³`, L.clause), calc('M_{nl}', 'S_{e} F_{n} ≤ S_{et} F_{y}', kNm(L.Mnl), L.clause),
      sub(m('Mất ổn định méo, F4', 'Distortional buckling, F4')))
    if (D.status === 'COMPUTED') lines.push(
      calc('L', m('min(L_{crd}, L_{m})', 'min(L_{crd}, L_{m})'), `${n(D.L, 0)} mm`, '2.3.3.3-4'),
      calc('k_{φfe}; k_{φwe}', '', `${n(D.terms.kfe / 1e3, 3)}; ${n(D.terms.kwe / 1e3, 3)} kN`, '2.3.1.3-3; 2.3.3.3-5'), calc('k_{φfg}; k_{φwg}', '', `${n(D.terms.kfg, 1)}; ${n(D.terms.kwg, 1)} mm²`, '2.3.1.3-5; 2.3.3.3-6'),
      calc('F_{crd}', 'β (k_{φfe} + k_{φwe} + k_{φ}) / (k_{φfg} + k_{φwg}); β = 1; k_{φ} = 0', MPa(D.Fcrd), '2.3.3.3-2'), calc('λ_{d}', '√(M_{y} / M_{crd}); M_{crd} = S_{f} F_{crd}', n(D.lambda, 3), 'F4.1'),
      calc('M_{nd}', D.lambda <= 0.673 ? 'M_{y}' : '[1 − 0.22 (M_{crd}/M_{y})^{0.5}] (M_{crd}/M_{y})^{0.5} M_{y}', kNm(D.Mnd), 'F4.1'))
    else lines.push(text(box ? m('Không áp dụng cho tiết diện kín.', 'Not applicable to a closed section.') : m('Không áp dụng cho cánh không có mép.', 'Not applicable to a flange without a lip.')))
    lines.push(sub(m('Kết luận', 'Conclusion')), calc('M_{n}', 'min(M_{ne}, M_{nl}, M_{nd})', kNm(s.Mn), 'F1'), design('M', s.Mn, FACTORS.flexure, kNm), calc(m('Mô men yêu cầu', 'Required moment'), '', kNm(c.demand)), calc(m('Tỉ số', 'Ratio'), '', verdict(c.ratio), 'F1'))
    add(m('Kiểm tra uốn', 'Flexure'), lines)
  }
  if (g.shear) {
    const c = g.shear
    const s = shearStrength(sections[c.member], material)
    recomputed.shear = s.Vn
    const branch = s.lambda <= 0.815 ? ['V_{y}', 'G2.1-1'] : s.lambda <= 1.227 ? ['0.815 √(V_{cr} V_{y})', 'G2.1-2'] : ['V_{cr}', 'G2.1-3']
    add(m('Kiểm tra cắt', 'Shear'), at(c), calc('V_{y}', '0.6 A_{w} F_{y}; A_{w} = h t', kN(s.Vy), 'G2.1-5'), calc('V_{cr}', `π^{2} E k_{v} A_{w} / [12 (1 − μ^{2}) (h/t)^{2}]; k_{v} = 5.34; h = ${n(s.h, 1)} mm`, kN(s.Vcr), 'G2.3'),
      calc('λ_{v}', '√(V_{y} / V_{cr})', n(s.lambda, 3), 'G2.1-4'), calc('V_{n}', branch[0] + (s.webs > 1 ? m('; hai bụng', '; two webs') : ''), kN(s.Vn), branch[1]), design('V', s.Vn, FACTORS.shear, kN), calc(m('Lực cắt yêu cầu', 'Required shear'), '', kN(c.demand)), calc(m('Tỉ số', 'Ratio'), '', verdict(c.ratio), 'G2.1'))
  }
  if (g.bendingShear) {
    const c = g.bendingShear
    recomputed.bendingShear = Math.hypot(c.demand.M / c.capacity.M, c.demand.V / c.capacity.V)
    add(m('Uốn và cắt đồng thời', 'Combined bending and shear'), at(c), calc('M; V', '', `${kNm(c.demand.M)}; ${kN(c.demand.V)}`), calc('M_{a,o}; V_{a}', m('M_{a,o} lấy tại F_{n} = F_{y}', 'M_{a,o} at F_{n} = F_{y}'), `${kNm(c.capacity.M)}; ${kN(c.capacity.V)}`, 'F3; G2'), calc(m('Tỉ số', 'Ratio'), '√[(M/M_{a,o})^{2} + (V/V_{a})^{2}]', verdict(c.ratio), 'H2-1'))
  }
  if (g.webCrippling) {
    const c = g.webCrippling
    const s = webCripplingStrength(sections[c.member], material, { loadCase: c.loadCase, bearingLength: form.support.bearingLength, fastened: form.support.fastened, boxAsSingleWebs: form.boxAsSingleWebs })
    recomputed.webCrippling = s.Pn
    const k = s.coefficients
    add(m('Bẹp bụng tại gối', 'Web crippling at supports'), at(c), calc(m('Trường hợp', 'Load case'), `C = ${k.C}; C_{R} = ${k.CR}; C_{N} = ${k.CN}; C_{h} = ${k.Ch}`, c.loadCase, s.clause.replace('G5-1, ', '')),
      calc('P_{n}', 'C t^{2} F_{y} sin θ [1 − C_{R} √(R/t)] [1 + C_{N} √(N/t)] [1 − C_{h} √(h/t)]' + (s.webs > 1 ? m('; hai bụng', '; two webs') : ''), kN(s.Pn), 'G5-1'), design('P', s.Pn, s.factor, kN), calc(m('Phản lực yêu cầu', 'Required reaction'), '', kN(c.demand)), calc(m('Tỉ số', 'Ratio'), '', verdict(c.ratio), 'G5'),
      s.assumption && text(m('Giả thiết: mỗi bụng hộp tính như một bụng C đơn với hệ số A1.2(c).', 'Assumption: each box web is treated as a single C web with the A1.2(c) factors.')))
  }
  if (g.bendingCrippling) {
    const c = g.bendingCrippling
    const [a, b] = c.clause === 'H3-3' ? [0.86, 1.65] : [0.91, 1.33]
    recomputed.bendingCrippling = a * Math.abs(c.demand.P) / c.nominal.Pn + Math.abs(c.demand.M) / c.nominal.Mno
    add(m('Uốn và bẹp bụng đồng thời', 'Combined bending and web crippling'), at(c), calc('P; M', '', `${kN(c.demand.P)}; ${kNm(c.demand.M)}`), calc('P_{n}; M_{no}', c.clause === 'H3-3' ? m('tổng của hai thanh Z', 'total of both Z members') : '', `${kN(c.nominal.Pn)}; ${kNm(c.nominal.Mno)}`, 'G5; F3'),
      calc(m('Vế trái', 'Left side'), `${a} P/P_{n} + M/M_{no}`, n(c.value, 3), c.clause), calc(m('Giới hạn', 'Limit'), lrfd ? `${b} φ; φ = 0.90` : `${b} / Ω; Ω = 1.70`, n(c.limit, 3), c.clause), calc(m('Tỉ số', 'Ratio'), '', verdict(c.ratio), c.clause))
  }
  const d = result.deflection.worst
  if (d) add(m('Độ võng', 'Deflection'), text(`${m('Tổ hợp', 'Combination')} ${d.combination}; ${m('nhịp', 'span')} ${d.zone + 1}.`), calc('I', m('mô men quán tính hữu hiệu ở mức sử dụng', 'effective moment of inertia at service level'), `${n(result.deflectionInertia.values[d.zone] / 1e4, 2)} cm⁴`, 'L1'), calc('δ', '', `${n(d.demand, 1)} mm`), calc(m('Giới hạn', 'Limit'), `L/${n(form.deflectionLimit, 0)}`, `${n(d.capacity, 1)} mm`, m('theo dự án', 'by project')), calc(m('Tỉ số', 'Ratio'), '', verdict(d.ratio)))

  const labels = { flexure: m('Uốn', 'Flexure'), shear: m('Cắt', 'Shear'), bendingShear: m('Uốn và cắt', 'Bending and shear'), webCrippling: m('Bẹp bụng', 'Web crippling'), bendingCrippling: m('Uốn và bẹp bụng', 'Bending and web crippling'), deflection: m('Độ võng', 'Deflection') }
  const open = [...group.notComputed, ...(result.deflection.notComputed ?? [])]
  const verdicts = [group.verdict, result.deflection.verdict]
  const overall = verdicts.includes('FAIL') ? 'FAIL' : verdicts.every(v => v === 'PASS') && !weakAxisOpen(form) ? 'PASS' : 'INCOMPLETE'
  add(m('Tổng hợp', 'Summary'), table([m('Kiểm tra', 'Check'), m('Tổ hợp', 'Combination'), m('Vị trí', 'Location'), m('Tỉ số', 'Ratio'), m('Điều khoản', 'Clause')], [...Object.values(g), ...(d ? [d] : [])].map(c => [labels[c.check], c.combination, c.check === 'deflection' ? `${m('nhịp', 'span')} ${c.zone + 1}` : place(c), n(c.ratio, 3), c.check === 'deflection' ? m('theo dự án', 'by project') : m(c.clause.replace('Table', 'Bảng'), c.clause)])),
    text({ PASS: m('Kết luận: đạt mọi kiểm tra nêu trên.', 'Conclusion: every check above is satisfied.'), FAIL: m('Kết luận: không đạt.', 'Conclusion: not satisfied.'), INCOMPLETE: m('Kết luận: chưa đủ kiểm tra nên chưa thể kết luận đạt.', 'Conclusion: some checks are missing, so the beam cannot be reported as satisfactory.') }[overall]),
    open.map(c => text(`${m('Chưa tính được', 'Not computed')} – ${labels[c.check]}: ${c.reason}`)),
    result[method].checks.some(c => c.check === 'webCrippling' && c.status === 'NOT_REQUIRED' && c.demand < 0) && text(m('Tại gối có phản lực nhổ, cần kiểm tra riêng liên kết neo giữ.', 'Supports with uplift reactions need a separate hold-down connection check.')))
  return { title: title.trim() || m('Thuyết minh tính toán dầm thép tạo hình nguội', 'Cold-formed steel beam calculation'), author: author.trim(), date, method, overall, blocks, recomputed }
}

/** Splits "F_{cre} x^{2}" into [{text, style: '' | 'sub' | 'sup'}] for rendering without HTML strings. */
export const markup = value => String(value).split(/([_^]\{[^}]*\})/).filter(Boolean).map(part => /^[_^]\{/.test(part) ? { text: part.slice(2, -1), style: part[0] === '_' ? 'sub' : 'sup' } : { text: part, style: '' })
