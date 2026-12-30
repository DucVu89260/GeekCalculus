/** Texts, drawing and VI/EN calculation report of the extended end-plate page. Lines have the shape used by CfsBeamReport.vue. */
import { BOLT_GRADES } from '../../../../steel-connections/extended-end-plate.mjs'
import { calculate } from './end-plate-form.js'

export const CHECK_TEXT = {
  allTension: ['Kéo toàn tiết diện', 'Whole section in tension'],
  boltTension: ['Bu lông chịu kéo (không có lực bẩy)', 'Bolt tension rupture (no prying)'],
  boltPrying: ['Bu lông chịu kéo có lực bẩy', 'Bolt tension rupture with prying'],
  plateBending: ['Bản mã chịu uốn (điều kiện bản dày)', 'End-plate bending (thick plate condition)'],
  plateYield: ['Bản mã chảy dẻo do uốn', 'End-plate flexural yielding'],
  extensionYield: ['Phần bản mã nhô ra: chảy dẻo do cắt', 'Plate extension: shear yielding'],
  extensionRupture: ['Phần bản mã nhô ra: phá hoại do cắt', 'Plate extension: shear rupture'],
  boltShear: ['Bu lông chịu cắt', 'Bolt shear'],
  bearingPlate: ['Ép mặt và xé rách tại bản mã', 'Bearing and tearout, end plate'],
  bearingColumn: ['Ép mặt và xé rách tại cánh cột', 'Bearing and tearout, column flange'],
  flangeWeld: ['Đường hàn cánh dầm', 'Beam flange weld'],
  webWeldTension: ['Đường hàn bụng dầm vùng kéo', 'Beam web weld, tension zone'],
  webWeldShear: ['Đường hàn bụng dầm chịu cắt', 'Beam web weld, shear'],
  webShear: ['Bụng dầm chịu cắt cạnh đường hàn', 'Beam web shear at the weld'],
  columnFlange: ['Cánh cột chịu uốn', 'Column flange bending'],
  webYielding: ['Bụng cột chảy dẻo cục bộ', 'Column web local yielding'],
  webCrippling: ['Bụng cột bẹp cục bộ', 'Column web local crippling'],
  webBuckling: ['Bụng cột mất ổn định do nén', 'Column web compression buckling'],
  continuityPlate: ['Sườn ngang của cột', 'Column continuity plates'],
  panelZone: ['Vùng bụng cột chịu cắt (panel zone)', 'Column panel zone shear'],
}
export const GROUP_TEXT = { bolts: ['Bu lông', 'Bolts'], plate: ['Bản mã', 'End plate'], welds: ['Đường hàn', 'Welds'], column: ['Cột', 'Column'] }
export const DETAIL_TEXT = {
  pfi: ['p_{fi}: cánh kéo đến hàng bu lông trong', 'p_{fi}: tension flange to inner bolts'], pfo: ['p_{fo}: cánh kéo đến hàng bu lông ngoài', 'p_{fo}: tension flange to outer bolts'],
  pb: ['p_{b}: bước bu lông', 'p_{b}: bolt pitch'], g: ['g: khoảng cách ngang', 'g: gage'], gFlange: ['g không vượt bề rộng cánh dầm', 'g within the beam flange width'], gColumn: ['g đủ hở bụng và góc bo của cột', 'g clears the column web and fillet'],
  c: ['Khoảng cách hai hàng bu lông qua cánh dầm', 'Bolt rows across the beam flange'], de: ['d_{e}: khoảng cách mép trên', 'd_{e}: edge distance'], sidePlate: ['Mép bên của bản mã', 'End-plate side edge'], sideColumn: ['Mép bên của cánh cột', 'Column flange side edge'],
  deMax: ['Khoảng cách mép lớn nhất', 'Largest edge distance'], bp: ['b_{p} không nhỏ hơn cánh dầm', 'b_{p} at least the beam flange width'], webLeg: ['Chân hàn bụng tối thiểu', 'Least web fillet'], flangeLeg: ['Chân hàn cánh tối thiểu', 'Least flange fillet'],
  stiffenerLength: ['Chiều dài sườn bản mã', 'End-plate stiffener length'], stiffenerThickness: ['Chiều dày sườn bản mã', 'End-plate stiffener thickness'], stiffenerSlenderness: ['Độ mảnh sườn bản mã h_{st}/t_{s}', 'End-plate stiffener slenderness h_{st}/t_{s}'],
  stiffenerColumn: ['Độ mảnh KL/r của sườn cột', 'Column stiffener KL/r'], continuityWidth: ['Bề rộng sườn cột b_{s} + t_{cw}/2', 'Continuity plate width b_{s} + t_{cw}/2'], continuityFit: ['Sườn nằm trong cánh cột', 'Continuity plates within the column flange'],
  continuityThickness: ['Chiều dày sườn cột', 'Continuity plate thickness'], continuitySlenderness: ['Độ mảnh sườn cột b_{s}/t_{s}', 'Continuity plate slenderness b_{s}/t_{s}'],
}
export const REASON_TEXT = {
  ALL_TENSION: ['Lực kéo dọc trục lớn đến mức cả hai cánh chịu kéo; phương pháp này không áp dụng.', 'The axial tension puts both flanges in tension; the method does not apply.'],
  PRYING_MODEL: ['Bản mã quá mỏng so với mô hình lực bẩy của Design Guide 16. Hãy tăng t_{p}.', 'The plate is too thin for the prying model of Design Guide 16. Increase t_{p}.'],
  EDGE: ['Khoảng cách mép hoặc bước bu lông nhỏ hơn lỗ.', 'An edge distance or pitch is smaller than the hole.'],
  SHALLOW: ['Dầm quá thấp, không còn chiều dài hàn bụng chịu cắt.', 'The beam is too shallow to leave a web weld for shear.'],
  COLUMN_TOP: ['Đỉnh cột quá gần hàng bu lông ngoài (nhỏ hơn s), bảng đường chảy dẻo không áp dụng. Cần kéo dài cột hoặc kiểm tra riêng.', 'The column end is closer to the outer bolts than s, so the yield line table does not apply. Extend the column or check it separately.'],
}
export const NOTE_TEXT = {
  EFFECTIVE_WIDTH: ['Bề rộng bản mã dùng để tính được giới hạn ở b_{f} + 25 mm.', 'The end-plate width used in the calculation is limited to b_{f} + 25 mm.'],
  PFI_LIMITED: ['p_{fi} lớn hơn s nên công thức Y_{p} dùng p_{fi} = s.', 'p_{fi} exceeds s, so Y_{p} uses p_{fi} = s.'],
  NO_PRYING_8ES: ['Kiểu 8ES luôn được tính theo điều kiện bản dày; mô hình lực bẩy không áp dụng.', 'The 8ES type is always checked as a thick plate; the prying model does not apply.'],
  ISO_BOLTS: ['Bu lông 8.8 và 10.9: cường độ lấy theo dòng vật liệu tổng quát của Table J3.2 (0,75F_{ub}; 0,450F_{ub}; 0,563F_{ub}). Cần được bên thẩm tra chấp nhận.', '8.8 and 10.9 bolts: stresses follow the general material rows of Table J3.2 (0.75F_{ub}; 0.450F_{ub}; 0.563F_{ub}). The reviewer has to accept this.'],
}
export const SCOPE_TEXT = [
  'Liên kết dầm vào cánh cột, bản mã vuông góc trục dầm, bản mã giống nhau ở hai cánh. Không gồm: thiết kế kháng chấn theo AISC 341/358, mỏi, liên kết chống trượt, bản mã nghiêng, đường hàn của sườn, độ bền của dầm và cột ngoài vùng liên kết.',
  'Beam to column flange, end plate perpendicular to the beam axis and equal at both flanges. Not covered: seismic design to AISC 341/358, fatigue, slip-critical joints, inclined end plates, stiffener welds, strength of the beam and column away from the joint.',
]
const pick = (pair, vi) => pair?.[vi ? 0 : 1] ?? ''

