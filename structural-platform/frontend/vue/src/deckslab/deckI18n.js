/** UI/report translations only; structural formulas and named load IDs remain in English. */
export const deckLanguages=Object.freeze({
 en:{
  nav:'CONTENTS',geometry:'Deck Profile and Section Properties',sectionProperties:'Design Section Properties',report:'Calculation Report',spans:'Structural Span Model',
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
  topNotice:'Red bars represent upper main reinforcement in the deck span direction for negative moment over internal supports. Distribution steel is entered separately under minimum reinforcement.',
  unresolved:'Checks with missing data or confirmations are marked and never treated as passed.',
  phase:'Stage',goTo:'Go to section',na:'Not applicable'
 },
 vi:{
  nav:'MỤC LỤC',geometry:'Hình học tôn và đặc trưng tiết diện',sectionProperties:'Đặc trưng tiết diện thiết kế của tôn',report:'Thuyết minh tính toán',
  spans:'Sơ đồ nhịp',loads:'Tải trọng theo giai đoạn',actions:'Nội lực đàn hồi M, V',
  construction:'Thiết kế giai đoạn thi công',service:'Thiết kế giai đoạn sử dụng',
  summary:'Tổng hợp kết quả thiết kế',notes:'Ghi chú kỹ thuật & Tài liệu',
  overview:'Tổng quan',pos:'Uốn dương M+',neg:'Uốn âm M−',
  shear:'Lực cắt',webEnd:'Bẹp bụng tại gối biên',
  webInterior:'Bẹp bụng tại gối giữa',
  interaction:'Tương tác uốn–cắt',bendWeb:'Tương tác uốn–bẹp bụng',
  instability:'Mất ổn định cục bộ / tổng thể / biến dạng',
  deflection:'Độ võng',ponding:'Tụ bê tông ướt khi võng',
  supportFastening:'Liên kết và gối tựa',
  bond:'Liên kết trượt tôn–bê tông',
  oneWay:'Cắt một phương',punching:'Chọc thủng',
  liveDeflection:'Độ võng do hoạt tải',totalDeflection:'Độ võng tải tổng',
  longTerm:'Độ võng dài hạn',minRebar:'Cốt thép tối thiểu',
  spacingCover:'Bước thép / Lớp bảo vệ',development:'Neo / Chiều dài phát triển',
  topping:'Bê tông trên đỉnh sóng',qualification:'Chứng nhận loại tôn',
  check:'Hạng mục kiểm tra',demand:'Nhu cầu',resistance:'Khả năng / Giới hạn',
  location:'Vị trí khống chế',combo:'Tổ hợp khống chế',status:'Trạng thái',
  dc:'D/C',notReady:'Chưa xác minh',governing:'Khống chế',
  posMap:'Bản đồ D/C theo vị trí',noCapacity:'Chưa có sức kháng được xác minh',
  type:'Chọn giai đoạn',upper:'Cốt thép lớp trên phương chính',mat:'Vật liệu bê tông',
  rebars:'Cốt thép chịu lực chính',useConfirmed:'Khi nào nhập f\'c mẫu trụ đã xác nhận',
  confirmedNote:'Chỉ nhập f\'c mẫu trụ có cơ sở từ chỉ dẫn kỹ thuật dự án, hồ sơ vật liệu được duyệt hoặc thí nghiệm. Nếu để trống, giá trị quy đổi từ cấp B chỉ dùng kiểm tra sơ bộ.',
  concreteWarning:'Giá trị f\'c mẫu trụ ước tính không mặc nhiên được chứng nhận theo ACI.',
  topNotice:'Thép màu đỏ là thép chịu lực chính lớp trên, theo phương nhịp, chịu mô men âm tại gối giữa. Thép phân bố nhập riêng ở mục cốt thép tối thiểu.',
  unresolved:'Hạng mục thiếu số liệu hoặc xác nhận được ghi rõ, không tự coi là đạt.',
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
