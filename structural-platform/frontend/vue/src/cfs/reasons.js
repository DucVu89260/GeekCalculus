/** Vietnamese wording of the reasons the cold-formed core gives for a check that was not computed or a note. */
const LENGTHS = { spans: 'nhịp', left: 'đoạn nối trái', right: 'đoạn nối phải' }
const place = (name, index) => `${LENGTHS[name] ?? name} ${Number(index) + 1}`
const RULES = [
  [/^Uplift reaction: no bearing.*/, 'Phản lực nhổ: cánh không tựa lên gối. Cần kiểm tra riêng liên kết neo giữ.'],
  [/^The reaction enters through the web;.*/, 'Phản lực truyền qua bản bụng; liên kết tại bụng cần được kiểm tra riêng.'],
  [/^A concentrated load without a bearing length.*/, 'Tải tập trung không khai chiều dài tựa được xem là truyền qua bản bụng; liên kết này cần được kiểm tra riêng.'],
  [/^Shear lag, B4\.3:.*/, 'Trễ cắt, B4.3: cánh rộng so với khoảng cách giữa hai điểm mô men bằng không và tỉ số uốn gần 1; cần kiểm tra riêng với bề rộng cánh đã giảm.'],
  [/^Laps shorter than 1\.5 times.*/, 'Đoạn nối ngắn hơn 1,5 lần chiều cao tiết diện về mỗi phía gối: kết quả vẫn giả thiết dầm liên tục hoàn toàn, liên kết đoạn nối phải được chứng minh riêng.'],
  [/^H3-3 limits not met \((.*)\); each member.*/, 'Không thỏa giới hạn của H3-3 ($1); từng thanh được kiểm tra theo H3-1.'],
  [/^bearing length is required$/, 'cần nhập chiều dài tựa'],
  [/^bearing length below 19 mm$/, 'chiều dài tựa nhỏ hơn 19 mm'],
  [/^state whether the flange is fastened.*/, 'cần khai cánh có liên kết với gối hay không'],
  [/^no fastened row for unlipped flanges$/, 'tiêu chuẩn không có hệ số cho cánh không mép liên kết với gối'],
  [/^Tables G5-1 to G5-5 have no closed box.*/, 'các bảng G5-1 đến G5-5 không có tiết diện hộp kín; kỹ sư phải chấp nhận cách tính gần đúng'],
  [/^lip angle outside 40 to 140 degrees$/, 'góc mép nằm ngoài khoảng 40° đến 140°'],
  [/^Fu must not be smaller than Fy$/, 'Fu không được nhỏ hơn Fy'],
  [/^Fy, Fu, E and G must be positive.*/, 'Fy và Fu phải lớn hơn 0'],
  [/^Fy must be below 552 MPa.*/, 'Fy phải nhỏ hơn 552 MPa khi tính theo bề rộng hữu hiệu'],
  [/^deflection limit L\/n is a project requirement.*/, 'cần nhập giới hạn độ võng L/n theo dự án; S100 không quy định'],
  [/^no (LRFD|ASD) combinations were given$/, 'chưa có tổ hợp $1'],
  [/^no deflection combinations were given$/, 'chưa có tổ hợp kiểm tra độ võng'],
  [/^at least one load combination is required$/, 'cần ít nhất một tổ hợp tải trọng'],
  [/^laps in span (\d+) total ([\d.]+) mm and exceed the span ([\d.]+) mm.*/, (_, i, used, span) => `tổng đoạn nối trong nhịp ${Number(i) + 1} là ${used} mm, dài hơn nhịp ${span} mm`],
  [/^(\w+)\[(\d+)\](?:\.(\w+))? must be a finite number$/, (_, a, i, b) => `chưa nhập ${b && a === 'laps' ? `${LENGTHS[b] ?? b} tại gối trong ${Number(i) + 1}` : place(a, i)}`],
  [/^(\w+)\[(\d+)\](?:\.(\w+))? must (?:be greater than zero|not be negative)$/, (_, a, i, b) => `${b && a === 'laps' ? `${LENGTHS[b] ?? b} tại gối trong ${Number(i) + 1}` : place(a, i)} không hợp lệ`],
  [/^(\S+) has no flat length \((.*?) mm\).*/, 'phần $1 không còn đoạn phẳng ($2 mm) sau khi trừ chiều dày và bán kính uốn'],
]
const PHRASES = [
  [/ for an unreinforced web/g, ' (bụng không sườn)'],
  [/ with a lip that is too small \(Is < Ia\)/g, ' vì mép cứng quá nhỏ (Is < Ia)'],
  [/flange w\/t/g, 'cánh w/t'], [/lip\/flange/g, 'mép/cánh'], [/depth </g, 'chiều cao <'], [/thickness ratio/g, 'tỉ số chiều dày'], [/flanges not fastened to the support/g, 'cánh không bắt vào gối'],
]
export function reasonText(reason, vi) {
  if (!vi || !reason) return reason
  const rule = RULES.find(([pattern]) => pattern.test(reason))
  const text = rule ? reason.replace(rule[0], rule[1]) : reason
  return PHRASES.reduce((out, [pattern, words]) => out.replace(pattern, words), text)
}