const INK = '#1f2f45'; const MUTED = '#50627a'; const STEEL = '#c9d8e6'; const PLATE = '#8fb0cf'; const BOLT = '#b0673a'
/** Side view and front view with the dimensions of the connection. */
export function connectionFigure({ form, result, locale }) {
  const vi = locale === 'vi'
  const n = v => Number(v).toLocaleString(vi ? 'vi-VN' : 'en-US', { maximumFractionDigits: 1 })
  const { beam, column, plate, type } = form
  const { outerExtension: ext, plateLength } = result.geometry
  const pb = type === '8ES' ? plate.pb : 0
  const k = Math.min(330 / plateLength, 190 / Math.max(plate.bp, column.bf), 0.9)
  const top = 34
  const y = v => top + v * k // v from the top of the end plate
  const r = v => Number(v.toFixed(1))
  const shapes = []
  const rect = (x, y0, w, h, fill = STEEL) => shapes.push(['rect', { x: r(x), y: r(y0), width: r(w), height: r(h), fill, stroke: INK, 'stroke-width': 0.8 }])
  const line = (x1, y1, x2, y2, stroke = MUTED, width = 0.8) => shapes.push(['path', { d: `M${r(x1)} ${r(y1)}L${r(x2)} ${r(y2)}`, stroke, 'stroke-width': width, fill: 'none' }])
  const text = (x, y0, value, anchor = 'middle', fill = INK) => shapes.push(['text', { x: r(x), y: r(y0), 'font-size': 11, 'text-anchor': anchor, fill }, value])
  const dimension = (x, a, b, label) => { line(x, a, x, b); line(x - 3, a, x + 3, a); line(x - 3, b, x + 3, b); text(x + 6, (a + b) / 2 + 4, label, 'start', MUTED) }
  const rowsTop = [...(type === '8ES' ? [plate.de] : []), plate.de + pb, plate.de + pb + plate.pfo + beam.tf + plate.pfi, ...(type === '8ES' ? [plate.de + 2 * pb + plate.pfo + beam.tf + plate.pfi] : [])]
  const rows = [...rowsTop, ...rowsTop.map(v => plateLength - v)]

  // side view
  const cw = Math.min(column.d * k, 150)
  const x0 = 24; const face = x0 + cw; const plateX = Math.max(5, plate.tp * k); const beamX = face + plateX; const beamEnd = beamX + 170
  const cut = Number.isFinite(Number(form.column.top)) && form.column.top !== null && form.column.top !== '' ? Math.max(y(ext - Number(form.column.top)), 14) : 14
  const bottom = y(plateLength) + 20
  rect(x0, cut, cw, bottom - cut, '#eef3f8')
  const cf = Math.max(3, column.tf * k)
  rect(x0, cut, cf, bottom - cut); rect(face - cf, cut, cf, bottom - cut)
  if (form.column.continuity) for (const v of [ext, ext + beam.d - beam.tf]) rect(x0 + cf, y(v), cw - 2 * cf, Math.max(3, column.ts * k), PLATE)
  rect(face, y(0), plateX, plateLength * k, PLATE)
  rect(beamX, y(ext), 170, beam.d * k, '#eef3f8')
  rect(beamX, y(ext), 170, Math.max(3, beam.tf * k)); rect(beamX, y(ext + beam.d - beam.tf), 170, Math.max(3, beam.tf * k))
  if (type !== '4E') for (const [a, b, c] of [[y(0), y(ext), 1], [y(plateLength), y(ext + beam.d), -1]]) shapes.push(['path', { d: `M${r(beamX)} ${r(a)}V${r(b)}H${r(Math.min(beamX + form.stiffener.L * k, beamEnd))}L${r(beamX + 10)} ${r(a)}Z`, fill: PLATE, stroke: INK, 'stroke-width': 0.8, 'data-side': c }])
  for (const v of rows) { line(face - cf - 6, y(v), beamX + 6, y(v), BOLT, 3) }
  dimension(beamEnd + 10, y(ext), y(ext + beam.d), `d = ${n(beam.d)}`)
  text((beamX + beamEnd) / 2, y(ext + beam.d / 2), vi ? 'Dầm' : 'Beam'); text(x0 + cw / 2, y(ext + beam.d / 2), vi ? 'Cột' : 'Column')
  text((x0 + beamEnd) / 2, bottom + 18, vi ? 'Mặt đứng' : 'Elevation')

  // front view
  const fx = 545; const half = plate.bp * k / 2
  rect(fx - half, y(0), 2 * half, plateLength * k, '#eef3f8')
  const bw = Math.max(2.5, beam.tw * k)
  rect(fx - bw / 2, y(ext), bw, beam.d * k)
  for (const v of [ext, ext + beam.d - beam.tf]) rect(fx - beam.bf * k / 2, y(v), beam.bf * k, Math.max(3, beam.tf * k))
  if (type !== '4E') { rect(fx - 1.5, y(0), 3, ext * k, PLATE); rect(fx - 1.5, y(ext + beam.d), 3, ext * k, PLATE) }
  for (const v of rows) for (const side of [-1, 1]) shapes.push(['circle', { cx: r(fx + side * plate.g * k / 2), cy: r(y(v)), r: r(Math.max(2.5, form.bolt.d * k / 2)), fill: BOLT }])
  line(fx - plate.g * k / 2, 24, fx + plate.g * k / 2, 24); text(fx, 18, `g = ${n(plate.g)}`, 'middle', MUTED)
  text(fx, bottom + 18, `${vi ? 'Bản mã' : 'End plate'} ${n(plate.bp)} × ${n(plateLength)} × ${n(plate.tp)}`)
  const dx = fx + half + 14
  const marks = [0, plate.de, ...(pb ? [plate.de + pb] : []), ext, ext + beam.tf, ext + beam.tf + plate.pfi, ...(pb ? [ext + beam.tf + plate.pfi + pb] : [])]
  const names = ['de', ...(pb ? ['pb'] : []), 'pfo', 'tf', 'pfi', ...(pb ? ['pb'] : [])]
  // Labels keep 13 px between them although the dimensions may be shorter.
  let last = -Infinity
  names.forEach((name, i) => {
    const [a, b] = [y(marks[i]), y(marks[i + 1])]
    line(dx, a, dx, b); line(dx - 3, a, dx + 3, a); line(dx - 3, b, dx + 3, b)
    const at = Math.max((a + b) / 2 + 4, last + 13); last = at
    line(dx + 3, (a + b) / 2, dx + 14, at - 4); text(dx + 17, at, `${name} = ${n(marks[i + 1] - marks[i])}`, 'start', MUTED)
  })
  return { kind: 'figure', title: vi ? 'Cấu tạo liên kết, mm' : 'Connection layout, mm', width: 760, height: Math.ceil(bottom + 28), shapes }
}

