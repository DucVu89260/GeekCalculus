// Vietnamese wording for the English messages of the ASCE 7-10 seismic calculator, its SAP2000
// import and the Laravel service. A message that is not listed is shown as received.
const VI = {
  'Ss/S1 authoritative source is required': 'Cần nhập nguồn của Ss/S1',
  'Geotechnical/site-class source is required': 'Cần nhập nguồn địa chất / loại nền',
  'Site method must be manual, N or Vs': 'Phương pháp phân loại nền phải là nhập tay, N hoặc Vs',
  'Geotechnical F and soft-clay E screening must be confirmed': 'Cần xác nhận đã kiểm tra tiêu chí nền loại F và sét mềm loại E',
  'Profile must be continuous from 0 to exactly 30m without gaps/overlaps': 'Các lớp đất phải liên tục từ 0 đến đúng 30 m, không hở và không chồng nhau',
  'A complete 30m profile is required': 'Cần đủ địa tầng 30 m',
  'Rock A/B requires geotechnical confirmation, soil-cover and continuity checks (20.1/20.3.4–5)': 'Nền đá A/B cần xác nhận địa chất, kiểm tra lớp phủ và tính liên tục (20.1/20.3.4–5)',
  'Unknown site class': 'Loại nền không hợp lệ', 'TL source required': 'Cần nhập nguồn của TL',
  'Site-specific Chapter 21 study required; generic spectrum disabled.': 'Cần nghiên cứu riêng cho địa điểm theo Chương 21; không dùng phổ tổng quát.',
  'Coefficient override requires source and reason': 'Thay hệ số cần có nguồn và lý do',
  'TL must be at least Ts; verify hazard/transition-period inputs': 'TL không được nhỏ hơn Ts; kiểm tra lại số liệu gia tốc và chu kỳ chuyển tiếp',
  'Invalid Risk Category': 'Cấp rủi ro không hợp lệ', 'Ie override reason required': 'Cần nhập lý do thay Ie',
  'Choose a verified Table 12.2-1 system': 'Chọn một hệ kết cấu đã đối chiếu trong Bảng 12.2-1',
  'System prohibited or exceeds tabulated height; exceptions require separate review.': 'Hệ kết cấu bị cấm hoặc vượt chiều cao cho phép trong bảng; các ngoại lệ cần xét riêng.',
  'No SSI reduction or optional Ss cap applied. ELF analysis-method eligibility (§12.6) and mass scope (§12.7.2) require project review.': 'Không áp dụng giảm SSI hoặc giới hạn Ss tùy chọn. Điều kiện dùng ELF (§12.6) và phạm vi khối lượng (§12.7.2) cần xét theo dự án.',
  'Select an imported SAP2000 Mass Source': 'Chọn một Mass Source đã nhập từ SAP2000',
  'Confirm SAP mass scope meets §12.7.2 (self weight, partitions, storage live, snow, permanent equipment as applicable).': 'Xác nhận phạm vi khối lượng trong SAP2000 đáp ứng §12.7.2 (trọng lượng bản thân, vách ngăn, hoạt tải kho, tuyết, thiết bị cố định khi áp dụng).',
  'Select one total model mass row, not summed story/joint masses': 'Chọn một dòng tổng khối lượng mô hình, không dùng tổng theo tầng hoặc theo nút',
  'Model mass must be tied to the selected Mass Source; explicitly confirm association if export omits source name': 'Khối lượng mô hình phải thuộc Mass Source đang chọn; nếu bảng xuất không có tên nguồn thì phải xác nhận',
  'Confirm total net translational mass includes constraints, element/additional/load-derived mass without double counting': 'Xác nhận tổng khối lượng tịnh tiến đã xét ràng buộc và không tính trùng khối lượng phần tử, khối lượng thêm, khối lượng từ tải',
  'Different UX/UY masses require directional engineering reconciliation; one common W unavailable': 'Khối lượng UX và UY khác nhau, cần kỹ sư xét theo từng phương; không có một giá trị W chung',
  'Reaction derivation supports load-only Mass Sources; element/additional masses require verified net model mass': 'Cách tính W từ phản lực chỉ dùng cho Mass Source lấy từ tải; khối lượng phần tử hoặc khối lượng thêm cần tổng khối lượng mô hình đã xác nhận',
  'Confirm complete global vertical base reactions, single-pattern linear-static cases at factor 1, self weight exactly once, no uplift/envelope/combination/constraint omissions': 'Xác nhận phản lực đứng toàn mô hình là đầy đủ: mỗi trường hợp tĩnh tuyến tính một Load Pattern hệ số 1, trọng lượng bản thân tính đúng một lần, không có lực nhổ, đường bao, tổ hợp hoặc thiếu ràng buộc',
  'Do not reuse one combined reaction for multiple patterns': 'Không dùng một dòng phản lực cho nhiều Load Pattern',
  'Expected positive global +Z supporting reaction; verify axes/sign, no absolute-value guessing': 'Phản lực đỡ theo +Z phải dương; kiểm tra lại trục và dấu, không tự lấy trị tuyệt đối',
  'Envelope/mode reaction cannot derive W': 'Không tính được W từ phản lực đường bao hoặc phản lực theo mode',
  'Select an individual response-spectrum case with confirmed global FX/FY axes': 'Chọn một trường hợp phổ phản ứng riêng và xác nhận trục toàn cục FX/FY',
  'Confirm combined modal results, not a single mode, combination, or gravity case': 'Xác nhận kết quả đã tổ hợp các mode, không phải một mode đơn, tổ hợp tải hoặc trường hợp tải đứng',
  'Confirm §12.9.4.1 applies; other procedures/exceptions require separate review': 'Xác nhận áp dụng §12.9.4.1; các phương pháp và ngoại lệ khác cần xét riêng',
  'Exact RS case/step row must match selected result': 'Dòng trường hợp/bước phổ phản ứng phải khớp với kết quả đã chọn',
  'Declare raw/scaled result state': 'Chọn trạng thái kết quả: chưa nhân hoặc đã nhân hệ số bổ sung',
  'SAP spectrum scale/units provenance required': 'Cần nhập nguồn hệ số và đơn vị phổ trong SAP2000',
  'Strength-force comparison only; drift scaling §12.9.4.2 is separate. PASS is not complete seismic approval.': 'Chỉ so sánh lực; hệ số chuyển vị theo §12.9.4.2 xét riêng. PASS không có nghĩa là đã duyệt thiết kế động đất.',
  'Coefficient override source required': 'Cần nhập nguồn của hệ số thay thế', 'Project units must be SI or US': 'Hệ đơn vị phải là SI hoặc US',
  'RS row not found': 'Không tìm thấy dòng kết quả phổ phản ứng', 'Imported SAP load-case metadata must identify this as a response-spectrum case': 'Bảng định nghĩa Load Case đã nhập phải cho biết đây là trường hợp phổ phản ứng',
  'Individual mode/time-step cannot be used as combined modal base shear': 'Không dùng được một mode hoặc một bước thời gian làm lực cắt đáy đã tổ hợp mode',
  'Confirm the import mapping before calculation': 'Xác nhận ánh xạ dữ liệu nhập trước khi tính', 'Confirmed imports are immutable; upload/read again to remap': 'Dữ liệu đã xác nhận không sửa được; tải lên hoặc đọc lại để ánh xạ lại', 'Not found': 'Không tìm thấy',
  'Select 1–20 SAP tables': 'Chọn từ 1 đến 20 bảng SAP2000', 'Each SAP table must be an object': 'Dữ liệu bảng SAP2000 không đúng định dạng', 'SAP table missing, unsupported or truncated': 'Bảng SAP2000 bị thiếu, không được hỗ trợ hoặc bị cắt bớt',
  'All tables must belong to the same SAP model': 'Các bảng phải thuộc cùng một mô hình SAP2000', 'SAP table key required': 'Thiếu tên bảng SAP2000', 'SAP table size/model limit exceeded': 'Bảng SAP2000 vượt giới hạn kích thước', 'SAP column names must be strings': 'Tên cột của bảng SAP2000 phải là chữ',
  'SAP table dimensions do not match': 'Số cột và dữ liệu của bảng SAP2000 không khớp', 'Invalid SAP cell': 'Ô dữ liệu SAP2000 không hợp lệ', 'Mapped sheet not found': 'Không tìm thấy trang tính đã ánh xạ', 'Unknown sheet role': 'Vai trò của trang tính không hợp lệ', 'Invalid column map': 'Ánh xạ cột không hợp lệ',
  'Case definition name required': 'Thiếu tên Load Case', 'Conflicting case type metadata': 'Loại Load Case bị mâu thuẫn giữa các dòng', 'Duplicate case load-pattern definition': 'Load Pattern bị khai báo trùng trong Load Case', 'Mass Source name required': 'Thiếu tên Mass Source',
  'Inconsistent Mass Source flags': 'Các tùy chọn của Mass Source không nhất quán', 'Negative mass-source multiplier requires separate review': 'Hệ số Mass Source âm cần xét riêng', 'Duplicate load-pattern row in Mass Source': 'Load Pattern bị trùng dòng trong Mass Source',
  'Mass unit required: kg, tonne, kN-s2/m, kip-s2/ft, lbm': 'Cần chọn đơn vị khối lượng: kg, tonne, kN-s2/m, kip-s2/ft, lbm', 'Force units required: kN, N, kip, lbf, kgf, tf': 'Cần chọn đơn vị lực: kN, N, kip, lbf, kgf, tf', 'Output case name required': 'Thiếu tên Output Case',
  'Invalid XLSX archive': 'Tệp XLSX không hợp lệ', 'XLSX uncompressed-size/entry limit exceeded': 'Tệp XLSX vượt giới hạn dung lượng sau giải nén', 'XLSX file exceeds 10 MB': 'Tệp XLSX lớn hơn 10 MB', 'XML entities are not permitted': 'Tệp XLSX chứa thực thể XML không được phép', 'Invalid worksheet target': 'Đường dẫn trang tính không hợp lệ',
  'Maximum 20000 rows per sheet': 'Mỗi trang tính có tối đa 20000 dòng', 'Invalid cell address': 'Địa chỉ ô không hợp lệ', 'Maximum 100 columns': 'Tối đa 100 cột', 'Formula has no cached value; export SAP2000 values, not formulas': 'Ô công thức không có giá trị; hãy xuất giá trị từ SAP2000, không dùng công thức', 'XLSX requires 1–50 sheets': 'Tệp XLSX phải có từ 1 đến 50 trang tính',
  'Use the local SAP2000 V2 connector URL (http://127.0.0.1:8010).': 'Dùng địa chỉ connector SAP2000 V2 trên máy (http://127.0.0.1:8010).', 'Enter the V2 connector bearer token. It stays in memory for this page only.': 'Nhập mã token của connector V2. Mã chỉ được giữ trong bộ nhớ của trang này.',
  'SAP model unavailable': 'Không đọc được mô hình SAP2000', 'SAP database table API unavailable': 'Không đọc được danh sách bảng của SAP2000', 'Connect and select tables first': 'Hãy kết nối và chọn bảng trước',
}
const QUANTITIES = { 'Building height': 'Chiều cao công trình', 'Layer top': 'Đỉnh lớp đất', 'Layer bottom': 'Đáy lớp đất', 'UX model mass': 'Khối lượng mô hình UX', 'UY model mass': 'Khối lượng mô hình UY', 'Fa override': 'Fa thay thế', 'Fv override': 'Fv thay thế', 'Derived W': 'W tính được', 'Documented additional applied scale': 'Hệ số bổ sung đã áp dụng' }
const PATTERNS = [
  [/^(.+): finite (>=?) (\S+) required$/, (_, name, sign, min) => `${QUANTITIES[name] ?? name}: cần một số ${sign === '>=' ? '≥' : '>'} ${min}`],
  [/^Select verified reaction for pattern (.+)$/, 'Chọn phản lực đã xác nhận cho Load Pattern $1'],
  [/^Reaction case must be imported as linear-static with only (.+) at factor 1 \(case definitions \/ loads applied\)$/, 'Load Case của phản lực phải là tĩnh tuyến tính và chỉ có $1 với hệ số 1 (bảng định nghĩa Load Case / tải áp dụng)'],
  [/^Missing\/non-numeric SAP (.+)$/, 'Giá trị SAP2000 “$1” bị thiếu hoặc không phải số'],
  [/^SAP (.+) flag missing; map\/choose explicit source settings$/, 'Thiếu tùy chọn “$1” của Mass Source; hãy ánh xạ cột hoặc chọn trực tiếp'],
  [/^Missing\/oversize XLSX part: (.+)$/, 'Phần “$1” của tệp XLSX bị thiếu hoặc quá lớn'],
  [/^Malformed XLSX XML: (.+)$/, 'XML của tệp XLSX bị lỗi: $1'],
]
export function seismicReason(message, locale) {
  if (locale !== 'vi' || !message) return message
  if (VI[message]) return VI[message]
  const found = PATTERNS.find(([pattern]) => pattern.test(message))
  return found ? message.replace(...found) : message
}
