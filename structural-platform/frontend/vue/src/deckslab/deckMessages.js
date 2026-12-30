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
 PRELIMINARY_EWM:['Sơ bộ, bề rộng hữu hiệu','Preliminary, effective width'],PRELIMINARY_G2:['Sơ bộ theo G2','Preliminary G2'],
 CALCULATED:['Đã tính','Calculated'],CALCULATED_PLATE:['Đã tính theo tấm','Plate calculation'],CALCULATED_SCREENS:['Đã tính sơ bộ','Calculated screens'],CALCULATED_INPUT:['Đã tính','Calculated'],COMPUTED:['Đã tính','Computed'],PARSED:['Hợp lệ','Valid'],
 MODEL_REQUIRED:['Cần mô hình riêng','Separate model required'],QUALIFICATION_REQUIRED:['Cần xác nhận','Qualification required'],
 SUPPORT_INPUT_REQUIRED:['Cần số liệu gối','Support input required'],ILLUSTRATIVE_EOF_ONLY:['Chỉ minh họa gối biên','Illustrative end support only'],
 TEST_QUALIFICATION_REQUIRED:['Cần thí nghiệm hoặc chứng nhận','Test qualification required'],INVALID_GEOMETRY:['Hình học không hợp lệ','Invalid geometry'],INVALID_MATERIAL:['Vật liệu không hợp lệ','Invalid material'],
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
 'Shored construction load path and support model not yet implemented.':'Chưa có mô hình chống tạm khi thi công.',
 'Concentrated/line load solver not implemented.':'Chưa tính tải tập trung hoặc tải đường.',
 'Missing qualified nominal G5 support capacity/phi at support ':'Thiếu sức kháng bẹp bụng G5 tại gối ',
 'Nominal thickness must exceed nonnegative coating deduction.':'Chiều dày danh nghĩa phải lớn hơn chiều dày lớp phủ trừ đi.',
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
 // Manual qualified-strength screen
 'Provide qualified manufacturer effective Sp/Sn (mm³/m), steel Fy (MPa), source and engineer confirmation.':'Nhập Sp/Sn hữu hiệu (mm³/m), Fy (MPa), nguồn và xác nhận của kỹ sư.',
 'AISI support reaction check requires bearing length, web flat dimensions, edge/interior condition and material.':'Cần bề rộng gối, kích thước bụng, loại gối và vật liệu.',
 'Serviceability check requires stage-specific effective inertia, applicable unfactored loads and code limits.':'Cần mô men quán tính hữu hiệu, tải không hệ số và giới hạn võng.',
 'Wet concrete ponding requires shoring/deflected deck load interaction and construction sequence.':'Cần điều kiện chống tạm, độ võng tôn và trình tự đổ bê tông.',
 'Analyzed as combination C-POINT and included in the M+, M− and V demands above when P_CONST is greater than zero.':'Đã tính trong tổ hợp C-POINT và gộp vào M+, M−, V ở trên khi P_CONST lớn hơn 0.',
 'Deck-concrete longitudinal shear transfer needs profile qualification/test K or bond method data.':'Cần hệ số K hoặc số liệu thí nghiệm liên kết trượt.',
 'Punched/concentrated service loading requires load location/footprint and transverse distribution.':'Cần vị trí, diện truyền tải và phân bố ngang của tải tập trung.',
 'Continuous service moment requires verified negative-moment top reinforcement, anchorage and ACI 318 check.':'Cần thép lớp trên, neo và kiểm tra theo ACI 318.',
 'Partial numeric screening only; unverified SDI/AISI limit states, code combos and load placement prevent a final D/C approval.':'Chỉ kiểm tra một phần, chưa đủ để kết luận thiết kế.',
 // Position map and readiness
 'Values are station-specific demand/capacity screens (L/Mid/R), NOT global in-span peak checks; review governing extrema and outstanding code checks in the summary.':'Giá trị tại đầu trái, giữa và đầu phải nhịp, không phải giá trị lớn nhất trong nhịp. Xem bảng D/C để biết giá trị khống chế.',
 'A checked box only records project evidence supplied by the user; it is not automatically generated by the solver.':'Ô xác nhận chỉ ghi nhận hồ sơ do người dùng cung cấp.',
 // Section inventory
 'Numeric rows are preliminary geometrical/material screens, not design PASS or manufacturer certification.':'Các giá trị là kết quả sơ bộ theo hình học và vật liệu, không phải chứng nhận.',
 'AISI Construction-stage steel-only. SDI Service composite stiffness and K/shear bond must be independently qualified.':'Chỉ áp dụng cho tôn trong giai đoạn thi công. Độ cứng liên hợp, K và liên kết trượt cần xác nhận riêng.',
 'EWM centroid/second moment of the idealized bent-sheet cross-section at Fy. Not service composite Icr, nor verified global F2/F4.':'Mô men quán tính hữu hiệu của tôn tại ứng suất Fy. Không phải Icr liên hợp.',
 'Negative-bending EWM; no combined cracked concrete stiffness.':'Tiết diện hữu hiệu khi uốn âm, không kể bê tông.',
 'Controlling smaller effective compression/tension modulus, before F2/F4 reductions.':'Mô đun nhỏ hơn giữa thớ nén và thớ kéo, chưa giảm theo F2/F4.',
 'Controlling effective modulus in hogging curvature; local-width only.':'Mô đun khống chế khi uốn âm, chỉ xét mất ổn định cục bộ.',
 'Elastic local buckling stress for a two-edge-stiffened isolated plate at k=4; not a final member instability strength.':'Ứng suất tới hạn cục bộ của tấm được giữ hai biên, k = 4.',
 'Plate local slenderness at screening stress f=Fy.':'Độ mảnh cục bộ tại f = Fy.','Reduction factor in the uniform-compression plate check.':'Hệ số giảm khi nén đều.',
 'Effective full-width top plate for uniform compression; actual corner radii and embossments excluded.':'Bề rộng hữu hiệu khi nén đều, không kể góc uốn và gân dập.',
 'Bottom plate uniform compression k=4 test only.':'Cánh dưới nén đều, k = 4.','Bottom local plate slenderness, f=Fy.':'Độ mảnh cục bộ cánh dưới tại f = Fy.',
 'Bottom flange local width reduction.':'Hệ số giảm bề rộng cánh dưới.','Effective bottom flat plate at Fy.':'Bề rộng hữu hiệu cánh dưới tại Fy.',
 'Needs F4 distortion mode/elastic buckling load and longitudinal restraint. Width-based local buckling alone does not determine distortional strength.':'Cần tải tới hạn biến dạng theo F4 và điều kiện giữ dọc.',
 'Nominal vertical web shear, Vn·sinθ per inclined web. φVn is NOT a qualified resistance until B4 applicability and shear load path verified in Section 06.1.':'Thành phần đứng Vn·sinθ của bụng nghiêng. Cần xác nhận điều kiện B4 ở mục 06.1.',
 'AISI B4 applicability confirmation is performed separately in Section 06.1. Never automatically multiply G2 Vn into a design approval.':'Xác nhận điều kiện B4 ở mục 06.1.',
 'Actual G5 needs support bearing N, end/interior and one/two-flange condition, fastening and reaction. Optional EOF sample is NOT controlling capacity; verify in Section 06.1.':'Phụ thuộc bề rộng gối, loại gối, liên kết và phản lực. Xem mục 06.1.',
 'Steel Fy and ideal trapezoidal geometry cannot determine shear bond. Requires profile-specific SDI T-CD tests/approved K qualification; see Section 06.2.':'Không suy ra được từ Fy và hình học. Cần thí nghiệm hoặc hệ số K. Xem mục 06.2.',
 'Ieff,+ — Construction EWM positive bending':'Ieff,+ — Uốn dương khi thi công','Ieff,− — Construction EWM negative bending':'Ieff,− — Uốn âm khi thi công',
 'Seff,+ — Construction EWM':'Seff,+ — Khi thi công','Seff,− — Construction EWM':'Seff,− — Khi thi công','Top flange local plate Fcrℓ':'Fcrℓ cánh trên','Top flange λℓ':'λℓ cánh trên',
 'Top flange local reduction ρ':'Hệ số giảm ρ cánh trên','Top flange effective width be':'Bề rộng hữu hiệu be cánh trên','Bottom flange local plate Fcrℓ':'Fcrℓ cánh dưới','Bottom flange λℓ':'λℓ cánh dưới',
 'Bottom flange local reduction ρ':'Hệ số giảm ρ cánh dưới','Bottom flange effective width be':'Bề rộng hữu hiệu be cánh dưới','Distortional buckling strength':'Sức kháng mất ổn định biến dạng',
 'Nominal bare-deck web shear Vn (G2)':'Sức kháng cắt danh nghĩa Vn của tôn (G2)','Qualified bare-deck φVn (G2)':'φVn của tôn đã xác nhận (G2)',
 'G5 web crippling strength (support-dependent)':'Sức kháng bẹp bụng G5 (theo gối)','Deck-to-concrete composite shear bond':'Liên kết trượt tôn và bê tông',
 // Studs
 'AWS D1.1 Type B headed stud (Fy ≥350, Fu ≥450 MPa)':'Đinh có mũ AWS D1.1 Type B (Fy ≥ 350, Fu ≥ 450 MPa)',
 '4.6 — ISO bolt-style class (not qualified headed stud)':'4.6 — cấp bu lông ISO (không phải đinh hàn có mũ)','5.6 — ISO bolt-style class (not qualified headed stud)':'5.6 — cấp bu lông ISO (không phải đinh hàn có mũ)',
 '5.8 — ISO bolt-style class (not qualified headed stud)':'5.8 — cấp bu lông ISO (không phải đinh hàn có mũ)','8.8 — ISO bolt-style class (not qualified headed stud)':'8.8 — cấp bu lông ISO (không phải đinh hàn có mũ)',
 // Decimal input
 'Enter a valid decimal number.':'Nhập một số hợp lệ.',
}
const GUIDANCE_VI={
 C01:'Xác nhận sức kháng uốn dương F2/F3/F4 và điều kiện giữ ngang của tôn.',C02:'Xác nhận sức kháng uốn âm F2/F3/F4 và cánh nén tại gối.',
 C03:'Xác nhận điều kiện B4 của bụng tôn và liên kết gối.',C04:'Bề rộng gối, bán kính R, liên kết và phản lực gối biên.',C05:'Bề rộng gối, trường hợp đặt tải và liên kết tại gối giữa.',
 C06:'M và V cùng tiết diện, cùng tổ hợp, với φM và φV đã xác nhận.',C07:'Mnlo, Pn tại gối, số bụng tôn, liên kết và điều kiện miễn trừ ở gối giữa.',
 C08:'Xác nhận ổn định cục bộ, tổng thể và biến dạng.',C09:'Xác nhận độ cứng hữu hiệu và giới hạn võng khi thi công.',C10:'Kiểm tra bê tông tích tụ do tôn võng theo trình tự đổ.',C11:'Bản vẽ và sức kháng liên kết tôn vào gối.',
 S01:"Hệ số K đúng loại tôn và hồ sơ nhà sản xuất, hoặc số liệu thí nghiệm; xác nhận f'c.",S02:'Chỉ cần khi dùng phương pháp thí nghiệm liên kết trượt.',S03:"Thép lớp trên tại từng gối giữa, tính liên tục, neo và f'c.",
 S04:'Diện tích bê tông chịu cắt, chiều cao làm việc và vật liệu.',S05:'Chỉ áp dụng khi có tải tập trung. Chưa tính trong phiên bản này.',S06:'Độ cứng liên hợp, hoạt tải và giới hạn L/...',S07:'Độ cứng liên hợp và giới hạn L/...',
 S08:'Từ biến, co ngót, tải dài hạn và giới hạn.',S09:'Thép co ngót, nhiệt độ và thép phân bố.',S10:'Lớp bảo vệ, bước thép và cấu tạo gối.',S11:'Chiều dài neo và tính liên tục tại từng gối.',S12:'Chiều dày bê tông trên đỉnh sóng.',S13:'Bản vẽ tôn thực tế, chiều dày, liên kết, nguồn K và chứng chỉ vật liệu.',
}
export function deckMessage(locale,message){
 const s=String(message??'')
 if(locale!=='vi'||!s)return s
 if(VI[s])return VI[s]
 const missing=/^(Missing qualified nominal G5 support capacity\/phi at support )(\d+)$/.exec(s)
 if(missing)return VI[missing[1]]+missing[2]
 const placed=/^(.*); P at ([\d.]+)L of span (\d+)$/.exec(s)
 if(placed)return `${deckMessage(locale,placed[1])}; P tại ${placed[2]}L của nhịp ${placed[3]}`
 if(/^Span \d+( \+ Span \d+)*$/.test(s))return s.replace(/Span /g,'Nhịp ')
 if(s.startsWith('Outside AISI S100-16 Table G5-5'))return 'Ngoài phạm vi Bảng G5-5: h/t ≤ 200, N/t ≤ 210, N/h ≤ 3, 45° đến 90°, N ≥ 19 mm và giới hạn R/t.'
 if(s.startsWith('Flexural preliminary capacity ONLY'))return 'Chỉ là sức kháng uốn. Thép tối thiểu, neo và cắt được kiểm tra riêng.'
 return s.replace('(+ project extras)','(+ tải dự án)')
}
export const deckGuidance=(locale,id,english)=>locale==='vi'?GUIDANCE_VI[id]||english:english
export const DECK_MESSAGE_KEYS=Object.keys(VI)