const scaleOf = { 'kN·m': 1e6, kN: 1e3 }
export function formats(locale) {
  const n = (v, d = 2) => (Number.isFinite(v) ? v.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—')
  const free = v => (Number.isFinite(v) ? v.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: Math.abs(v) >= 1000 ? 0 : Math.abs(v) >= 10 ? 2 : 4 }) : '—')
  const value = (v, unit) => `${n(v / (scaleOf[unit] ?? 1), unit ? (unit === 'mm' || unit in scaleOf ? 2 : 1) : 3)}${unit ? ` ${unit}` : ''}`
  const constants = s => (locale === 'vi' ? s.replace(/(\d)\.(?=\d)/g, '$1,') : s)
  /** Clauses keep their numbers; only the formula constants follow the decimal sign of the language. */
  const line = step => ({ kind: 'calc', label: constants(step.label), formula: constants(step.formula), value: value(step.value, step.unit), clause: step.clause, numbers: `= ${constants(step.template).replace(/\[(\w+)\]/g, (_, k) => free(step.vars[k]))}` })
  return { n, free, value, line }
}

export function buildReport({ form, locale = 'vi', title = '', author = '', date = '' }) {
  const result = calculate(form)
  if (result.status !== 'COMPUTED') return null
  const vi = locale === 'vi'
  const m = (a, b) => (vi ? a : b)
  const { n, free, value, line } = formats(locale)
  const text = v => ({ kind: 'text', value: v })
  const table = (head, rows) => ({ kind: 'table', head, rows })
  const blocks = []
  const add = (heading, ...lines) => blocks.push({ heading, lines: lines.flat().filter(Boolean) })
  const state = s => ({ PASS: m('đạt', 'OK'), FAIL: m('KHÔNG ĐẠT', 'NOT OK'), REVIEW: m('cần kiểm tra riêng', 'to be checked separately') })[s]
  const grade = BOLT_GRADES[form.bolt.grade]
  const { beam, column, plate, stiffener, weld } = form

  add(m('Kết luận', 'Summary'),
    text(`${m('Kết quả', 'Result')}: ${state(result.verdict)}. ${m('Kiểm tra chi phối', 'Governing check')}: ${pick(CHECK_TEXT[result.governing.id], vi)}, ${m('tỉ số', 'ratio')} ${n(result.governing.ratio, 3)}.`),
    table([m('Kiểm tra', 'Check'), m('Tổ hợp', 'Combination'), m('Yêu cầu', 'Required'), m('Khả năng', 'Available'), m('Tỉ số', 'Ratio'), m('Kết quả', 'Result'), m('Điều khoản', 'Clause')],
      result.checks.map(k => [pick(CHECK_TEXT[k.id], vi), k.case ?? '—', k.ratio === null ? '—' : value(k.demand, k.unit), k.ratio === null ? '—' : value(k.capacity, k.unit), k.ratio === null ? '—' : n(k.ratio, 3), state(k.status), k.clause ?? '—'])),
    result.detail.some(d => d.status === 'FAIL') && text(`${m('Cấu tạo không đạt', 'Detailing not met')}: ${result.detail.filter(d => d.status === 'FAIL').map(d => pick(DETAIL_TEXT[d.id], vi)).join('; ')}.`))
  add(m('Cơ sở tính toán', 'Basis'),
    text(m(`Quy trình theo AISC Design Guide 4 (ấn bản 2)${form.plateModel === 'PRYING' ? ' và mô hình lực bẩy của Design Guide 16' : ''}; công thức đường chảy dẻo và bản mã trích dẫn theo số của AISC 358-16; các trạng thái giới hạn khác theo AISC 360-10 (điều khoản J, G). Phương pháp ${form.method}.`, `Procedure of AISC Design Guide 4 (2nd edition)${form.plateModel === 'PRYING' ? ' with the prying model of Design Guide 16' : ''}; yield line and end-plate equations are cited by their AISC 358-16 numbers; other limit states follow AISC 360-10 (Chapters J and G). Method: ${form.method}.`)),
    text(m('Khi thế số, lực tính bằng N, chiều dài mm, ứng suất MPa; kết quả ghi kN và kN·m.', 'In the substituted numbers forces are in N, lengths in mm and stresses in MPa; results are given in kN and kN·m.')),
    text(m('AISC Design Guide 39 (2023) đã thay thế Design Guide 4 và 16. Kết quả này chưa được đối chiếu với Design Guide 39.', 'AISC Design Guide 39 (2023) has superseded Design Guides 4 and 16. This calculation has not been compared with Design Guide 39.')),
    text(pick(SCOPE_TEXT, vi)), result.notes.map(k => text(pick(NOTE_TEXT[k], vi))))
  const typeName = { '4E': m('4E: 4 bu lông vùng kéo, không sườn', '4E: four tension bolts, unstiffened'), '4ES': m('4ES: 4 bu lông vùng kéo, có sườn', '4ES: four tension bolts, stiffened'), '8ES': m('8ES: 8 bu lông vùng kéo, có sườn', '8ES: eight tension bolts, stiffened') }[form.type]
  add(m('Số liệu đầu vào', 'Input'), connectionFigure({ form, result, locale }), text(`${m('Kiểu liên kết', 'Connection type')} ${typeName}.`),
    table([m('Cấu kiện', 'Part'), m('Kích thước (mm)', 'Dimensions (mm)'), m('Vật liệu (MPa)', 'Material (MPa)')], [
      [m('Dầm', 'Beam'), `d = ${free(beam.d)}; b_{f} = ${free(beam.bf)}; t_{f} = ${free(beam.tf)}; t_{w} = ${free(beam.tw)}`, `F_{yb} = ${free(beam.Fy)}`],
      [m('Cột', 'Column'), `d_{c} = ${free(column.d)}; b_{cf} = ${free(column.bf)}; t_{cf} = ${free(column.tf)}; t_{cw} = ${free(column.tw)}; k_{c} = ${free(column.k)}`, `F_{yc} = ${free(column.Fy)}; F_{uc} = ${free(column.Fu)}`],
      [m('Bản mã', 'End plate'), `b_{p} = ${free(plate.bp)}; t_{p} = ${free(plate.tp)}; g = ${free(plate.g)}; p_{fi} = ${free(plate.pfi)}; p_{fo} = ${free(plate.pfo)}; d_{e} = ${free(plate.de)}${form.type === '8ES' ? `; p_{b} = ${free(plate.pb)}` : ''}`, `F_{yp} = ${free(plate.Fy)}; F_{up} = ${free(plate.Fu)}`],
      ...(form.type === '4E' ? [] : [[m('Sườn bản mã', 'End-plate stiffener'), `t_{s} = ${free(stiffener.ts)}; L_{st} = ${free(stiffener.L)}; h_{st} = ${free(result.geometry.outerExtension)}`, `F_{ys} = ${free(stiffener.Fy)}`]]),
      ...(column.continuity ? [[m('Sườn ngang của cột', 'Continuity plates'), `b_{s} = ${free(column.bs)}; t_{s} = ${free(column.ts)}`, `F_{ys} = ${free(column.Fys)}`]] : []),
      [m('Bu lông', 'Bolts'), `M${form.bolt.d}, ${form.bolt.grade}, ${form.bolt.threads === 'N' ? m('ren nằm trong mặt cắt', 'threads in the shear plane') : m('ren nằm ngoài mặt cắt', 'threads excluded from the shear plane')}`, `F_{nt} = ${free(grade.Fnt)}; F_{nv} = ${free(form.bolt.threads === 'X' ? grade.X : grade.N)}`],
      [m('Đường hàn', 'Welds'), `${weld.flange === 'CJP' ? m('cánh: hàn đối đầu ngấu hoàn toàn', 'flange: complete joint penetration') : `${m('cánh: hàn góc', 'flange: fillet')} ${free(weld.flangeLeg)}`}; ${m('bụng: hàn góc hai phía', 'web: fillets on both sides')} ${free(weld.webLeg)}`, `F_{EXX} = ${free(weld.Fexx)}`]]),
    column.top !== null && column.top !== '' && text(m(`Đỉnh cột cách mép ngoài cánh kéo của dầm ${free(Number(column.top))} mm.`, `The column ends ${free(Number(column.top))} mm beyond the outer face of the beam tension flange.`)),
    text(m(`Lực dọc cột P_{r} = ${free(Number(column.P) || 0)} kN.${column.bothSides ? ` Có dầm ở cả hai phía, mô men phía đối diện ${free(Number(column.Mother) || 0)} kN·m, cộng dồn vào lực cắt của bụng cột.` : ' Dầm chỉ ở một phía của cột.'}`, `Column axial force P_{r} = ${free(Number(column.P) || 0)} kN.${column.bothSides ? ` Beams on both sides; the moment of the other beam, ${free(Number(column.Mother) || 0)} kN·m, is added to the panel zone shear.` : ' Beam on one side of the column only.'}`)))
  add(m('Nội lực tính toán', 'Required strengths'),
    text(m('Nội lực tại mặt cánh cột. N dương là kéo. Lực nén không được dùng để giảm lực kéo của bu lông.', 'Forces at the face of the column flange. Positive N is tension. Compression is not used to reduce the bolt tension.')),
    table([m('Tổ hợp', 'Combination'), 'M (kN·m)', 'V (kN)', 'N (kN)', 'V_{c} (kN)', 'M_{eq} (kN·m)', m('F_{f} cánh kéo (kN)', 'F_{f} tension flange (kN)'), m('F_{f} cánh nén (kN)', 'F_{f} compression flange (kN)')], result.demands.map(r => [r.id, n(r.M / 1e6), n(r.V / 1e3), n(r.N / 1e3), n(r.Vc / 1e3), n(r.Meq / 1e6), n(r.Fft / 1e3), n(r.Ffc / 1e3)])),
    text('M_{eq} = M + T(d − t_{f})/2; F_{f} = M/(d − t_{f}) + (T, C)/2.'))
  add(m('Cấu tạo', 'Detailing'), table([m('Yêu cầu', 'Requirement'), m('Giá trị', 'Value'), m('Giới hạn', 'Limit'), m('Kết quả', 'Result'), m('Điều khoản', 'Clause')], result.detail.map(d => [pick(DETAIL_TEXT[d.id], vi), n(d.value, 1), `${d.kind === 'min' ? '≥' : '≤'} ${n(d.limit, 1)}`, state(d.status), d.clause === 'geometry' ? m('hình học', 'geometry') : d.clause])))
  const h = result.geometry.h
  for (const group of Object.keys(GROUP_TEXT)) {
    add(pick(GROUP_TEXT[group], vi), group === 'bolts' && text(`${m('Khoảng cách từ tâm cánh nén đến các hàng bu lông', 'Distances from the centre of the compression flange to the bolt rows')}: ${h.map((v, i) => `h_{${form.type === '8ES' ? i + 1 : i}} = ${n(v, 1)}`).join('; ')} mm.`),
      group === 'welds' && weld.flange === 'CJP' && text(m('Cánh dầm hàn đối đầu ngấu hoàn toàn: cường độ bằng thép cơ bản, không cần tính đường hàn (Table J2.5).', 'Beam flange with complete joint penetration welds: the strength is that of the base metal and no weld calculation is needed (Table J2.5).')),
      result.checks.filter(k => k.group === group).flatMap(k => [{ kind: 'heading', value: `${pick(CHECK_TEXT[k.id], vi)}${k.case ? ` · ${m('tổ hợp', 'combination')} ${k.case}` : ''}` },
        ...(k.ratio === null ? [text(pick(REASON_TEXT[k.reason], vi))] : [...k.steps.map(line), { kind: 'calc', label: m('Tỉ số', 'Ratio'), formula: m('yêu cầu / khả năng', 'required / available'), numbers: `= ${value(k.demand, k.unit)} / ${value(k.capacity, k.unit)}`, value: `${n(k.ratio, 3)} → ${state(k.status)}`, clause: k.clause }])]))
  }
  return { title: title || m('Thuyết minh liên kết bản mã mở rộng', 'Extended end-plate connection'), author, date, method: form.method, blocks }
}
