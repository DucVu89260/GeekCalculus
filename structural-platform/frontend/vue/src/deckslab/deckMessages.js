/**
 * Vietnamese wording for engine codes and engine messages. The engines keep
 * their English text and stable status codes; only the display is translated.
 */
const STATUS={
 PASS:['Đạt','Pass'],FAIL:['Không đạt','Fail'],REVIEW_REQUIRED:['Cần xem xét','Review required'],INCLUDED:['Đã tính','Included'],
 INPUT_REQUIRED:['Thiếu số liệu','Input required'],INVALID_INPUT:['Số liệu không hợp lệ','Invalid input'],
 NOT_APPLICABLE:['Không áp dụng','Not applicable'],NOT_AVAILABLE:['Chưa có','Not available'],NOT_ENABLED:['Chưa bật','Not enabled'],
 NOT_APPLICABLE_ALTERNATE_PREQUALIFIED:['Không áp dụng (đang dùng hệ số K)','Not applicable (K factor method used)'],
 SCREENING_ONLY:['Kiểm tra sơ bộ','Screening only'],SECTION_SCREEN:['Kiểm tra tiết diện','Section screen'],SECTION_REVIEW:['Kiểm tra sơ bộ tiết diện','Section review'],
 PRELIMINARY_EWM:['Đã tính theo bề rộng hữu hiệu','Calculated, effective width'],PRELIMINARY_G2:['Đã tính theo G2','Calculated, G2'],
 CALCULATED:['Đã tính','Calculated'],CALCULATED_PLATE:['Đã tính theo tấm','Plate calculation'],CALCULATED_SCREENS:['Đã tính','Calculated'],CALCULATED_INPUT:['Đã tính','Calculated'],COMPUTED:['Đã tính','Computed'],PARSED:['Hợp lệ','Valid'],
 MODEL_REQUIRED:['Cần mô hình riêng','Separate model required'],QUALIFICATION_REQUIRED:['Cần xác nhận','Qualification required'],
 SUPPORT_INPUT_REQUIRED:['Cần số liệu gối','Support input required'],ILLUSTRATIVE_EOF_ONLY:['Chỉ minh họa gối biên','Illustrative end support only'],
 IN_SECTION_061:['Tính ở mục 06.1','See Section 06.1'],IN_SECTION_062:['Tính ở mục 06.2','See Section 06.2'],B4_LIMITS:['Ngoài giới hạn Bảng B4.1-1','Outside Table B4.1-1'],INVALID_GEOMETRY:['Hình học không hợp lệ','Invalid geometry'],INVALID_MATERIAL:['Vật liệu không hợp lệ','Invalid material'],
 GEOMETRIC_G5_SCREEN:['Đã tính theo Bảng G5-5','Table G5-5 screen'],QUALIFIED_G2_SCREEN:['Đã xác nhận điều kiện B4','B4 confirmed'],
 GEOMETRY_VERIFIED_SCREEN:['Đã xác nhận hình học','Geometry verified'],ELASTIC_ONLY:['Chỉ đàn hồi','Elastic only'],
 STRENGTH_SUBSET_SCREENED:['Đã kiểm tra nhóm độ bền này','Strength subset screened'],PARTIAL_STRENGTH_SCREEN:['Kiểm tra một phần độ bền','Partial strength screen'],
 UNDER_REINFORCED:['Thép chảy trước','Under-reinforced'],OVER_REINFORCED:['Quá nhiều thép','Over-reinforced'],
 CONFIRMED_INPUT:['Đã xác nhận','Confirmed input'],ESTIMATED_REVIEW_REQUIRED:['Giá trị quy đổi, cần xác nhận','Estimated, confirmation required'],
 BELOW_SDI_21_MPA_MINIMUM:['Thấp hơn 21 MPa của SDI','Below the SDI 21 MPa minimum'],INVALID_CONFIRMED_STRENGTH:['Cường độ xác nhận không hợp lệ','Invalid confirmed strength'],INVALID_CLASS:['Cấp bê tông không hợp lệ','Invalid class'],
 QUALIFIED_INPUTS_TRIAL_CROSSCHECK:['Đối chiếu, số liệu đã xác nhận','Cross-check with qualified inputs'],TRIAL_ONLY_OUTSIDE_OR_UNVERIFIED_SCOPE:['Tính thử, ngoài phạm vi hoặc chưa xác nhận','Trial only, outside or unverified scope'],
 REFERENCE_GEOMETRY_ONLY:['Chỉ tham khảo hình học','Reference geometry only'],TOPPING_NOT_APPLICABLE:['Bê tông trên sóng không đủ','Topping not applicable'],
 POSITIVE_FLEXURE:['Uốn dương','Positive flexure'],SHEAR_BOND:['Liên kết trượt dọc','Longitudinal shear bond'],
 END:['biên','end'],INTERIOR:['giữa','interior'],
}
export function deckStatus(locale,code){
 const negative=/^NEGATIVE_S(\d+)$/.exec(code||'')
 if(negative)return locale==='vi'?`Uốn âm tại gối S${negative[1]}`:`Negative flexure at S${negative[1]}`
 return STATUS[code]?.[locale==='vi'?0:1]??code??'—'
}
const VI={
 'Check deck geometry, spans and load inputs.':'Kiểm tra hình học tôn, nhịp và tải trọng.',
 'Check the shore count and the shore bearing width.':'Kiểm tra số hàng chống và bề rộng đầu chống.',
 'Concentrated/line load solver not implemented.':'Chưa tính tải tập trung hoặc tải đường.',
 'Missing qualified nominal G5 support capacity/phi at support ':'Thiếu sức kháng ép bụng G5 tại gối ',
 'Nominal thickness must exceed nonnegative coating deduction.':'Chiều dày danh nghĩa phải lớn hơn chiều dày lớp phủ trừ đi.',
 'Check the longitudinal stiffener: face ≤ opening < flat width, height < half the deck depth.':'Kiểm tra gân dọc: mặt gân ≤ miệng gân < bề rộng cánh, chiều cao gân < nửa chiều cao sóng.',
 'Check the side-lap valley width and the number of ribs per sheet.':'Kiểm tra bề rộng đáy tại mí nối và số sóng của một tấm.',
 'With one longitudinal stiffener: k is the smaller of R·kd and kloc, and be counts the stiffener area.':'Cánh có một gân dọc: k là giá trị nhỏ hơn giữa R·kd và kloc, be tính cả diện tích gân.',
 'Invalid deck geometry: check pitch, flat widths, depth and thickness.':'Hình học tôn không hợp lệ: kiểm tra bước sóng, bề rộng cánh, chiều cao và chiều dày.',
 'Rib slope projection must exceed sheet thickness.':'Hình chiếu ngang của bụng nghiêng phải lớn hơn chiều dày tôn.',
 // Named load cases
 'Deck + wet concrete + mesh (characteristic)':'Tôn + bê tông ướt + lưới thép (tiêu chuẩn)','Wet concrete placement live':'Hoạt tải khi đổ bê tông',
 'Bare deck working-platform live; alternative to wet placement':'Hoạt tải trên tôn trần, không cộng với trường hợp đổ bê tông',
 'Actual equipment; review overlap with L_CONST':'Thiết bị thực tế, tránh tính trùng với L_CONST','Additional construction dead':'Tĩnh tải thi công bổ sung',
 'Deck + hardened concrete + mesh':'Tôn + bê tông đã đông cứng + lưới thép','Permanent suspended installations':'Hệ thống treo cố định',
 'Finishes and other superimposed dead':'Hoàn thiện và tĩnh tải chất thêm','Floor occupancy live':'Hoạt tải sử dụng','No variable spans':'Không nhịp nào có hoạt tải',
 // Resistance engines
 'Provide inside corner radius measured from the actual deck profile.':'Nhập bán kính uốn trong đo từ tôn thực tế.',
 'Geometry, one/two-flange case and support fastening required.':'Cần hình học, trường hợp đặt tải và điều kiện liên kết gối.',
 'Support-fastening qualification / fastener spacing ≤460 mm required.':'Cần xác nhận liên kết gối và bước liên kết ≤ 460 mm.',
 'Require verified steel/concrete geometry and ≥50 mm concrete topping above flute crest.':'Cần hình học hợp lệ và lớp bê tông trên đỉnh sóng ≥ 50 mm.',
 'Prequalified section requires verified profile embossment K, Fy, concrete fc and manufacturer/SDI evidence.':"Cần hệ số K, Fy, f'c đã xác nhận và hồ sơ nhà sản xuất/SDI.",
 'Over-reinforced section: A2/A3 concrete-controlled flexure requires separate calculation; do not use the under-reinforced KMy or My formula.':'Tiết diện quá nhiều thép: cần tính riêng theo bê tông khống chế, không dùng công thức K·My hoặc My.',
 'Minimum specified concrete strength 21 MPa per SDI C-2017.':"SDI C-2017 yêu cầu f'c tối thiểu 21 MPa.",'SDI C-2017 A2-10 K ≤ 1.':'SDI C-2017 A2-10 yêu cầu K ≤ 1.',
 'NA is below concrete topping; use full rib-concrete compression geometry.':'Trục trung hòa nằm trong sóng tôn, cần mô hình có xét bê tông trong sóng.',
 'Require T-CD tested Vt (nominal), report/source, and matching profile, material, shear span/loading arrangement and anchorage.':'Cần Vt thí nghiệm, nguồn báo cáo và xác nhận trùng khớp loại tôn, vật liệu, nhịp cắt, cách đặt tải và neo.',
 'Outside SDI C-2017 Appendix 2 limits: web angle 55 to 90 degrees and deck depth up to 76 mm.':'Ngoài phạm vi Phụ lục 2 của SDI C-2017: góc bụng 55° đến 90°, chiều cao sóng tối đa 76 mm.',
 'SDI A3-5a flexure PLUS A3-1a tested shear bond are mandatory independent checks. They are not additive.':'Phải kiểm tra riêng cả uốn (A3-5a) và liên kết trượt (A3-1a), không cộng hai sức kháng.',
 'AISI F2/F3/F4 global, local and distortional flexure plus G2 shear must be qualified before H2 interaction.':'Cần xác nhận uốn F2/F3/F4 và cắt G2 trước khi kiểm tra tương tác H2.',
 'AISI H3 requires verified independent unreinforced single webs, nominal F3 local moment, nominal G5 resistance at each support and web count.':'H3 cần xác nhận bụng đơn không gia cường, mô men F3, sức kháng G5 tại từng gối và số bụng tôn.',
 'Specify top reinforcement D10A200 for this internal support.':'Nhập thép lớp trên (ví dụ D10A200) cho gối này.',
 'Require fc, rebar Fy, diameter, spacing, top cover, continuity and development/anchorage verification.':"Cần f'c, fy, đường kính, bước thép, lớp bảo vệ và xác nhận thép liên tục, đủ neo.",
 'Not tension-controlled (epsilon_t < epsilon_y + 0.003); variable phi and ductility design required.':'Tiết diện không khống chế kéo (εt < εy + 0.003). Giảm thép hoặc tăng chiều dày sàn.',
 'Compression concrete block exceeds entire slab section.':'Vùng bê tông nén vượt quá chiều dày sàn.','Top reinforcing depth outside slab section.':'Vị trí thép lớp trên nằm ngoài tiết diện sàn.',
 'Enter geometry, concrete f_c, steel Fy and an explicit trial K in (0,1].':"Nhập hình học, f'c, Fy và hệ số K tính thử trong khoảng (0, 1].",
 'Over-reinforced deck: under-reinforced KMy preview is not valid.':'Tiết diện quá nhiều thép, không tính thử được bằng K·My.',
 'Compression neutral axis enters steel deck ribs; use rib-aware composite analysis.':'Trục trung hòa nằm trong sóng tôn, cần mô hình có xét sóng.',
 'Concrete below ANSI/SDI C-2017 §2.1.D.2 minimum 21 MPa: numerical D/C is NON-CODE trial only, NOT PASS.':'Bê tông dưới 21 MPa (SDI C-2017 §2.1.D.2): D/C chỉ là tính thử, không phải kết quả theo tiêu chuẩn.',
 'Concrete/K/profile certification incomplete: trial D/C is not a code-qualified result.':'Chưa xác nhận đủ bê tông, K hoặc loại tôn: D/C chỉ là tính thử.',
 'Inputs verified for mathematical cross-check; full deck design still requires other limit-state checks.':'Số liệu đã xác nhận để đối chiếu. Vẫn cần các kiểm tra khác.',
 'Only the Appendix 2 prequalified positive-moment method with verified K; one-way/punching shear, deck-concrete anchorage, deflections and other SDI limit states remain separate.':'Chỉ là uốn dương theo Phụ lục 2 với K đã xác nhận. Cắt, neo và độ võng được kiểm tra riêng.',
 // Position map
 'Values are at the left end, midspan and right end of each span. The governing value within a span is in the D/C tables above.':'Giá trị tại đầu trái, giữa và đầu phải nhịp. Giá trị khống chế trong nhịp xem ở bảng D/C phía trên.',
 // Section inventory
 'Values follow from the entered geometry and materials.':'Các giá trị tính từ hình học và vật liệu đã nhập.',
 'They apply to the bare deck in construction. The composite slab is calculated in Section 06.2.':'Áp dụng cho tôn trần khi thi công. Sàn liên hợp tính ở mục 06.2.',
 'Effective second moment of the deck at Fy. Not the composite Icr.':'Mô men quán tính hữu hiệu của tôn tại ứng suất Fy. Không phải Icr liên hợp.',
 'Negative-bending EWM; no combined cracked concrete stiffness.':'Tiết diện hữu hiệu khi uốn âm, không kể bê tông.',
 'Smaller of the compression and tension moduli.':'Mô đun nhỏ hơn giữa thớ nén và thớ kéo.',
 'Governing modulus in negative bending.':'Mô đun khống chế khi uốn âm.',
 'Elastic local buckling stress for a two-edge-stiffened isolated plate at k=4; not a final member instability strength.':'Ứng suất tới hạn cục bộ của tấm được giữ hai biên, k = 4.',
 'Plate local slenderness at screening stress f=Fy.':'Độ mảnh cục bộ tại f = Fy.','Reduction factor in the uniform-compression plate check.':'Hệ số giảm khi nén đều.',
 'Effective full-width top plate for uniform compression; actual corner radii and embossments excluded.':'Bề rộng hữu hiệu khi nén đều, không kể góc uốn và gân dập.',
 'Bottom plate uniform compression k=4 test only.':'Cánh dưới nén đều, k = 4.','Bottom local plate slenderness, f=Fy.':'Độ mảnh cục bộ cánh dưới tại f = Fy.',
 'Bottom flange local width reduction.':'Hệ số giảm bề rộng cánh dưới.','Effective bottom flat plate at Fy.':'Bề rộng hữu hiệu cánh dưới tại Fy.',
 'Each deck flange has a web on both sides and no edge stiffener, so F4 does not apply.':'Cánh tôn có bụng giữ hai bên, không có gân mép nên F4 không áp dụng.',
 'Vertical component Vn·sinθ of the inclined webs.':'Thành phần đứng Vn·sinθ của bụng nghiêng.',
 'φv = 0.90, within the limits of Table B4.1-1.':'φv = 0.90, trong giới hạn Bảng B4.1-1.',
 'Depends on the bearing width, support type, fastening and reaction. Calculated in Section 06.1.':'Phụ thuộc bề rộng gối, loại gối, liên kết và phản lực. Tính ở mục 06.1.',
 'Included through the embossment factor K or the tested Vt in Section 06.2.':'Đã xét qua hệ số gân dập K hoặc Vt thí nghiệm ở mục 06.2.',
 'Ieff,+ — Construction EWM positive bending':'Ieff,+ — Uốn dương khi thi công','Ieff,− — Construction EWM negative bending':'Ieff,− — Uốn âm khi thi công',
 'Seff,+ — Construction EWM':'Seff,+ — Khi thi công','Seff,− — Construction EWM':'Seff,− — Khi thi công','Top flange local plate Fcrℓ':'Fcrℓ cánh trên','Top flange λℓ':'λℓ cánh trên',
 'Top flange local reduction ρ':'Hệ số giảm ρ cánh trên','Top flange effective width be':'Bề rộng hữu hiệu be cánh trên','Bottom flange local plate Fcrℓ':'Fcrℓ cánh dưới','Bottom flange λℓ':'λℓ cánh dưới',
 'Bottom flange local reduction ρ':'Hệ số giảm ρ cánh dưới','Bottom flange effective width be':'Bề rộng hữu hiệu be cánh dưới','Distortional buckling strength':'Sức kháng mất ổn định biến dạng',
 'Nominal bare-deck web shear Vn (G2)':'Sức kháng cắt danh nghĩa Vn của tôn (G2)','Bare-deck φVn (G2)':'φVn của tôn (G2)',
 'G5 web crippling strength (support-dependent)':'Sức kháng ép bụng G5 (theo gối)','Deck-to-concrete composite shear bond':'Liên kết trượt tôn và bê tông',
 // Studs
 'AWS D1.1 Type B headed stud (Fy ≥350, Fu ≥450 MPa)':'Đinh có mũ AWS D1.1 Type B (Fy ≥ 350, Fu ≥ 450 MPa)',
 '4.6 — ISO bolt-style class (not qualified headed stud)':'4.6 — cấp bu lông ISO (không phải đinh hàn có mũ)','5.6 — ISO bolt-style class (not qualified headed stud)':'5.6 — cấp bu lông ISO (không phải đinh hàn có mũ)',
 '5.8 — ISO bolt-style class (not qualified headed stud)':'5.8 — cấp bu lông ISO (không phải đinh hàn có mũ)','8.8 — ISO bolt-style class (not qualified headed stud)':'8.8 — cấp bu lông ISO (không phải đinh hàn có mũ)',
 // Decimal input
 'Enter a valid decimal number.':'Nhập một số hợp lệ.',
}
export function deckMessage(locale,message){
 const s=String(message??'')
 if(locale!=='vi'||!s)return s
 if(VI[s])return VI[s]
 const missing=/^(Missing qualified nominal G5 support capacity\/phi at support )(\d+)$/.exec(s)
 if(missing)return VI[missing[1]]+missing[2]
 const placed=/^(.*); P at ([\d.]+)L of span ([\d.]+)$/.exec(s)
 if(placed)return `${deckMessage(locale,placed[1])}; P tại ${placed[2]}L của nhịp ${placed[3]}`
 if(/^Span [\d.]+( \+ Span [\d.]+)*$/.test(s))return s.replace(/Span /g,'Nhịp ')
 if(s.startsWith('Outside AISI S100-16 Table G5-5'))return 'Ngoài phạm vi Bảng G5-5: h/t ≤ 200, N/t ≤ 210, N/h ≤ 3, 45° đến 90°, N ≥ 19 mm và giới hạn R/t.'
 if(s.startsWith('Flexural preliminary capacity ONLY'))return 'Chỉ là sức kháng uốn. Thép tối thiểu, neo và cắt được kiểm tra riêng.'
 return s.replace('(+ project extras)','(+ tải dự án)')
}
export const DECK_MESSAGE_KEYS=Object.keys(VI)
