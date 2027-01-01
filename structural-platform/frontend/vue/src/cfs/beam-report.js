/**
 * Calculation report of the CFS beam page as plain data: headings, text, tables and calculation lines
 * {label, formula, value, clause} and drawings (beam-figures.js). A formula is followed by the numbers put into it. In formulas and labels _{..} is a subscript and ^{..} a superscript.
 * Strengths are recomputed from the governing check, so a test can compare the report with the result.
 */
import { gridAngle, plainLoad } from './load-grid.js'
import { EDITIONS, isPreset } from './load-combinations.js'
import { grossProperties } from '../../../../cold-formed/geometry.mjs'
import { FACTORS, available, flexuralStrength, shearStrength, webCripplingStrength } from '../../../../cold-formed/strength.mjs'
import { flangeShearStrength, weakAxisStrength } from '../../../../cold-formed/weak-axis.mjs'
import { beamRange, bracePositions, caseName, combinationName, extentOf, hasOverhang, overhangLengths, parsePositions, spanBraces, toCheckInput, uncheckedItems, uncheckedText, zoneName } from './beam-form.js'
import { reasonText } from './reasons.js'
import { diagramFigure, envelopePoints, loadFigure, loadRows, schemeFigure, sectionFigure, stationPoints } from './beam-figures.js'
import { MATERIAL_PRESETS } from '../../../../cold-formed/strength.mjs'

