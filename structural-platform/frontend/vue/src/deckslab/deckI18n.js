/** UI/report translations only; structural formulas and named load IDs remain in English. */
export const deckLanguages=Object.freeze({
 en:{
  nav:'CONTENTS',geometry:'Deck Profile / Section Properties',spans:'Structural Span Model',
  loads:'Stage-Specific Loads',actions:'Elastic Internal Actions M, V',
  construction:'Construction Design',service:'Service Design',summary:'Final Design Summary',
  notes:'Engineering Notes & References',overview:'Overview',
  pos:'Positive Flexure M+',neg:'Negative Flexure M−',shear:'Shear',
  webEnd:'Web Crippling · End',webInterior:'Web Crippling · Interior',
  interaction:'Bending–Shear Interaction',bendWeb:'Bending–Web Crippling',
  instability:'Local / Global / Distortional Buckling',deflection:'Deflection',
  ponding:'Ponding',supportFastening:'Support Fastening',
  bond:'Longitudinal Shear Bond',oneWay:'One-way Shear',punching:'Punching Shear',
  liveDeflection:'Live-load Deflection',totalDeflection:'Total-load Deflection',
  longTerm:'Long-term Deflection',minRebar:'Minimum Reinforcement',
  spacingCover:'Spacing / Cover',development:'Anchorage / Development',
  topping:'Concrete Topping',qualification:'Profile Qualification',
  check:'Design Check',demand:'Demand',resistance:'Resistance / Limit',
  location:'Governing Location',combo:'Governing Combo',status:'Status',
  dc:'D/C',notReady:'Not verified',governing:'Governing',
  posMap:'Position-based D/C Map',noCapacity:'Qualified resistance not available',
  type:'Select stage',upper:'Primary Top Reinforcement',
  mat:'Concrete Material',rebars:'Main Reinforcement',
  useConfirmed:'When to use project-verified cylinder strength',
  confirmedNote:'Enter a verified cylinder f\'c from approved project specifications, supplier submittals or laboratory reports. If blank, the TCVN B-class conversion is preliminary only.',
  concreteWarning:'Estimated cylinder strength is not automatically a verified ACI f\'c.',
  topNotice:'Red bars represent upper main reinforcement in the deck span direction for negative moment over internal supports. Other distribution/temperature reinforcement is not designed here.',
  unresolved:'REVIEW_REQUIRED is intentional when qualified strengths, stiffness, details or code checks are missing.',
  phase:'Stage',goTo:'Go to section',na:'Not applicable'
 },
 vi:{
  nav:'MỤC LỤC',geometry:'Hình học Deck / Đặc trưng tiết diện',
  spans:'Sơ đồ nhịp',loads:'Tải trọng theo giai đoạn',actions:'Nội lực đàn hồi M, V',
  construction:'Thiết kế giai đoạn thi công',service:'Thiết kế giai đoạn sử dụng',
  summary:'Tổng hợp kết quả thiết kế',notes:'Ghi chú kỹ thuật & Tài liệu',
  overview:'Tổng quan',pos:'Positive Flexure M+ / Uốn dương',neg:'Negative Flexure M− / Uốn âm',
  shear:'Shear / Lực cắt',webEnd:'Web Crippling / Ép bụng tại gối biên',
  webInterior:'Web Crippling / Ép bụng tại gối giữa',
  interaction:'Tương tác uốn–cắt',bendWeb:'Tương tác uốn–ép bụng',
  instability:'Mất ổn định cục bộ / tổng thể / biến dạng',
  deflection:'Deflection / Độ võng',ponding:'Tụ bê tông ướt khi võng',
  supportFastening:'Liên kết và gối tựa',
  bond:'Shear Bond / Liên kết tôn–bê tông',
  oneWay:'Cắt một phương',punching:'Chọc thủng',
  liveDeflection:'Độ võng do hoạt tải',totalDeflection:'Độ võng tải tổng',
  longTerm:'Độ võng dài hạn',minRebar:'Cốt thép tối thiểu',
  spacingCover:'Bước thép / Lớp bảo vệ',development:'Neo / Chiều dài phát triển',
  topping:'Bê tông trên đỉnh sóng',qualification:'Chứng nhận profile',
  check:'Hạng mục kiểm tra',demand:'Nội lực / Nhu cầu',resistance:'Sức kháng / Giới hạn',
  location:'Vị trí khống chế',combo:'Tổ hợp khống chế',status:'Trạng thái',
  dc:'D/C',notReady:'Chưa xác minh',governing:'Khống chế',
  posMap:'Bản đồ D/C theo vị trí',noCapacity:'Chưa có sức kháng được xác minh',
  type:'Chọn giai đoạn',upper:'Cốt thép lớp trên phương chính',mat:'Vật liệu bê tông',
  rebars:'Cốt thép chịu lực chính',useConfirmed:'Khi nào nhập f\'c mẫu trụ đã xác nhận',
  confirmedNote:'Chỉ nhập f\'c mẫu trụ có cơ sở từ chỉ dẫn kỹ thuật dự án, hồ sơ vật liệu được duyệt hoặc thí nghiệm. Nếu để trống, giá trị quy đổi từ cấp B chỉ dùng kiểm tra sơ bộ.',
  concreteWarning:'Giá trị f\'c mẫu trụ ước tính không mặc nhiên được chứng nhận theo ACI.',
  topNotice:'Thép màu đỏ là thép chịu lực chính lớp trên, theo phương nhịp Deck, chịu Negative Moment tại gối giữa. Thép phân phối và thép nhiệt độ chưa được thiết kế tại đây.',
  unresolved:'Các điều kiện thiếu sức kháng, độ cứng, cấu tạo hoặc kiểm chứng tiêu chuẩn vẫn giữ REVIEW_REQUIRED.',
  phase:'Giai đoạn',goTo:'Đi tới mục',na:'Không áp dụng'
 }
});
const keyMap={
 FLEXURE_M_PLUS:'pos',FLEXURE_M_MINUS:'neg',SHEAR:'shear',
 WEB_END:'webEnd',WEB_INTERIOR:'webInterior',
 BENDING_SHEAR:'interaction',BENDING_WEB:'bendWeb',
 LOCAL_GLOBAL_DISTORTIONAL:'instability',
 DEFLECTION:'deflection',PONDING:'ponding',SUPPORT_FASTENING:'supportFastening',
 SHEAR_BOND:'bond',ONE_WAY_SHEAR:'oneWay',PUNCHING:'punching',
 LIVE_DEFLECTION:'liveDeflection',TOTAL_DEFLECTION:'totalDeflection',
 LONG_TERM_DEFLECTION:'longTerm',MIN_REBAR:'minRebar',
 SPACING_COVER:'spacingCover',DEVELOPMENT:'development',
 TOPPING:'topping',PROFILE_QUALIFICATION:'qualification'
};
export function deckText(locale,key){
 const dictionary=deckLanguages[locale==='vi'?'vi':'en'];
 return dictionary[key]||deckLanguages.en[key]||key;
}
export const deckCheckLabel=(locale,check)=>deckText(locale,keyMap[check]||check);
