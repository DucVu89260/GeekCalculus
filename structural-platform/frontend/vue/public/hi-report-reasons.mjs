// Vietnamese text for the reasons returned by the AISC 360-10 member kernel (gross-member scope).
export const REASONS_VI={
  // Chapter C, applicability
  'This gross-member workflow uses external Direct Analysis with C3 K=1.':'Quy trình này dùng phân tích trực tiếp bên ngoài với K = 1 theo C3.',
  'AISC 360-10 C3: use Kx=Ky=Kz=1 for the external Direct Analysis basis.':'AISC 360-10 C3: dùng Kx = Ky = Kz = 1 khi nội lực lấy từ phân tích trực tiếp.',
  'Use nominal AISC E=200,000 MPa and G=77,200 MPa in member resistance checks.':'Dùng E = 200 000 MPa và G = 77 200 MPa danh nghĩa của AISC khi tính sức kháng.',
  'SAP2000 integration is pending; supply manual forces using the selected ASD/LRFD method.':'Chưa xác nhận nguồn nội lực SAP2000; cần nhập nội lực theo phương pháp ASD/LRFD đã chọn.',
  'C2/C3 Direct Analysis prerequisites must be confirmed before using K=1 for member compression.':'Phải xác nhận các điều kiện phân tích trực tiếp C2/C3 trước khi dùng K = 1 cho cấu kiện nén.',
  'Rolled fillets and actual catalogue properties are not represented by the sharp-corner geometric model; use an independently verified catalogue geometry before member approval.':'Mô hình góc vuông không xét góc lượn thép cán; cần dùng đặc trưng hình học theo catalogue đã kiểm chứng.',
  'Rolled profile requires actual fillet and effective h from catalogue.':'Thép cán cần góc lượn thực và chiều cao bụng h theo catalogue.',
  'Member Compliance requires explicit continuous welded rectangular plates. Bolted built-up member attachment/E6 is outside this supported scope.':'Chỉ áp dụng cho tiết diện tổ hợp hàn liên tục từ bản chữ nhật. Tiết diện ghép bu lông (E6) nằm ngoài phạm vi.',
  'Explicit zero torsion is required in the supported H1/G7 scope; nonzero torsion needs Chapter H3 checks.':'H1 và G7 chỉ áp dụng khi không có xoắn; có mô men xoắn thì phải kiểm tra theo H3.',
  'Required resistance/demand is incomplete.':'Thiếu nội lực hoặc sức kháng cần thiết.',
  // Chapter E
  'Supply positive Kx,Ky,Lx,Ly independently of Lb.':'Cần nhập Kx, Ky, Lx, Ly dương, độc lập với Lb.',
  'Supply Kz,Lz,G to check torsional buckling E4-4.':'Cần nhập Kz, Lz, G để kiểm tra mất ổn định xoắn theo E4-4.',
  'Section Properties must supply valid Cw and J for E4-4.':'Cần có Cw và J hợp lệ để tính E4-4.',
  'E7 produced invalid Q factor.':'Hệ số Q theo E7 không hợp lệ.',
  'Bolted built-up member attachment, fastener-line dimensions and Chapter E6 are outside the welded rectangular-plate component scope.':'Tiết diện ghép bu lông và mục E6 nằm ngoài phạm vi tiết diện tổ hợp hàn.',
  // Chapter F
  'Provide a verified major-axis unbraced Lb.':'Cần nhập chiều dài không giằng Lb đã kiểm chứng.',
  'Supply a verified segment moment diagram or choose Cb=1 conservative.':'Cần biểu đồ mô men của đoạn không giằng, hoặc chọn Cb = 1 thiên về an toàn.',
  'Both segment ends must be braced; all moment stations must come from one load case/combo.':'Hai đầu đoạn phải được giằng và mọi giá trị mô men phải thuộc cùng một tổ hợp.',
  'Confirm Mmax is the maximum absolute moment over the entire unbraced segment; the quarter-point samples alone do not establish it.':'Cần xác nhận Mmax là mô men tuyệt đối lớn nhất trên toàn đoạn không giằng; các điểm 1/4 không đủ để suy ra.',
  'Mmax is smaller than one of the quarter point magnitudes.':'Mmax nhỏ hơn giá trị tại một trong các điểm 1/4.',
  'Rolled-shape fillet and F5 clear web geometry must be verified from profile catalog.':'Cần kiểm chứng góc lượn và chiều cao bụng theo catalogue để dùng F5 cho thép cán.',
  'F5 yielded an invalid Rpg or rt. Review sharp-corner geometric applicability.':'Rpg hoặc rt theo F5 không hợp lệ. Cần rà soát hình học tiết diện.',
  'Valid J and Cw from Section Properties required.':'Cần có J và Cw hợp lệ.',
  'Bolted built-up flexural attachment and fastener-line clear-depth applicability require separate verification.':'Tiết diện ghép bu lông chịu uốn cần kiểm tra riêng.',
  'Rolled-section fillet geometry is not represented by the sharp-corner model; verify the effective clear web and flange geometry from the profile source.':'Mô hình góc vuông không xét góc lượn thép cán; cần kiểm chứng hình học theo catalogue.',
  'F4 geometry must identify BUILT_UP fabrication.':'F4 yêu cầu khai báo tiết diện tổ hợp hàn.',
  'Invalid sharp-corner built-up I/H geometry: require h > 2tf and bf >= tw.':'Hình học không hợp lệ: cần d > 2tf và bf ≥ tw.',
  'F4 requires a physically possible Iyc/Iy ratio strictly between zero and one.':'Tỷ số Iyc/Iy phải nằm trong khoảng 0 đến 1.',
  'A source-traceable Cb from F1-1 is required when Lb > Lp.':'Cần Cb theo F1-1 khi Lb > Lp.',
  'AISC 360-10 F1 requires Cb to be at least 1.0.':'Cb phải không nhỏ hơn 1.0.',
  'F4 produced invalid Lp/Lr limits for the supplied section.':'Lp hoặc Lr theo F4 không hợp lệ với tiết diện đã nhập.',
  // Chapter G
  'Rolled shapes require verified clear web height h between flange fillets/corners for G2.':'Thép cán cần chiều cao thông thủy h đã kiểm chứng để tính G2.',
  'Supplied built-up welded web height does not equal d−2tf.':'Chiều cao bụng nhập vào không bằng d − 2tf.',
  'Built-up bolted sections require verified h measured between fastener lines; built-up welded sections require explicit WELDED attachment geometry.':'Tiết diện ghép bu lông cần h đo giữa hai hàng bu lông; tiết diện hàn cần khai báo liên kết hàn.',
  'G2.1 gives kv=5 without transverse stiffeners only for h/tw<260.':'G2.1 chỉ cho kv = 5 với bụng không sườn khi h/tw < 260.',
  'G2.1 needs verified transverse stiffeners when h/tw≥260.':'Khi h/tw ≥ 260, G2.1 yêu cầu sườn ngang đã kiểm chứng.',
  'Supply the signed shear force in kN; omitted shear is not assumed to be zero.':'Cần nhập lực cắt (kN); không tự coi là bằng 0.',
  'No shear demand in this direction.':'Không có lực cắt theo phương này.',
  '§G7 applies to weak-axis shear without torsion; supply explicit torsion_kNm=0 to establish applicability.':'G7 chỉ áp dụng khi không có xoắn; cần nhập T = 0.',
  '§G7 is limited to weak-axis shear without torsion; nonzero torsion is outside this check.':'G7 chỉ áp dụng khi không có xoắn; mô men xoắn khác 0 nằm ngoài kiểm tra này.',
  'Verify all applicable §G2.2 stiffener attachment and connection-spacing details.':'Cần xác nhận chi tiết liên kết sườn theo G2.2.',
  'Actual stiffener inertia is below the §G2.2 minimum.':'Mô men quán tính của sườn nhỏ hơn yêu cầu G2.2.',
  'Stiffener width-to-thickness ratio exceeds §G3.3.':'Tỷ số bề rộng trên chiều dày sườn vượt giới hạn G3.3.',
  'Stiffener geometry is missing.':'Thiếu kích thước sườn.',
  'Use a supported perpendicular rectangular plate or supply positive inertia_mm4 with inertia_axis_verified=true for the §G2.2 axis.':'Cần dùng sườn bản chữ nhật vuông góc bụng, hoặc nhập mô men quán tính đã xác nhận trục theo G2.2.',
  'Provide verified stiffener geometry and §G2.2 attachment details.':'Cần kích thước sườn và chi tiết liên kết theo G2.2.',
  '§G2.2 does not exempt stiffeners for this h/tw and un-stiffened shear strength; provide intermediate stiffeners or revise the panel.':'G2.2 không cho phép bỏ sườn với độ mảnh và sức kháng cắt này; cần bố trí sườn hoặc đổi tiết diện.',
  '§G2.2 permits omission by web slenderness or by the un-stiffened kv=5 available-strength comparison.':'G2.2 cho phép không bố trí sườn.',
  // Section G3
  'Tension field action was not requested; only §G2 capacity is credited.':'Không yêu cầu trường kéo; chỉ kể sức kháng theo G2.',
  'Verified clear web height is required for §G3.':'G3 cần chiều cao bụng đã kiểm chứng.',
  'TFA requires positive clear panel spacing a in stiffeners.spacing_mm.':'Trường kéo cần khoảng cách sườn a dương.',
  'TFA requires the current panel shear demand.':'Trường kéo cần lực cắt của ô bản bụng đang xét.',
  'Supply the left and right adjacent panels and both bounding stiffeners for the G3.4 interpolation.':'Cần khai báo hai ô bản kề bên và hai sườn biên để nội suy theo G3-4.',
  'Both adjacent panels need finite clear spacing and signed shear demand.':'Hai ô bản kề bên cần khoảng cách sườn và lực cắt.',
  'Verify the non-shared boundaries of both adjacent panels against §G2.2, §G3.3 and §G3.4.':'Cần xác nhận sườn biên ngoài của hai ô kề bên theo G2.2 và G3.3.',
  '§G3.1 prohibits tension field action in end panels; identify an interior panel.':'G3.1 không cho phép dùng trường kéo ở ô bản biên.',
  'Confirm the web panel is supported on all four sides by flanges or stiffeners.':'Cần xác nhận ô bản bụng được đỡ cả bốn cạnh.',
  'panel aspect ratio exceeds §G3.1(b)':'tỷ số a/h vượt giới hạn G3.1',
  'web-to-flange area ratio exceeds §G3.1(c)':'tỷ số diện tích bụng trên cánh vượt giới hạn G3.1',
  'h/bf exceeds §G3.1(d)':'tỷ số h/bf vượt giới hạn G3.1',
  'Bounding stiffener inertia is unavailable.':'Thiếu mô men quán tính của sườn biên.',
  'Verify §G2.2 attachment details.':'Cần xác nhận chi tiết liên kết sườn theo G2.2.',
  'Bounding stiffener does not meet §G2.2 for both panels.':'Sườn biên không đạt G2.2 cho cả hai ô bản.',
  'Bounding stiffener does not meet §G3.3 width-to-thickness limit.':'Sườn biên vượt giới hạn bề rộng trên chiều dày của G3.3.',
  'Bounding stiffener fails §G2.2 or §G3.3.':'Sườn biên không đạt G2.2 hoặc G3.3.',
  'G3.3 needs a positive stiffener width-to-thickness ratio.':'G3.3 cần tỷ số bề rộng trên chiều dày sườn dương.',
  '§G3.4 has no positive Vc2−Vc1 interpolation interval; no TFA increase is credited.':'Không có khoảng nội suy Vc2 − Vc1 dương theo G3-4; không kể trường kéo.',
  'Adjacent-panel required shear exceeds Vc2; §G3.4 stiffness interpolation cannot support it.':'Lực cắt yêu cầu của ô kề bên vượt Vc2; không nội suy được theo G3-4.',
  'Actual Ist is below the greater of the §G2.2 minimum and the §G3.4 interpolation.':'Mô men quán tính sườn nhỏ hơn yêu cầu của G2.2 và G3-4.',
  '§G3.2 gives no strength increase over §G2 for this panel; §G2 capacity remains selected.':'G3.2 không làm tăng sức kháng so với G2; giữ sức kháng theo G2.',
  // Chapter H
  'H1 requires complete axial and both bending resistances; incomplete limit states block D/C.':'H1 cần đủ sức kháng dọc trục và sức kháng uốn hai phương; đang thiếu nên chưa tính tỷ số.',
}
const TAPER=/^SAP · hI = (.+?) mm · hJ = (.+?) mm · Station reference only\. Tapered member strength not verified\.$/

export function reasonVi(reason,clause=''){
  const text=String(reason||'').trim()
  const exact=REASONS_VI[text]||REASONS_VI[text.replace(/\.$/,'')]
  if(exact)return exact
  const taper=text.match(TAPER)
  if(taper)return `SAP2000: hI = ${taper[1]} mm, hJ = ${taper[2]} mm. Kết quả chỉ áp dụng cho tiết diện tại vị trí đang xét; chưa kiểm chứng sức kháng của cả thanh vát.`
  const parts=text.split(/;\s+/)
  if(parts.length>1){
    const known=parts.map(x=>REASONS_VI[x]||REASONS_VI[x.replace(/\.$/,'')]||REASONS_VI[x+'.'])
    if(known.every(Boolean))return known.map(x=>x.replace(/\.$/,'')).join('; ')+'.'
  }
  return 'Cần rà soát'+(clause?' theo mục '+clause:'')+': dữ liệu đầu vào chưa đủ hoặc ngoài phạm vi áp dụng.'
}
