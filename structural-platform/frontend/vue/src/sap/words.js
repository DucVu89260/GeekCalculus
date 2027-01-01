/** Short labels shared by the workspace tables. */
export const CHECKS = {
  tension: ['Kéo', 'Tension'], compression: ['Nén', 'Compression'], major_flexure: ['Uốn trục mạnh', 'Major axis bending'], minor_flexure: ['Uốn trục yếu', 'Minor axis bending'], interaction: ['Lực dọc và uốn đồng thời', 'Axial force and bending'],
  shear_web: ['Cắt bản bụng', 'Web shear'], shear_flange: ['Cắt bản cánh', 'Flange shear'], Pt: ['Kéo', 'Tension'], Pu: ['Kéo đứt', 'Tension rupture'], Pc: ['Nén', 'Compression'], Mx: ['Uốn trục mạnh', 'Major axis bending'], My: ['Uốn trục yếu', 'Minor axis bending'],
  Vx: ['Cắt theo trục 3', 'Shear along axis 3'], Vy: ['Cắt theo trục 2', 'Shear along axis 2'], T: ['Xoắn', 'Torsion'],
}
export const STATUS = { PASS: ['Đạt', 'OK'], FAIL: ['Không đạt', 'Not OK'], REVIEW: ['Cần xem lại', 'Needs review'], INPUT: ['Chưa tính được', 'Not calculated'], UNSUPPORTED: ['Chưa hỗ trợ', 'Not supported'] }
export const MARKS = { start: ['Đầu (I)', 'Start (I)'], offsetI: ['End-offset I', 'End-offset I'], middle: ['Giữa', 'Middle'], offsetJ: ['End-offset J', 'End-offset J'], end: ['Cuối (J)', 'End (J)'], custom: ['Tùy chọn', 'Custom'], station: ['Các station còn lại', 'Other stations'] }
export const DIRECTIONS = {
  OK: ['Đúng', 'As expected'], REVERSED: ['Ngược chiều quy ước', 'Drawn the other way'], LEVEL: ['Chưa xác định được', 'Cannot be told'], SHAPE: ['Phương không giống loại này', 'Does not look like this type'],
}
// Reasons that come from the strength engines in one language only.
const REASONS = [
  [/Nonprismatic: discontinuous/, 'Tiết diện thay đổi đột ngột tại ranh giới đoạn', 'The section changes abruptly at a segment boundary'],
  [/Nonprismatic: varying flange\/web/, 'Cánh hoặc bụng đổi kích thước trong một đoạn nonprismatic; chỉ hỗ trợ chiều cao thay đổi', 'Flange or web sizes vary within one nonprismatic segment; only the depth may vary'],
  [/Nonprismatic: partial/, 'Property nonprismatic chỉ gán cho một phần thanh (sVarTotalLength khác 0)', 'The nonprismatic property covers only a part of the frame (sVarTotalLength is not 0)'],
  [/Nonprismatic: absolute segment lengths do not cover|no positive Frame length remains/, 'Tổng chiều dài các đoạn nonprismatic không khớp chiều dài thanh', 'The nonprismatic segment lengths do not match the frame length'],
  [/effective endpoint material/, 'Vật liệu hai đầu đoạn nonprismatic khác nhau hoặc chưa rõ', 'The materials at the ends of the nonprismatic segment differ or are unclear'],
  [/doubly symmetric I\/H dimensions|flange\/web dimensions/, 'Tiết diện I/H không đối xứng hoặc thiếu kích thước', 'The I/H section is not doubly symmetric or lacks dimensions'],
  [/existing prismatic engine evaluated/, 'Cấu kiện vát: kiểm tra theo tiết diện tại từng station, chưa kiểm tra ổn định của cả thanh vát', 'Tapered member: checked with the section at each station; stability of the tapered member as a whole is not verified'],
  [/Envelope\/modal\/nonconcurrent/, 'Nội lực không đồng thời', 'The forces are not simultaneous'], [/^Fy|^Fu|Fy\/Fu/, 'Thiếu Fy hoặc Fu trong vật liệu SAP2000', 'Fy or Fu is missing in the SAP2000 material'],
  [/^tf ≠ tw/, 'Thép hộp hoặc thép góc có tf khác tw chưa được hỗ trợ', 'Boxes and angles with tf different from tw are not supported'], [/^gap > 0/, 'Khe hở giữa hai thép góc phải lớn hơn 0', 'The gap between the two angles must be greater than 0'],
]
/** SAP2000 steel design ratio types. */
export const SAP_RATIO = { 1: ['P-M-M', 'P-M-M'], 2: ['Cắt trục mạnh', 'Major shear'], 3: ['Cắt trục yếu', 'Minor shear'] }
export function reasonText(text, vi) { const value = text.replace(/⟦([^|⟧]*)\|([^⟧]*)⟧/g, vi ? '$1' : '$2'); const k = REASONS.find(([r]) => r.test(value)); return k ? k[vi ? 1 : 2] : value }
