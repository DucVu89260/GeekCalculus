/** Bilingual wording for the complete D/C table and the calculation report. */
const pick=(entry,locale)=>entry?entry[locale==='vi'?0:1]:''
const CHECKS={
 C1:['Uốn dương của tôn','Deck positive flexure'],C2:['Uốn âm của tôn tại gối','Deck negative flexure at supports'],
 C3:['Lực cắt bụng tôn','Deck web shear'],C4:['Ép bụng tại gối biên','Web crippling, end support'],
 C5:['Ép bụng tại gối giữa','Web crippling, interior support'],C6:['Tương tác uốn và cắt','Bending and shear interaction'],
 C7:['Tương tác uốn và ép bụng','Bending and web crippling interaction'],C8:['Độ võng khi đổ bê tông','Deflection under wet concrete'],
 S1:['Uốn dương tiết diện liên hợp','Composite positive flexure'],S2:['Liên kết trượt dọc giữa tôn và bê tông','Longitudinal shear bond'],
 S3:['Uốn âm tại gối giữa','Negative flexure at interior supports'],S4:['Cắt một phương của sàn','Slab one-way shear'],
 S5:['Độ võng do hoạt tải','Live-load deflection'],S6:['Độ võng tổng có xét dài hạn','Total deflection including creep'],
 S7:['Cốt thép co ngót và nhiệt độ','Shrinkage and temperature steel'],S8:['Cốt thép lớp trên: tối thiểu và bước thép','Top steel: minimum area and spacing'],
 S9:['Chiều dày bê tông trên sóng và lớp bảo vệ','Concrete topping and cover'],
 S10:['Sàn liên hợp khi tháo cột chống','Composite slab when the shores are removed'],
 S11:['Uốn dương có kể đinh chống cắt','Positive flexure with shear studs'],S12:['Cấu tạo đinh chống cắt','Shear stud detailing'],
 S13:['Tải tập trung: uốn, cắt và độ võng','Concentrated load: flexure, shear and deflection'],
 S14:['Tải tập trung: uốn ngang sóng của lớp bê tông trên tôn','Concentrated load: weak-axis bending of the topping'],
 S15:['Chọc thủng','Punching shear'],
}
const STATUS={
 OK:['Đạt','OK'],OK_CONDITIONAL:['Đạt, còn chờ hồ sơ','OK, documents pending'],NG:['Không đạt','Not OK'],
 INPUT_REQUIRED:['Thiếu số liệu','Input required'],REVIEW_REQUIRED:['Ngoài phạm vi công thức','Outside the formula limits'],
 NOT_APPLICABLE:['Không áp dụng','Not applicable'],INCOMPLETE:['Chưa đủ kiểm tra','Incomplete'],
}
const REASONS={
 NO_ANALYSIS:['Chưa có nội lực hợp lệ. Kiểm tra hình học, nhịp và tải trọng.','No valid analysis. Check geometry, spans and loads.'],
 EWM_FAILED:['Không tính được tiết diện hữu hiệu của tôn.','The deck effective section could not be calculated.'],
 SIMPLE_SPAN:['Sơ đồ một nhịp, không có gối giữa.','Single span, no interior support.'],
 SHEAR_INPUT:['Số liệu để tính sức kháng cắt không hợp lệ.','Shear strength input is invalid.'],
 RADIUS:['Nhập bán kính uốn trong R của tôn.','Enter the inside bend radius R of the deck.'],
 G5_LIMITS:['Ngoài phạm vi Bảng G5-5 (h/t ≤ 200, 45° ≤ θ ≤ 90°, N ≥ 19 mm, giới hạn R/t). Bụng tôn tính theo sức bền vật liệu: dải bụng chịu nén lệch tâm và mất ổn định.','Outside Table G5-5 (h/t ≤ 200, 45° ≤ θ ≤ 90°, N ≥ 19 mm, R/t limit). The web follows strength of materials: a web strip under eccentric compression and buckling.'],
 COMPONENT_STRENGTH:['Thiếu sức kháng thành phần để tính tương tác.','A component strength needed for the interaction is missing.'],
 FC:["Nhập f'c của bê tông.","Enter the concrete f'c."],
 FC_BELOW_SDI:["f'c nhỏ hơn mức tối thiểu 21 MPa của SDI C-2017. Sức kháng tính theo sức bền vật liệu.","f'c is below the SDI C-2017 minimum of 21 MPa. The strength follows from strength of materials."],
 FY_BELOW_SDI:['Fy của tôn nhỏ hơn mức tối thiểu 230 MPa của SDI C-2017 §2.1.C. Sức kháng tính theo sức bền vật liệu.','The deck Fy is below the 230 MPa minimum of SDI C-2017 §2.1.C. The strength follows from strength of materials.'],
 APP2_LIMITS:['Ngoài phạm vi Phụ lục 2 của SDI C-2017: góc bụng 55° đến 90°, chiều cao sóng ≤ 76 mm. Sức kháng tính theo sức bền vật liệu.','Outside SDI C-2017 Appendix 2: web angle 55° to 90°, deck depth ≤ 76 mm. The strength follows from strength of materials.'],
 TOPPING:['Bê tông trên đỉnh sóng < 50 mm, ngoài phạm vi SDI C-2017 (xem S9). Sức kháng tính theo sức bền vật liệu.','Concrete above the deck < 50 mm, outside SDI C-2017 (see S9). The strength follows from strength of materials.'],
 OVER_REINFORCED_YIELDS:['Tiết diện quá nhiều thép nhưng một phần tôn đã chảy, ngoài điều kiện của pt. A3-6a. Sức kháng tính theo cân bằng lực và tương thích biến dạng. Có thể tăng chiều dày sàn, tăng f\'c hoặc giảm chiều dày tôn.','Over-reinforced section with part of the deck yielding, outside Eq. A3-6a. The strength follows from equilibrium and strain compatibility. Options: a thicker slab, a higher f\'c or a thinner deck.'],
 B4_LIMITS:['Tôn ngoài giới hạn Bảng B4.1-1 của AISI S100: w/t ≤ 500, h/t < 200, R/t ≤ 10, Fy < 552 MPa. Tính theo lý thuyết ổn định tấm với φ = 0.80 (AISI §B4.2, §A1.2(c)).','The deck is outside AISI S100 Table B4.1-1: w/t ≤ 500, h/t < 200, R/t ≤ 10, Fy < 552 MPa. Plate-buckling analysis with φ = 0.80 (AISI §B4.2, §A1.2(c)).'],
 EMBOSSMENT_INPUT:['Nhập đủ kiểu, chiều cao, chiều dài và bước gân dập theo bản vẽ tôn.','Enter the embossment type, height, lengths and spacing from the deck drawing.'],
 EMBOSSMENT_HEIGHT:['Chiều cao gân dập phải từ 0.89 đến 2.67 mm (SDI C-2017 Phụ lục 2). Sức kháng tính theo sức bền vật liệu.','The embossment height must be 0.89 to 2.67 mm (SDI C-2017 Appendix 2). The strength follows from strength of materials.'],
 EMBOSSMENT_FACTOR:['Hệ số gân dập ps nhỏ hơn mức tối thiểu của Bảng A2-1. Sức kháng tính theo sức bền vật liệu.','The embossment factor ps is below the Table A2-1 minimum. The strength follows from strength of materials.'],
 STIFFNESS_INPUT:['Không tính được độ cứng tiết diện liên hợp. Kiểm tra hình học sàn và vật liệu.','The composite stiffness could not be calculated. Check the slab geometry and materials.'],
 K:['Nhập kích thước gân dập để tính K theo Phụ lục 2, hoặc nhập K của nhà sản xuất.','Enter the embossment dimensions to calculate K per Appendix 2, or enter the manufacturer K.'],
 NO_STUDS:['Chưa nhập đinh chống cắt ở mục 01.','No shear studs entered in Section 01.'],
 VT:['Nhập Vt từ báo cáo thí nghiệm.','Enter Vt from the test report.'],
 TOP_BAR:['Nhập đường kính và bước thép lớp trên.','Enter the top bar diameter and spacing.'],
 NOT_TENSION_CONTROLLED:['Tiết diện không khống chế kéo (εt < εy + 0.003), vi phạm ACI 318-19 §7.3.3.1. Giảm thép hoặc tăng chiều dày sàn.','The section is not tension-controlled (εt < εy + 0.003), contrary to ACI 318-19 §7.3.3.1. Reduce the steel or thicken the slab.'],
 NEGATIVE_SECTION:['Không tính được sức kháng uốn âm với số liệu này.','Negative flexural strength is unavailable for these inputs.'],
 DEFLECTION_INPUT:['Kiểm tra giới hạn võng, hệ số ξ và tỷ lệ hoạt tải dài hạn.','Check the deflection limits, ξ and the sustained live-load share.'],
 TEMP_BAR:['Nhập đường kính và bước thép phân bố.','Enter the distribution bar diameter and spacing.'],
 NO_CONCENTRATED:['Không có tải tập trung khi sử dụng.','No concentrated load in service.'],
 CONCENTRATED_INPUT:['Nhập P, kích thước diện truyền tải b2, b3 và chiều dày lớp láng cứng.','Enter P, the loaded area b2, b3 and the rigid topping thickness.'],
 CONCENTRATED_STRENGTH:['Cần sức kháng S1, S3, S4 và độ cứng của sàn để kiểm tra tải tập trung.','The strengths S1, S3, S4 and the slab stiffness are needed for the concentrated load.'],
 WEAK_AXIS_INPUT:['Kiểm tra thép phân bố và vị trí của nó. Thép phải nằm trong lớp bê tông trên đỉnh sóng.','Check the distribution bars and their level. The bars must lie in the concrete above the deck.'],
 COVER:['Nhập lớp bê tông bảo vệ.','Enter the concrete cover.'],
}
const CONDITIONS={
 STUD_MATERIAL:['Dùng đinh hàn có mũ theo AWS D1.1 Type B. Cấp đang chọn là cấp bu lông.','Use AWS D1.1 Type B headed studs. The selected grade is a bolt grade.'],
 STUD_DIAMETER:['Dùng đinh đường kính 19 hoặc 22 mm. Phụ lục 4 của SDI C-2017 chỉ áp dụng cho hai cỡ này.','Use 19 or 22 mm studs. SDI C-2017 Appendix 4 covers these two sizes only.'],
 MECHANICS_S11:['Đơn vị thẩm tra chấp thuận sức kháng uốn có đinh S11, do vật liệu hoặc chiều dày bê tông nằm ngoài giới hạn của SDI C-2017.','The reviewer accepts the S11 strength with studs, because the materials or the concrete thickness are outside the SDI C-2017 limits.'],
 EMBOSSMENT_ASSUMED:['Đối chiếu gân dập với bản vẽ tôn của nhà cung cấp. Giá trị nhập sẵn là giả thiết ở mức tối thiểu của Bảng A2-1, vì nhà cung cấp không công bố kích thước gân.','Check the embossments against the supplier deck drawing. The preset is an assumption at the Table A2-1 minimum, because suppliers do not publish embossment dimensions.'],
 MECHANICS_S1:['Đơn vị thẩm tra chấp thuận sức kháng uốn dương S1 tính theo sức bền vật liệu, do thông số nằm ngoài giới hạn công thức của SDI C-2017.','The reviewer accepts the positive flexural strength S1 from strength of materials, because the data is outside the SDI C-2017 formula limits.'],
 MECHANICS_S4:["Đơn vị thẩm tra chấp thuận vật liệu dưới mức tối thiểu của SDI C-2017 (f'c 21 MPa, Fy 230 MPa) trong kiểm tra cắt S4.","The reviewer accepts materials below the SDI C-2017 minimum (f'c 21 MPa, Fy 230 MPa) in the shear check S4."],
 BOND_STRESS:['Chứng minh liên kết giữa tôn và bê tông chịu được ứng suất trượt τ ghi ở mục S1 bằng thí nghiệm hoặc hồ sơ nhà cung cấp. Tính theo sức bền vật liệu coi hai lớp không trượt.','Show by test or supplier documents that the deck-to-concrete bond carries the shear stress τ given in check S1. The strength-of-materials calculation assumes no slip.'],
 RATIONAL_DECK:['Đơn vị thẩm tra chấp thuận sức kháng tôn tính theo AISI S100 §A1.2(c), do tôn ngoài Bảng B4.1-1.','The reviewer accepts deck strengths per AISI S100 §A1.2(c), because the deck is outside Table B4.1-1.'],
 WEB_STRIP:['Đơn vị thẩm tra chấp thuận sức kháng ép bụng tính theo sức bền vật liệu, do ngoài Bảng G5-5.','The reviewer accepts the web crippling strength from strength of materials, because it is outside Table G5-5.'],
 ENTERED_STRENGTH:['Kèm tài liệu nguồn của sức kháng tôn do kỹ sư nhập thay cho giá trị tự tính.','Attach the source of the deck strengths entered in place of the calculated values.'],
 K_MINIMUM:['Bổ sung kích thước gân dập (hoặc K của nhà sản xuất). Hiện S1 dùng K nhỏ nhất mà Phụ lục 2 của SDI C-2017 cho với tôn này, chỉ đúng khi gân dập đạt giới hạn của Phụ lục 2 (ph từ 0.89 đến 2.67 mm và ps theo Bảng A2-1).','Provide the embossment dimensions (or the manufacturer K). S1 now uses the smallest K that SDI C-2017 Appendix 2 gives for this deck. It holds only if the embossments meet the Appendix 2 limits (ph 0.89 to 2.67 mm and ps per Table A2-1).'],
 K_CERT:['Xác nhận hệ số K và kiểu, chiều cao gân dập (SDI C-2017 Phụ lục 2) bằng hồ sơ nhà sản xuất và ghi nguồn.','Confirm K and the embossment type and height (SDI C-2017 Appendix 2) with manufacturer documents and record the source.'],
 PROFILE_MATCH:['Xác nhận gân dập, hình dạng và chiều dày tôn trùng với hồ sơ.','Confirm that embossments, shape and thickness match the documents.'],
 TEST_REPORT:['Xác nhận báo cáo thí nghiệm liên kết trượt và ghi nguồn.','Confirm the shear-bond test report and record the source.'],
 TEST_MATERIAL:['Xác nhận vật liệu trùng với thí nghiệm.','Confirm that the materials match the test.'],
 TEST_SPAN:['Xác nhận nhịp cắt và cách đặt tải trùng với thí nghiệm.','Confirm that shear span and loading match the test.'],
 TEST_ANCHORAGE:['Xác nhận neo đầu tôn trùng với thí nghiệm.','Confirm that end anchorage matches the test.'],
 SHEAR_AREA:['Xác nhận diện tích cắt Ac tự nhập theo Hình 2-1 của SDI C-2017.','Confirm the entered shear area Ac against SDI C-2017 Figure 2-1.'],
 DECK_ELONGATION:['Xác nhận độ giãn dài của thép tôn trên 50 mm bằng chứng chỉ vật liệu (SDI C-2017 §2.1.C.2). Hiện đang tính với giả thiết ≥ 10%.','Confirm the deck steel elongation over 50 mm from the mill certificate (SDI C-2017 §2.1.C.2). The calculation currently assumes ≥ 10%.'],
}
/** Assumptions of the calculation that the drawings must state. */
const BASIS={
 CONCENTRATED_SINGLE:['Tải tập trung khi sử dụng không vượt giá trị P trên diện b2 × b3 đã nhập, không tác dụng cùng hoạt tải phân bố. Các tải đặt cách nhau đủ xa để bề rộng hữu hiệu không chồng lên nhau.','The concentrated service load does not exceed the entered P on the area b2 × b3 and does not act together with the uniform live load. Loads are far enough apart that their effective widths do not overlap.'],
 DISTRIBUTION_LEVEL:['Thép phân bố chạy vuông góc sóng tôn, đặt đúng khoảng cách d từ mặt sàn ghi ở mục S14.','The distribution bars run perpendicular to the ribs at the depth d from the slab surface given in check S14.'],
 BOND_FROM_K:['S2 suy từ hệ số K của Phụ lục 2 SDI C-2017, không phải từ thí nghiệm. Khi có Vt thí nghiệm, chọn phương pháp Phụ lục 3.','S2 is derived from the K factor of SDI C-2017 Appendix 2, not from a test. With a tested Vt, select the Appendix 3 method.'],
 STUD_LAYOUT:['Đinh hàn trong đáy sóng, trên mọi dầm đỡ, đúng bước và số lượng đã nhập. Tại mí nối đầu tôn, mỗi bên có đủ số đinh này (SDI C-2017 §A4.3). Đường kính đinh ≤ 2.5 lần chiều dày cánh dầm (AISC 360 §I8.1).','Studs are welded in the valleys on every supporting beam at the entered spacing and number. At butted deck ends each side has this full number (SDI C-2017 §A4.3). Stud diameter ≤ 2.5 times the beam flange thickness (AISC 360 §I8.1).'],
 PROFILE_DRAWING:['Kích thước cánh, bụng, gân dọc và chiều dày thép nền đúng tấm tôn cán thực tế của nhà cung cấp. Bản vẽ trong thư viện là mô hình tính, có kích thước giả định.','Flat widths, webs, longitudinal stiffeners and base thickness agree with the roll-formed sheet of the supplier. The library drawing is a calculation model with assumed dimensions.'],
 SHORE_DESIGN:['Hàng chống và nền đỡ là gối cứng, đặt đúng vị trí và bề rộng đã nhập, thiết kế riêng cho phản lực Ru trong bảng hàng chống.','Shore lines and their footing act as rigid supports at the entered position and width, and are designed separately for the reactions Ru of the shore table.'],
 SHORE_REMOVAL:["Chỉ tháo cột chống khi bê tông đạt ít nhất 75% f'c (SDI C-2017 §3.1.A). Khi đó chỉ có trọng lượng sàn và hoạt tải thi công như lúc đổ bê tông.","Shores are removed only when the concrete reaches at least 75% of f'c (SDI C-2017 §3.1.A). At that time only the slab weight and the wet-concrete live load act."],
 FASTENED:['Ép bụng tính theo trường hợp tôn có liên kết vào gối, bước liên kết ≤ 460 mm (AISI Bảng G5-5).','Web crippling uses the fastened case, with support fasteners at ≤ 460 mm (AISI Table G5-5).'],
 UNFASTENED:['Ép bụng tính theo trường hợp tôn không liên kết vào gối (AISI Bảng G5-5).','Web crippling uses the unfastened case (AISI Table G5-5).'],
 SUPPORT_ATTACHMENT:['Liên kết tôn vào gối với bước trung bình ≤ 400 mm và lớn nhất ≤ 460 mm (SDI C-2017 §3.1.B).','Attach the deck to the supports at ≤ 400 mm average and ≤ 460 mm maximum spacing (SDI C-2017 §3.1.B).'],
 FC_SPECIFIED:["Bê tông có f'c mẫu trụ không nhỏ hơn giá trị dùng trong bản tính.","The specified cylinder f'c is not less than the value used in this calculation."],
 EMBOSSMENT_DRAWING:['Gân dập đúng kích thước đã nhập và chiều cao thực tế ≥ 90% chiều cao thiết kế (SDI C-2017 Phụ lục 2).','Embossments follow the entered dimensions, with a measured height ≥ 90% of the design height (SDI C-2017 Appendix 2).'],
 BAR_CONTINUITY:['Thép lớp trên chạy liên tục suốt chiều dài sàn, nối chồng không nhỏ hơn chiều dài nối tính ở mục S3.','The top bars run continuously over the full slab length, lapped by at least the length calculated in check S3.'],
}
const EXCLUSIONS={
 LINE_LOADS:['Tải đường, tải di động và nhóm tải tập trung có vùng phân bố chồng nhau.','Line loads, moving loads and groups of concentrated loads with overlapping effective widths.'],
 DIAPHRAGM:['Khả năng làm việc như vách cứng ngang.','Diaphragm action.'],
 POUR_SEQUENCE:['Trình tự đổ bê tông, tích tụ bê tông khi võng và liên kết tôn chịu gió bốc.','Pour sequence, ponding and deck fastening against uplift.'],
 FIRE_VIBRATION:['Chịu lửa, rung động và bề rộng vết nứt.','Fire resistance, vibration and crack width.'],
}
const WARNINGS={
 CONSTRUCTION_LOAD_LOW:['Hoạt tải thi công nhập vào nhỏ hơn mức tối thiểu của SDI (0.96 kN/m² khi đổ bê tông, 2.40 kN/m² trên tôn trần, tải tập trung 2.19 kN trên 1 m bề rộng).','The construction live load entered is below the SDI minimum (0.96 kN/m² with wet concrete, 2.40 kN/m² on bare deck, 2.19 kN per metre width concentrated load).'],
 FACTOR_LOW:['Có hệ số tải trọng nhỏ hơn giá trị tiêu chuẩn.','At least one load factor is below the standard value.'],
}
export const DECK_LRFD_NOTE_VI='Nội lực tính toán Mu, Vu từ tổ hợp có hệ số được so với sức kháng thiết kế φMn, φVn. φ là hệ số giảm sức kháng, thay đổi theo trạng thái giới hạn, không phải hệ số tải trọng. Độ võng dùng tải tiêu chuẩn không nhân hệ số.'
const lookup=table=>(locale,code)=>pick(table[code],locale)||code
export const completeCheckLabel=lookup(CHECKS)
export const completeStatusLabel=lookup(STATUS)
export const completeReason=lookup(REASONS)
export const completeCondition=lookup(CONDITIONS)
export const completeBasis=lookup(BASIS)
export const completeExclusion=lookup(EXCLUSIONS)
export const completeWarning=lookup(WARNINGS)
export const REPORT_TEXT_TABLES={CHECKS,STATUS,REASONS,CONDITIONS,BASIS,EXCLUSIONS,WARNINGS}