const nominal = is => Object.values(MATERIAL_PRESETS).map(g => `${g.id}${is}${g.Fy}/${g.Fu} MPa`).join(', ')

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
  // Places are given from support 1, negative in the left overhang.
  const origin = geometry.supports[0]
  const metres = x => n((x - origin) / 1000)
  const zone = z => zoneName(z, locale === 'vi')
  const nameOf = i => form.spanSections[i] || m('Tiết diện nhập', 'Entered section')
  const text = value => ({ kind: 'text', value })
  const calc = (label, formula, value, clause = '', numbers = '') => ({
    kind: 'calc', label, value,
    formula: locale === 'vi' ? formula.replace(/\b0\.(?=\d)/g, '0,').replace(/(\d)\.(\d{1,2})(?!\d)/g, '$1,$2') : formula,
    ...(numbers && { numbers: `= ${numbers}` }),
    clause: locale === 'vi' ? clause.replace('Appendix', 'Phụ lục').replace('elastic analysis', 'phân tích đàn hồi').replace('continuously braced', 'giằng liên tục').replace('Table', 'Bảng') : clause,
  })
  const table = (head, rows) => ({ kind: 'table', head, rows })
  const sub = value => ({ kind: 'heading', value })
  const factor = f => (lrfd ? `φ = ${n(f.phi)}` : `Ω = ${n(f.omega)}`)
  const design = (symbol, nominal, f, show) => calc(lrfd ? `φ${symbol}_{n}` : `${symbol}_{n}/Ω`, factor(f), show(available(nominal, f, method)), lrfd ? 'B3.2.2' : 'B3.2.1', lrfd ? `${n(f.phi)} × ${show(nominal)}` : `${show(nominal)} / ${n(f.omega)}`)
  const cm3 = v => `${n(v / 1e3, 2)}·10³`
  /** A line of the ratio itself; the report draws its ring. */
  const ratioLine = (ratio, formula, clause, numbers) => ({ ratio, ...calc(m('Tỉ số', 'Ratio'), formula, verdict(ratio), clause, numbers) })
  const share = (demand, capacity, show, clause) => { const ratio = Math.abs(demand / capacity); return ratioLine(ratio, m('yêu cầu / khả năng', 'required / available'), clause, `${show(demand)} / ${show(capacity)}`) }
  const verdict = ratio => `${n(ratio, 3)} ${ratio <= 1 ? '≤ 1' : '> 1'} → ${ratio <= 1 ? m('đạt', 'OK') : m('không đạt', 'not OK')}`
  const place = c => (c.support !== undefined ? `${m('gối', 'support')} ${c.support + 1}` : `x = ${metres(c.x)} m`)
  const at = c => text(`${m('Tổ hợp', 'Combination')} ${c.combination}; ${place(c)}${c.member === undefined ? '' : `; ${m('thanh của nhịp', 'member of span')} ${c.member + 1}, ${nameOf(c.member)}`}.`)
  const blocks = []
  const labels = { flexure: m('Uốn', 'Flexure'), shear: m('Cắt', 'Shear'), bendingShear: m('Uốn và cắt', 'Bending and shear'), webCrippling: m('Bẹp bụng', 'Web crippling'), bendingCrippling: m('Uốn và bẹp bụng', 'Bending and web crippling'), flexureY: m('Uốn quanh trục y', 'Flexure about y'), shearY: m('Cắt theo phương cánh', 'Shear along the flanges'), bendingShearY: m('Uốn và cắt, trục y', 'Bending and shear, y axis'), biaxial: m('Uốn hai phương', 'Biaxial bending'), deflection: m('Độ võng', 'Deflection') }
  const add = (heading, ...lines) => blocks.push({ heading, lines: lines.flat().filter(Boolean) })

  // ---- input ----
  add(m('Cơ sở tính toán', 'Basis'),
    text(m(`Tiêu chuẩn: AISI S100-16 kèm S1-18, áp dụng cho Hoa Kỳ. Phương pháp ${method}. Cột cuối của mỗi dòng là số điều khoản, bảng hoặc công thức của tiêu chuẩn này. Cường độ uốn theo phương pháp bề rộng hữu hiệu.`, `Standard: AISI S100-16 with S1-18, US provisions. Method: ${method}. The last column of each line gives the clause, table or equation of this standard. Flexural strength by the effective width method.`)),
    text(m('Uốn quanh trục x vuông góc bản bụng. Tải ngang bản bụng, nếu có, được tính uốn quanh trục y và kết hợp hai phương. Không xét lực dọc, xoắn, lỗ khoét và liên kết.', 'Bending about the x axis, perpendicular to the web. Loads across the web, if any, give bending about the y axis and are combined with it. Axial force, torsion, holes and connections are not covered.')))
  add(m('Vật liệu', 'Material'),
    calc('F_{y}', m(`${form.material.grade}, giá trị khai báo ${n(material.specifiedFy, 0)} MPa`, `${form.material.grade}, specified ${n(material.specifiedFy, 0)} MPa`), MPa(material.Fy), material.clause),
    calc('F_{u}', m(`giá trị khai báo ${n(material.specifiedFu, 0)} MPa`, `specified ${n(material.specifiedFu, 0)} MPa`), MPa(material.Fu), material.clause),
    calc('E; G; μ', '', `${n(material.E, 0)} MPa; ${n(material.G, 0)} MPa; ${n(material.nu, 1)}`),
    Object.hasOwn(MATERIAL_PRESETS, form.material.grade) && text(m(`Giá trị danh nghĩa theo mác thép AS 1397: ${nominal(' là ')}. Cần đối chiếu với chứng chỉ thép.`, `Nominal values of the AS 1397 grades: ${nominal(' is ')}. To be checked against the mill certificates.`)),
    text({ 'A3.1.1': m('Thép phải có chứng chỉ độ giãn dài ít nhất 10 % trên 50 mm.', 'Elongation of at least 10 % in 50 mm must be documented.'), 'A3.1.2': m('F_{y} và F_{u} lấy 90 % vì chưa chứng minh đủ độ dẻo.', 'F_{y} and F_{u} are taken at 90 % because full ductility is not demonstrated.'), 'A3.2.1': m('Dùng toàn bộ F_{y} dựa trên thí nghiệm độ dẻo do người dùng khai báo; chỉ cho xà gồ và dầm tường.', 'Full F_{y} relies on ductility tests declared by the user; purlins and girts only.') }[material.ductilityPath]))
  const distinct = [...new Map(sections.map((s, i) => [nameOf(i), s])).entries()]
  const props = distinct.map(([, s]) => ({ s: s.input, g: grossProperties(s) }))
  const row = (label, get, d = 1) => [label, ...props.map(p => { const v = get(p); return typeof v === 'string' ? v : n(v, d) })]
  add(m('Tiết diện nguyên', 'Gross sections'), sectionFigure({ items: distinct.map(([name, section]) => ({ name, section })), n, title: m('Kích thước ngoài, mm; trục x nằm ngang, trục y thẳng đứng', 'Out-to-out dimensions, mm; x axis horizontal, y axis vertical') }), table([m('Đại lượng', 'Quantity'), ...distinct.map(([name]) => name)], [
    row(m('Loại', 'Type'), p => p.s.type), row(m('Chiều cao (mm)', 'Depth (mm)'), p => p.s.depth),
    row(m('Cánh trên / dưới (mm)', 'Top / bottom flange (mm)'), p => (p.s.type === 'BOX' ? n(p.s.width, 1) : `${n(p.s.flangeTop, 1)} / ${n(p.s.flangeBottom, 1)}`)),
    row(m('Mép trên / dưới (mm)', 'Top / bottom lip (mm)'), p => (p.s.type === 'BOX' ? '—' : `${n(p.s.lipTop, 1)} / ${n(p.s.lipBottom, 1)}`)),
    row(m('Góc mép (°)', 'Lip angle (°)'), p => (p.s.type === 'BOX' ? '—' : n(p.s.lipAngleDeg, 0))),
    row(m('Chiều dày t (mm)', 'Thickness t (mm)'), p => p.s.thickness, 2), row(m('Bán kính trong R (mm)', 'Inside radius R (mm)'), p => p.s.insideRadius, 2),
    row('A (mm²)', p => p.g.A), row('I_{x} (cm⁴)', p => p.g.Ix / 1e4, 2), row('I_{y} (cm⁴)', p => p.g.Iy / 1e4, 2), row('I_{xy} (cm⁴)', p => p.g.Ixy / 1e4, 2),
    row(m('S_{x} thớ trên (cm³)', 'S_{x} top fibre (cm³)'), p => p.g.SxTop / 1e3, 2), row(m('S_{x} thớ dưới (cm³)', 'S_{x} bottom fibre (cm³)'), p => p.g.SxBottom / 1e3, 2),
    row(m('S_{y} trái / phải (cm³)', 'S_{y} left / right (cm³)'), p => `${n(p.g.SyLeft / 1e3, 2)} / ${n(p.g.SyRight / 1e3, 2)}`),
    row('J (mm⁴)', p => p.g.J), row('C_{w} (cm⁶)', p => (p.s.type === 'BOX' ? '—' : p.g.Cw / 1e6)), row(m('Khối lượng (kg/m)', 'Mass (kg/m)'), p => p.g.A * 7.85e-3, 2),
  ]))
  const braceText = { CONTINUOUS: m('liên tục', 'continuous'), POINTS: m('tại các điểm giằng', 'at the brace points'), SUPPORTS: m('chỉ tại gối', 'at supports only') }
  const anyPoints = [form.topBrace, form.bottomBrace].includes('POINTS')
  add(m('Sơ đồ tính', 'Beam scheme'),
    schemeFigure({ geometry, braces: anyPoints ? bracePositions(form) : [], names: form.spans.map((_, i) => nameOf(i)), n, title: m(`Sơ đồ tính, mm. Tam giác: gối${geometry.laps.length ? '; vàng: đoạn nối chồng (trái + phải)' : ''}${anyPoints ? '; xanh lá: điểm giằng ngoài mặt phẳng' : ''}`, `Beam scheme, mm. Triangles: supports${geometry.laps.length ? '; yellow: laps (left + right)' : ''}${anyPoints ? '; green: out-of-plane brace points' : ''}`) }),
    text({ SIMPLE: m('Dầm đơn giản.', 'Simple beam.'), CONTINUOUS: m('Dầm liên tục, không nối chồng.', 'Continuous beam without laps.'), CONTINUOUS_LAPPED: m('Dầm liên tục có nối chồng. Trong đoạn nối, độ cứng là tổng của hai thanh và nội lực chia theo mô men quán tính.', 'Continuous beam with laps. In a lap the stiffness is the sum of both members and the forces are shared by moment of inertia.') }[form.scheme]),
    table([m('Nhịp', 'Span'), m('Chiều dài (mm)', 'Length (mm)'), m('Tiết diện', 'Section'), m('Điểm giằng, cách gối trái (mm)', 'Brace points from the left support (mm)')], form.spans.map((L, i) => [String(i + 1), n(L, 0), nameOf(i), spanBraces(form.braces[i], L, form.braceMode).map(v => n(v, 0)).join('; ') || '—'])),
    hasOverhang(form) && [
      table([m('Đoạn công xôn', 'Overhang'), m('Chiều dài (mm)', 'Length (mm)'), m('Tiết diện', 'Section'), m('Điểm giằng, cách gối biên (mm)', 'Brace points from the end support (mm)')], [['left', 'overhangLeft', 0], ['right', 'overhangRight', sections.length - 1]].filter(([k]) => overhangLengths(form)[k] > 0).map(([k, id, i]) => [zone(id), n(overhangLengths(form)[k], 0), nameOf(i), parsePositions(form.overhangs[k].braces).map(v => n(v, 0)).join('; ') || '—'])),
      text(m('Vị trí x tính từ gối 1, âm trên đoạn công xôn trái. Đầu công xôn không giằng: L_{b} lấy 2 lần chiều dài đoạn sát đầu tự do (K = 2) và C_{b} = 1 theo F2.1.1.', 'x is measured from support 1 and is negative in the left overhang. At an unbraced free end L_{b} is twice the length of the segment next to it (K = 2) and C_{b} = 1 by F2.1.1.')),
    ],
    geometry.laps.length && table([m('Gối', 'Support'), m('Nối trái (mm)', 'Lap left (mm)'), m('Nối phải (mm)', 'Lap right (mm)')], geometry.laps.map(l => [String(l.support + 1), n(l.left, 0), n(l.right, 0)])),
    text(m(`Giằng cánh trên: ${braceText[form.topBrace]}. Giằng cánh dưới: ${braceText[form.bottomBrace]}.`, `Top flange bracing: ${braceText[form.topBrace]}. Bottom flange bracing: ${braceText[form.bottomBrace]}.`)
      + (form.scheme === 'CONTINUOUS_LAPPED' ? ` ${form.lapsBraced ? m('Đoạn nối được coi là đã giằng.', 'Laps are treated as braced.') : m('Đoạn nối không được coi là đã giằng.', 'Laps are not treated as braced.')}` : '')
      + (form.inflectionPointAsBrace ? ` ${m('Điểm uốn được coi là điểm giằng; đây là giả thiết của kỹ sư.', 'Inflection points are treated as braces; this is an engineering assumption.')}` : '')),
    text(form.support.webBolted ? m('Phản lực truyền qua bu lông bản bụng nên không kiểm tra bẹp bụng.', 'Reactions enter through web bolts, so web crippling is not checked.') : m(`Cánh tựa lên gối, bề rộng gối N = ${n(form.support.bearingLength, 0)} mm, ${form.support.fastened ? 'có' : 'không'} bắt vào gối.`, `Flange bears on the support, N = ${n(form.support.bearingLength, 0)} mm, ${form.support.fastened ? 'fastened' : 'not fastened'}.`)))
  const names = Object.fromEntries(form.cases.map(k => [k, caseName(k, locale === 'vi')]))
  const methods = [method, 'deflection']
  const own = input.members.map(x => grossProperties(x.section).A * 7.7e-5) // kN/m
  const ownText = form.selfWeight ? [...new Set(own.map(v => n(v, 3)))].join('; ') : ''
  const extent = l => { if (l.type === 'POINT') return `x = ${n(l.x1, 0)}; ${l.bearing > 0 ? `N = ${n(l.bearing, 0)}` : m('truyền vào bụng', 'to the web')}`; const [a, b] = extentOf(l, beamRange(form)); return Math.abs(a - beamRange(form).start) < 1 && Math.abs(b - beamRange(form).end) < 1 ? m('toàn dầm', 'full length') : `${n(a, 0)} – ${n(b, 0)}` }
  const directionName = a => ({ 0: m('theo bản bụng', 'along the web'), 90: m('ngang bản bụng', 'across the web') }[a] ?? `${n(gridAngle(a), 1)}°`)
  const sides = { WEB: '', ACROSS: `, ${m('ngang bản bụng', 'across the web')}` }
  const drawn = factors => ['WEB', 'ACROSS'].map(direction => ({ direction, ...loadRows({ form, factors, direction }) })).filter(r => r.parts.length || r.points.length)
  const caseRows = form.cases.flatMap(k => drawn({ [k]: 1 }).map(r => ({ ...r, name: names[k] + sides[r.direction] })))
  add(m('Tải trọng và tổ hợp', 'Loads and combinations'),
    text(m('Tải dương hướng xuống; tải ngang dương hướng sang phải tiết diện. Tải nghiêng được tách thành hai thành phần; góc 0° hướng sang phải, 90° hướng lên.', 'Positive loads act downwards; positive loads across the web act to the right of the section. Inclined loads are split into both components; 0° points right and 90° up.') + (form.selfWeight ? ` ${m(`D còn cộng trọng lượng bản thân ${ownText} kN/m${form.selfWeightAcross ? ', tác dụng ngang bản bụng' : ''} (không vẽ trên sơ đồ tải).`, `D also includes the self weight of ${ownText} kN/m${form.selfWeightAcross ? ', acting across the web' : ''} (not drawn in the load diagram).`)}` : '')),
    caseRows.length > 0 && loadFigure({ geometry, rows: caseRows, n, dimensions: true, braces: anyPoints ? bracePositions(form) : [], title: m('Sơ đồ tải trọng theo từng loại tải; tải phân bố kN/m, tải tập trung kN, chiều dài mm', 'Load diagram of each load case; line loads kN/m, point loads kN, lengths mm') }),
    table([m('Loại tải', 'Load case'), m('Dạng', 'Type'), m('Hướng', 'Direction'), m('Giá trị', 'Value'), m('Phạm vi, từ gối 1 (mm)', 'Extent, from support 1 (mm)')], form.loadItems.map(plainLoad).map(l => [names[l.case], { UNIFORM: m('phân bố đều', 'uniform'), LINEAR: m('phân bố tuyến tính', 'linear'), POINT: m('tập trung', 'point') }[l.type], directionName(l.angle), l.type === 'POINT' ? `${n(l.w, 3)} kN` : l.type === 'LINEAR' ? `${n(l.w, 3)} → ${n(l.w2, 3)} kN/m` : `${n(l.w, 3)} kN/m`, extent(l)])),
    text(isPreset(form)
      ? m(`Tổ hợp cơ bản theo ASCE ${form.combinationCode}, mục ${EDITIONS[form.combinationCode].clauses[method]}; W và E ở mức cường độ.`, `Basic combinations of ASCE ${form.combinationCode}, section ${EDITIONS[form.combinationCode].clauses[method]}; W and E are strength-level.`)
      : m('Tổ hợp do người dùng nhập.', 'Combinations entered by the user.')),
    table([m('Nhóm', 'Group'), m('Tổ hợp', 'Combination')], methods.flatMap(k => form.combinations.filter(c => c.method === k).map((c, i) => [k === 'deflection' ? m('Độ võng', 'Deflection') : k, `${i + 1}: ${combinationName(c)}`]))),
    result.weakAnalysis && text(form.weakSupports === 'SUPPORTS' ? m('Gối theo phương ngang: chỉ các gối chính.', 'Lateral supports: main supports only.') : m('Gối theo phương ngang: các gối chính và điểm giằng. Hệ giằng phải truyền được các phản lực ngang này vào kết cấu.', 'Lateral supports: main supports and brace points. The bracing must carry these lateral reactions to the structure.')))

  // ---- forces ----
  add(m('Nội lực', 'Internal forces'),
    text(m('Phân tích đàn hồi bậc nhất. Mô men dương gây nén thớ trên. Giá trị tại đoạn nối là tổng của hai thanh.', 'First-order elastic analysis. Positive moment compresses the top fibre. Values inside a lap are the total of both members.')),
    table([m('Tổ hợp', 'Combination'), 'M_{max} (kN·m)', 'M_{min} (kN·m)', '|V|_{max} (kN)', m('Phản lực lớn nhất / nhỏ nhất (kN)', 'Largest / smallest reaction (kN)')], result.analysis[method].combinations.map(c => {
      const R = c.reactions.map(r => r.R)
      return [c.id, `${n(c.extrema.M.max.value / 1e6, 3)} (x = ${metres(c.extrema.M.max.x)} m)`, `${n(c.extrema.M.min.value / 1e6, 3)} (x = ${metres(c.extrema.M.min.x)} m)`, n(Math.max(Math.abs(c.extrema.V.max.value), Math.abs(c.extrema.V.min.value)) / 1e3, 3), `${n(Math.max(...R) / 1e3, 3)} / ${n(Math.min(...R) / 1e3, 3)}`]
    })))

  const runs = result.analysis[method].combinations
  const worst = group.worst
  const run = runs.find(c => c.id === worst?.combination)
  const envelope = envelopePoints(runs, 'M')
  const checkName = () => labels[worst.check]
  const shears = envelopePoints(runs, 'V')
  add(m('Biểu đồ bao nội lực', 'Envelope of internal forces'),
    diagramFigure({ geometry, curves: [{ points: envelope.max }, { points: envelope.min, color: '#b0673a' }], n, divisor: 1e6, unit: 'kN·m', title: m(`Biểu đồ bao M_{x} của ${runs.length} tổ hợp ${method}, vẽ về phía thớ kéo`, `M_{x} envelope of ${runs.length} ${method} combinations, drawn on the tension side`) }),
    diagramFigure({ geometry, curves: [{ points: shears.max }, { points: shears.min, color: '#b0673a' }], n, divisor: 1e3, unit: 'kN', flip: -1, peaksAtSupports: true, title: m(`Biểu đồ bao lực cắt V của ${runs.length} tổ hợp ${method}`, `Shear V envelope of ${runs.length} ${method} combinations`) }),
    result.weakAnalysis && (() => { const e = envelopePoints(result.weakAnalysis[method].combinations, 'M'); return diagramFigure({ geometry, curves: [{ points: e.max }, { points: e.min, color: '#b0673a' }], n, divisor: 1e6, digits: 3, unit: 'kN·m', title: m('Biểu đồ bao M_{y}', 'M_{y} envelope') }) })())
  if (run) add(m('Tổ hợp bất lợi nhất', 'Worst combination'),
    { ratio: worst.ratio, ...text(m(`Tổ hợp ${run.id} cho tỉ số lớn nhất ${n(worst.ratio, 3)}: ${checkName().toLowerCase()} tại ${place(worst)}. Nét đứt đỏ là vị trí này.`, `Combination ${run.id} gives the largest ratio, ${n(worst.ratio, 3)}: ${checkName().toLowerCase()} at ${place(worst)}. The dashed red line marks it.`)) },
    loadFigure({ geometry, rows: ['WEB', 'ACROSS'].filter(d => d === 'WEB' || result.weakAnalysis).map(direction => { const c = form.combinations.filter(q => q.method === method)[runs.indexOf(run)]; const { method: _, ...factors } = c; return loadRows({ form, factors, direction, own, name: `${run.id}${sides[direction]}` }) }), n, dimensions: true, title: m('Tải trọng đã nhân hệ số của tổ hợp này, gồm trọng lượng bản thân nếu có', 'Factored loads of this combination, including self weight if used') }),
    diagramFigure({ geometry, curves: [{ points: stationPoints(run, 'M') }], n, divisor: 1e6, unit: 'kN·m', at: worst.x, title: m(`Mô men M_{x}, tổ hợp ${run.id}`, `Moment M_{x}, combination ${run.id}`) }),
    diagramFigure({ geometry, curves: [{ points: stationPoints(run, 'V'), color: '#b0673a' }], n, divisor: 1e3, unit: 'kN', at: worst.x, flip: -1, peaksAtSupports: true, title: m(`Lực cắt V, tổ hợp ${run.id}`, `Shear V, combination ${run.id}`) }),
    result.weakAnalysis && diagramFigure({ geometry, curves: [{ points: stationPoints(result.weakAnalysis[method].combinations.find(c => c.id === run.id), 'M') }], n, divisor: 1e6, digits: 3, unit: 'kN·m', at: worst.x, title: m(`Mô men M_{y}, tổ hợp ${run.id}`, `Moment M_{y}, combination ${run.id}`) }))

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
      text(m('Cánh nén có thể oằn ngang và xoắn giữa hai điểm giằng; F_{n} là ứng suất giới hạn của dạng này, không vượt F_{y}.', 'The compression flange can move sideways and twist between brace points; F_{n} is the stress limit of this mode and never exceeds F_{y}.')),
      calc('M_{y}', 'S_{fy} F_{y}', kNm(G.My), 'F2.1-2', `${cm3(G.My / material.Fy)} × ${n(material.Fy, 0)}`)]
    if (G.Fcre === null) lines.push(calc('F_{n}', m('được giằng đủ, F_{n} = F_{y}', 'adequately braced, F_{n} = F_{y}'), MPa(G.Fn), G.clause))
    else {
      lines.push(calc('L_{b}; C_{b}', '', `${c.K ? `${c.K} × ${n(G.Lb / c.K, 0)} = ` : ''}${n(G.Lb, 0)} mm; ${n(G.Cb, 3)}`, form.cbAuto ? 'F2.1.1-2' : 'C_{b} = 1, F2.1.1'))
      if (G.terms) lines.push(
        calc('P_{e}', 'π^{2} E (I_{x} I_{y} − I_{xy}^{2}) / (I_{x} L_{b}^{2})', kN(G.terms.Pe)), calc('T', 'G J + π^{2} E C_{w} / L_{b}^{2}', `${n(G.terms.T / 1e6, 2)} N·m²`), calc('β', m('số hạng tiết diện không đối xứng', 'monosymmetry term'), `${n(G.terms.beta, 2)} mm`),
        calc('M_{cr}', c.demand >= 0 ? 'P_{e}/2 [−β + √(β^{2} + 4T/P_{e})]' : 'P_{e}/2 [β + √(β^{2} + 4T/P_{e})]', kNm(G.terms.Mcr), m('phân tích đàn hồi', 'elastic analysis')), calc('F_{cre}', 'C_{b} M_{cr} / S_{f}', MPa(G.Fcre), G.clause, `${n(G.Cb, 3)} × ${kNm(G.terms.Mcr)} / ${cm3(G.Sf)}`))
      else lines.push(calc('F_{cre}', box ? 'C_{b} π √(E G J I_{y}) / (L_{b} S_{f})' : 'C_{b} r_{o} A √(σ_{ey} σ_{t}) / S_{f}', MPa(G.Fcre), G.clause))
      const zone = G.Fcre >= 2.78 * material.Fy ? ['F_{cre} ≥ 2.78 F_{y}: F_{n} = F_{y}', 'F2.1-3'] : G.Fcre > 0.56 * material.Fy ? ['10/9 F_{y} [1 − 10 F_{y} / (36 F_{cre})]', 'F2.1-4'] : ['F_{cre} ≤ 0.56 F_{y}: F_{n} = F_{cre}', 'F2.1-5']
      lines.push(calc('F_{n}', zone[0], MPa(G.Fn), zone[1], zone[1] === 'F2.1-4' ? `10/9 × ${n(material.Fy, 0)} × [1 − 10 × ${n(material.Fy, 0)} / (36 × ${n(G.Fcre, 1)})]` : ''))
    }
    lines.push(calc('M_{ne}', 'S_{f} F_{n} ≤ M_{y}', kNm(G.Mne), 'F2.1-1', `${cm3(G.Sf)} × ${n(G.Fn, 1)}`),
      sub(m('Mất ổn định cục bộ, F3.1, tiết diện hữu hiệu tại ứng suất F_{n}', 'Local buckling, F3.1, effective section at stress F_{n}')),
      text(m('Các tấm mỏng chịu nén mất ổn định cục bộ nên chỉ một phần bề rộng làm việc; S_{e} tính từ bề rộng hữu hiệu.', 'Thin plates in compression buckle locally, so only part of their width works; S_{e} comes from the effective widths.')))
    const { web, flange, lip } = { web: Object.entries(e.detail).find(([k]) => !['flange', 'lip'].includes(k))?.[1], flange: e.detail.flange, lip: e.detail.lip }
    if (web) lines.push(calc(m('Bụng', 'Web'), `k = ${n(web.k)}`, web.full ? m('hữu hiệu toàn bộ', 'fully effective') : `b_{1} = ${n(web.b1, 1)} mm; b_{2} = ${n(web.b2, 1)} mm`, '1.1.2'))
    if (flange) lines.push(calc(m('Cánh nén', 'Compression flange'), flange.k ? `k = ${n(flange.k)}${flange.RI === undefined ? '' : `; R_{I} = ${n(flange.RI)}`}` : 'w/t ≤ 0.328 S', `b = ${n(flange.b, 1)} mm`, flange.RI === undefined ? '1.1' : '1.3'))
    if (lip) lines.push(calc(m('Mép nén', 'Compression lip'), lip.k ? `k = ${n(lip.k)}` : '', `d_{s} = ${n(lip.reduced, 1)} mm`, '1.2.2; 1.3'))
    lines.push(calc('S_{e}; S_{et}', m('thớ nén; thớ kéo', 'compression; tension fibre'), `${n(e.Se / 1e3, 2)} cm³; ${n(e.Set / 1e3, 2)} cm³`, L.clause), calc('M_{nl}', 'S_{e} F_{n} ≤ S_{et} F_{y}', kNm(L.Mnl), L.clause, `min(${cm3(e.Se)} × ${n(G.Fn, 1)}; ${cm3(e.Set)} × ${n(material.Fy, 0)})`),
      sub(m('Mất ổn định méo, F4', 'Distortional buckling, F4')),
      text(m('Cánh và mép cùng xoay quanh góc nối với bụng; F_{crd} so độ cứng xoay với tác dụng gây mất ổn định của ứng suất nén.', 'The flange and lip rotate together about the web corner; F_{crd} compares the rotational stiffness with the destabilising effect of the compression stress.')))
    if (D.status === 'COMPUTED') lines.push(
      calc('L', m('min(L_{crd}, L_{m})', 'min(L_{crd}, L_{m})'), `${n(D.L, 0)} mm`, '2.3.3.3-4'),
      calc('k_{φfe}; k_{φwe}', m('độ cứng xoay đàn hồi của cánh và của bụng', 'elastic rotational stiffness of flange and web'), `${n(D.terms.kfe / 1e3, 3)}; ${n(D.terms.kwe / 1e3, 3)} kN`, '2.3.1.3-3; 2.3.3.3-5'), calc('k_{φfg}; k_{φwg}', m('độ cứng xoay hình học của cánh và của bụng', 'geometric rotational stiffness of flange and web'), `${n(D.terms.kfg, 1)}; ${n(D.terms.kwg, 1)} mm²`, '2.3.1.3-5; 2.3.3.3-6'),
      calc('F_{crd}', 'β (k_{φfe} + k_{φwe} + k_{φ}) / (k_{φfg} + k_{φwg}); β = 1; k_{φ} = 0', MPa(D.Fcrd), '2.3.3.3-2', `(${n(D.terms.kfe, 1)} + ${n(D.terms.kwe, 1)}) / (${n(D.terms.kfg, 2)} + ${n(D.terms.kwg, 2)})`), calc('λ_{d}', '√(M_{y} / M_{crd}); M_{crd} = S_{f} F_{crd}', n(D.lambda, 3), 'F4.1', `√(${kNm(G.My)} / ${kNm(D.Mcrd ?? D.Fcrd * G.Sf)})`),
      calc('M_{nd}', D.lambda <= 0.673 ? 'M_{y}' : '[1 − 0.22 (M_{crd}/M_{y})^{0.5}] (M_{crd}/M_{y})^{0.5} M_{y}', kNm(D.Mnd), 'F4.1', D.lambda <= 0.673 ? '' : `[1 − ${n(0.22)} × ${n(1 / D.lambda, 3)}] × ${n(1 / D.lambda, 3)} × ${kNm(G.My)}`))
    else lines.push(text(box ? m('Không áp dụng cho tiết diện kín.', 'Not applicable to a closed section.') : m('Không áp dụng cho cánh không có mép.', 'Not applicable to a flange without a lip.')))
    lines.push(sub(m('Kết luận', 'Conclusion')), calc('M_{n}', 'min(M_{ne}, M_{nl}, M_{nd})', kNm(s.Mn), 'F1', `min(${[G.Mne, L.Mnl, ...(D.status === 'COMPUTED' ? [D.Mnd] : [])].map(v => n(v / 1e6, 3)).join('; ')})`), design('M', s.Mn, FACTORS.flexure, kNm), calc(m('Mô men yêu cầu', 'Required moment'), m('từ phân tích nội lực', 'from the analysis'), kNm(c.demand)), share(c.demand, c.capacity, kNm, 'F1'))
    add(m('Kiểm tra uốn', 'Flexure'), lines)
  }
  if (g.shear) {
    const c = g.shear
    const s = shearStrength(sections[c.member], material)
    recomputed.shear = s.Vn
    const branch = s.lambda <= 0.815 ? ['V_{y}', 'G2.1-1'] : s.lambda <= 1.227 ? ['0.815 √(V_{cr} V_{y})', 'G2.1-2'] : ['V_{cr}', 'G2.1-3']
    add(m('Kiểm tra cắt', 'Shear'), at(c), calc('V_{y}', '0.6 A_{w} F_{y}; A_{w} = h t', kN(s.Vy), 'G2.1-5', `${n(0.6, 1)} × ${n(s.h, 1)} × ${n(sections[c.member].input.thickness)} × ${n(material.Fy, 0)}`), calc('V_{cr}', `π^{2} E k_{v} A_{w} / [12 (1 − μ^{2}) (h/t)^{2}]; k_{v} = 5.34; h = ${n(s.h, 1)} mm`, kN(s.Vcr), 'G2.3', `π² × ${n(material.E, 0)} × ${n(5.34)} × ${n(s.h * sections[c.member].input.thickness, 1)} / [12 × (1 − ${n(material.nu, 1)}²) × ${n(s.h / sections[c.member].input.thickness, 1)}²]`),
      calc('λ_{v}', '√(V_{y} / V_{cr})', n(s.lambda, 3), 'G2.1-4', `√(${n(s.Vy / 1e3, 3)} / ${n(s.Vcr / 1e3, 3)})`), calc('V_{n}', branch[0] + (s.webs > 1 ? m('; hai bụng', '; two webs') : ''), kN(s.Vn), branch[1]), design('V', s.Vn, FACTORS.shear, kN), calc(m('Lực cắt yêu cầu', 'Required shear'), m('từ phân tích nội lực', 'from the analysis'), kN(c.demand)), share(c.demand, c.capacity, kN, 'G2.1'))
  }
  if (g.bendingShear) {
    const c = g.bendingShear
    recomputed.bendingShear = Math.hypot(c.demand.M / c.capacity.M, c.demand.V / c.capacity.V)
    add(m('Uốn và cắt đồng thời', 'Combined bending and shear'), at(c), calc('M; V', m('từ phân tích nội lực', 'from the analysis'), `${kNm(c.demand.M)}; ${kN(c.demand.V)}`), calc('M_{a,o}; V_{a}', m('M_{a,o} lấy tại F_{n} = F_{y}', 'M_{a,o} at F_{n} = F_{y}'), `${kNm(c.capacity.M)}; ${kN(c.capacity.V)}`, 'F3; G2'), ratioLine(c.ratio, '√[(M/M_{a,o})^{2} + (V/V_{a})^{2}]', 'H2-1', `√(${n(Math.abs(c.demand.M / c.capacity.M), 3)}² + ${n(Math.abs(c.demand.V / c.capacity.V), 3)}²)`))
  }
  if (g.webCrippling) {
    const c = g.webCrippling
    const s = webCripplingStrength(sections[c.member], material, { loadCase: c.loadCase, bearingLength: c.bearing.N, fastened: c.bearing.fastened, flange: c.bearing.flange, overhang: c.bearing.overhang, boxAsSingleWebs: form.boxAsSingleWebs })
    recomputed.webCrippling = s.Pn
    const k = s.coefficients
    const webHeight = sections[c.member].elements.find(e => e.role === 'web').length
    const P1 = s.overhang ? s.overhang.base : s.Pn
    add(c.load ? m('Bẹp bụng dưới tải tập trung', 'Web crippling under a concentrated load') : m('Bẹp bụng tại gối', 'Web crippling at supports'), at(c), calc(m('Trường hợp', 'Load case'), `C = ${k.C}; C_{R} = ${k.CR}; C_{N} = ${k.CN}; C_{h} = ${k.Ch}`, c.loadCase, s.clause.replace(/G5-\d, /, '')),
      c.bearing.overhang > 0 && text(m(`Thanh kết thúc cách mép diện tựa ${n(c.bearing.overhang, 0)} mm, không quá 1,5h = ${n(1.5 * webHeight, 0)} mm, nên tính như đầu thanh (EOF).`, `The member ends ${n(c.bearing.overhang, 0)} mm past the bearing edge, not more than 1.5h = ${n(1.5 * webHeight, 0)} mm, so the end case (EOF) applies.`)),
      calc('P_{n}', 'C t^{2} F_{y} sin θ [1 − C_{R} √(R/t)] [1 + C_{N} √(N/t)] [1 − C_{h} √(h/t)]' + (s.webs > 1 ? m('; hai bụng', '; two webs') : ''), kN(P1), 'G5-1', `${s.webs > 1 ? '2 × ' : ''}${k.C} × ${n(sections[c.member].input.thickness)}² × ${n(material.Fy, 0)} × [1 − ${k.CR} √(${n(sections[c.member].input.insideRadius, 1)}/t)] × [1 + ${k.CN} √(${n(c.bearing.N, 0)}/t)] × [1 − ${k.Ch} √(h/t)]`.replace(/(?<=[ ×])(\d)\.(?=\d)/g, locale === 'vi' ? '$1,' : '$1.')),
      s.overhang && [calc('α', '1.34 (L_{o}/h)^{0.26} / [0.009 (h/t) + 0.3] ≥ 1', n(s.overhang.alpha, 3), 'G5-3', `L_{o}/h = ${n(s.overhang.length / webHeight, 3)}; h/t = ${n(webHeight / sections[c.member].input.thickness, 1)}`), calc('P_{nc}', m('α P_{n}, không lớn hơn P_{n} của trường hợp trong thanh (IOF)', 'α P_{n}, not above P_{n} of the interior case (IOF)'), kN(s.Pn), 'G5-2')],
      design('P', s.Pn, s.factor, kN), calc(c.load ? m('Tải tập trung yêu cầu', 'Required concentrated load') : m('Phản lực yêu cầu', 'Required reaction'), m('từ phân tích nội lực', 'from the analysis'), kN(c.demand)), share(c.demand, c.capacity, kN, 'G5'),
      s.assumption && text(m('Giả thiết: mỗi bụng hộp tính như một bụng C đơn với hệ số A1.2(c).', 'Assumption: each box web is treated as a single C web with the A1.2(c) factors.')))
  }
  if (g.bendingCrippling) {
    const c = g.bendingCrippling
    const [a, b] = c.clause === 'H3-3' ? [0.86, 1.65] : [0.91, 1.33]
    recomputed.bendingCrippling = a * Math.abs(c.demand.P) / c.nominal.Pn + Math.abs(c.demand.M) / c.nominal.Mno
    add(m('Uốn và bẹp bụng đồng thời', 'Combined bending and web crippling'), at(c), calc('P; M', '', `${kN(c.demand.P)}; ${kNm(c.demand.M)}`), calc('P_{n}; M_{no}', c.clause === 'H3-3' ? m('tổng của hai thanh Z', 'total of both Z members') : '', `${kN(c.nominal.Pn)}; ${kNm(c.nominal.Mno)}`, 'G5; F3'),
      calc(m('Vế trái', 'Left side'), `${a} P/P_{n} + M/M_{no}`, n(c.value, 3), c.clause, `${n(a)} × ${n(Math.abs(c.demand.P) / c.nominal.Pn, 3)} + ${n(Math.abs(c.demand.M) / c.nominal.Mno, 3)}`), calc(m('Giới hạn', 'Limit'), lrfd ? `${b} φ; φ = 0.90` : `${b} / Ω; Ω = 1.70`, n(c.limit, 3), c.clause), ratioLine(c.ratio, m('vế trái / giới hạn', 'left side / limit'), c.clause, `${n(c.value, 3)} / ${n(c.limit, 3)}`))
  }
  const weakOf = c => weakAxisStrength(sections[c.member], material, c.optionsY)
  const face = c => text(m(`Mặt chịu nén: ${c.optionsY.sign === 'positive' ? 'trái' : 'phải'}.`, `Compression face: ${c.optionsY.sign === 'positive' ? 'left' : 'right'}.`))
  if (g.flexureY) {
    const c = g.flexureY
    const s = weakOf(c)
    const e = s.local.effective
    const D = s.distortional
    recomputed.flexureY = s.Mn
    const parts = Object.entries(e.detail).map(([id, d]) => {
      const name = id.startsWith('web') ? m('Bụng', 'Web') : id.startsWith('flange') ? m('Cánh', 'Flange') : m('Mép', 'Lip')
      const which = id.endsWith('top') ? m(' trên', ', top') : id.endsWith('bottom') ? m(' dưới', ', bottom') : ''
      return calc(name + which, d.full ? '' : `k = ${n(d.k)}${d.RI === undefined ? '' : `; R_{I} = ${n(d.RI)}`}`, d.full ? m('hữu hiệu toàn bộ', 'fully effective') : `b = ${n(d.b, 1)} mm`, id.startsWith('web') ? '1.1' : id.startsWith('lip') ? '1.2.1' : d.RI === undefined ? '1.1.2' : '1.3')
    })
    add(m('Uốn quanh trục y', 'Flexure about the y axis'), at(c), face(c), s.lowerOfBothDirections && text(m('Hai cánh không bằng nhau: lấy cường độ nhỏ hơn của hai chiều uốn.', 'Unequal flanges: the lower strength of both bending directions is used.')),
      calc('M_{y}', 'S_{y,min} F_{y}', kNm(s.My), 'F2.1-2', `${cm3(s.My / material.Fy)} × ${n(material.Fy, 0)}`),
      s.Fcre !== null && calc('F_{cre}', m('M_{cr} / S_{f} theo phân tích đàn hồi', 'M_{cr} / S_{f} by elastic analysis') + `; L_{x} = ${n(c.optionsY.Lx, 0)} mm; L_{t} = ${n(c.optionsY.Lt, 0)} mm`, MPa(s.Fcre), sections[c.member].input.type === 'C' ? 'F2.1.2-1' : 'F2.1'),
      calc('F_{n}', s.Fcre === null ? 'F_{n} = F_{y}' : m('từ F_{cre} và F_{y}, như phần uốn quanh trục x', 'from F_{cre} and F_{y}, as for the x axis'), MPa(s.Fn), 'F2.1-3 … F2.1-5'),
      calc('M_{ne}', 'S_{f} F_{n} ≤ M_{y}', kNm(s.states[0].Mn), 'F2.1-1', `${cm3(s.Sf)} × ${n(s.Fn, 1)}`), parts,
      calc('S_{e}; S_{et}', m('thớ nén; thớ kéo', 'compression; tension fibre'), `${n(e.Se / 1e3, 2)} cm³; ${n(e.Set / 1e3, 2)} cm³`, 'F3.1-1'), calc('M_{nl}', 'min(S_{e} f; S_{et} F_{y})', kNm(s.local.Mnl), 'F3.1-1', `min(${cm3(e.Se)} × ${n(s.local.f, 1)}; ${cm3(e.Set)} × ${n(material.Fy, 0)})`),
      D && calc('M_{nd}', m('M_{crd} theo dải hữu hạn', 'M_{crd} by finite strip'), kNm(D.Mnd), 'F4.1', D.Mnd >= s.My ? `M_{y}; M_{crd} = ${kNm(D.Mcrd)}` : `[1 − ${n(0.22)} × ${n(Math.sqrt(D.Mcrd / s.My), 3)}] × ${n(Math.sqrt(D.Mcrd / s.My), 3)} × ${kNm(s.My)}; M_{crd} = ${kNm(D.Mcrd)}`),
      calc('M_{n}', D ? 'min(M_{ne}, M_{nl}, M_{nd})' : 'min(M_{ne}, M_{nl})', kNm(s.Mn), 'F1'), design('M', s.Mn, FACTORS.flexure, kNm), calc(m('Mô men yêu cầu', 'Required moment'), m('từ phân tích nội lực', 'from the analysis'), kNm(c.demand)), share(c.demand, c.capacity, kNm, 'F1'))
  }
  if (g.shearY) {
    const c = g.shearY
    const s = flangeShearStrength(sections[c.member], material)
    recomputed.shearY = s.Vn
    add(m('Cắt theo phương cánh', 'Shear along the flanges'), at(c), calc('V_{n}', m('tổng của hai cánh, mỗi cánh k_{v} = 5.34', 'sum of both flanges, each with k_{v} = 5.34'), kN(s.Vn), 'G2.1'), design('V', s.Vn, FACTORS.shear, kN), share(c.demand, c.capacity, kN, 'G2.1'))
  }
  if (g.bendingShearY) {
    const c = g.bendingShearY
    recomputed.bendingShearY = Math.hypot(c.demand.M / c.capacity.M, c.demand.V / c.capacity.V)
    add(m('Uốn và cắt, trục y', 'Bending and shear, y axis'), at(c), calc('M; V', m('từ phân tích nội lực', 'from the analysis'), `${kNm(c.demand.M)}; ${kN(c.demand.V)}`), calc('M_{a,o}; V_{a}', '', `${kNm(c.capacity.M)}; ${kN(c.capacity.V)}`, 'F3; G2'), ratioLine(c.ratio, '√[(M/M_{a,o})^{2} + (V/V_{a})^{2}]', 'H2-1', `√(${n(Math.abs(c.demand.M / c.capacity.M), 3)}² + ${n(Math.abs(c.demand.V / c.capacity.V), 3)}²)`))
  }
  if (g.biaxial) {
    const c = g.biaxial
    const x = strengthOf({ ...c, demand: c.demand.Mx }, c.demand.Mx)
    const y = weakOf(c)
    // I6.2.1 strengths come from the R factor and are kept as checked.
    const Mnx = c.governing.x === 'uplift' ? c.nominal.Mx : x.Mn
    const [Max, May] = [Mnx, y.Mn].map(v => available(v, FACTORS.flexure, method))
    recomputed.biaxial = Math.abs(c.demand.Mx) / Max + Math.abs(c.demand.My) / May
    add(m('Uốn hai phương đồng thời', 'Biaxial bending'), at(c), face(c),
      calc('M_{x}; M_{y}', m('từ phân tích nội lực, cùng tổ hợp', 'from the analysis, same combination'), `${kNm(c.demand.Mx)}; ${kNm(c.demand.My)}`),
      calc('M_{nx}', m('tính như phần uốn, tại vị trí này', 'as in the flexure part, at this place') + (c.Lb ? `; L_{b} = ${n(c.Lb, 0)} mm; C_{b} = ${n(c.Cb, 3)}` : ''), kNm(Mnx), 'F1', c.governing.x === 'uplift' ? '' : `min(${[x.global.Mne, x.local.Mnl, ...(x.distortional.status === 'COMPUTED' ? [x.distortional.Mnd] : [])].map(v => n(v / 1e6, 3)).join('; ')})`),
      calc('M_{ny}', m('tính như phần uốn quanh trục y', 'as in the y-axis part'), kNm(y.Mn), 'F1', `min(${y.states.map(v => n(v.Mn / 1e6, 3)).join('; ')})`),
      calc('M_{ax}; M_{ay}', factor(FACTORS.flexure), `${kNm(Max)}; ${kNm(May)}`, lrfd ? 'B3.2.2' : 'B3.2.1'),
      ratioLine(c.ratio, 'M_{x}/M_{ax} + M_{y}/M_{ay}', 'H1.2-1', `${n(Math.abs(c.demand.Mx) / Max, 3)} + ${n(Math.abs(c.demand.My) / May, 3)}`))
  }
  const d = result.deflection.worst
  if (d) add(m('Độ võng', 'Deflection'), text(`${m('Tổ hợp', 'Combination')} ${d.combination}; ${zone(d.zone)}.`), calc('I', m('mô men quán tính hữu hiệu ở mức sử dụng', 'effective moment of inertia at service level'), `${n(result.deflectionInertia.values[{ overhangLeft: 0, overhangRight: sections.length - 1 }[d.zone] ?? d.zone] / 1e4, 2)} cm⁴`, 'L1'), calc('δ', m('lớn nhất trong đoạn này, từ phân tích với I trên', 'largest in this part of the beam, from the analysis with I above'), `${n(d.demand, 1)} mm`), calc(m('Giới hạn', 'Limit'), `${typeof d.zone === 'number' ? '' : '2'}L/${n(form.deflectionLimit, 0)}`, `${n(d.capacity, 1)} mm`, m('theo dự án', 'by project')), share(d.demand, d.capacity, v => `${n(v, 1)} mm`, ''))

  const open = [...group.notComputed, ...(result.deflection.notComputed ?? [])]
  const verdicts = [group.verdict, result.deflection.verdict]
  const overall = verdicts.includes('FAIL') ? 'FAIL' : verdicts.every(v => v === 'PASS') ? 'PASS' : 'INCOMPLETE'
  add(m('Tổng hợp', 'Summary'), table([m('Kiểm tra', 'Check'), m('Tổ hợp', 'Combination'), m('Vị trí', 'Location'), m('Tỉ số', 'Ratio'), m('Điều khoản', 'Clause')], [...Object.values(g), ...(d ? [d] : [])].map(c => [labels[c.check], c.combination, c.check === 'deflection' ? zone(c.zone) : place(c), { ratio: c.ratio, value: n(c.ratio, 3) }, c.check === 'deflection' ? m('theo dự án', 'by project') : m(c.clause.replace('Table', 'Bảng'), c.clause)])),
    text({ PASS: m('Kết luận: đạt mọi kiểm tra nêu trên.', 'Conclusion: every check above is satisfied.'), FAIL: m('Kết luận: không đạt.', 'Conclusion: not satisfied.'), INCOMPLETE: m('Kết luận: chưa đủ kiểm tra nên chưa thể kết luận đạt.', 'Conclusion: some checks are missing, so the beam cannot be reported as satisfactory.') }[overall]),
    text(m('Chưa kiểm tra trong thuyết minh này:', 'Not checked in this report:')), uncheckedItems(result, form).map(id => text(`– ${uncheckedText(id, locale === 'vi')}`)),
    open.map(c => text(`${m('Chưa tính được', 'Not computed')} – ${labels[c.check]}: ${reasonText(c.reason, locale === 'vi')}`)),
    result[method].checks.some(c => c.check === 'webCrippling' && c.status === 'NOT_REQUIRED' && c.demand < 0) && text(m('Tại gối có phản lực nhổ, cần kiểm tra riêng liên kết neo giữ.', 'Supports with uplift reactions need a separate hold-down connection check.')))
  return { title: title.trim() || m('Thuyết minh tính toán dầm thép tạo hình nguội', 'Cold-formed steel beam calculation'), author: author.trim(), date, method, overall, blocks, recomputed }
}

/** Splits "F_{cre} x^{2}" into [{text, style: '' | 'sub' | 'sup'}] for rendering without HTML strings. */
export const markup = value => String(value).split(/([_^]\{[^}]*\})/).filter(Boolean).map(part => /^[_^]\{/.test(part) ? { text: part.slice(2, -1), style: part[0] === '_' ? 'sub' : 'sup' } : { text: part, style: '' })
