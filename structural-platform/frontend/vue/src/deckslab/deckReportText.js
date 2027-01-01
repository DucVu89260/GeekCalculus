/** Bilingual wording for the complete D/C table and the calculation report. */
const pick=(entry,locale)=>entry?entry[locale==='vi'?0:1]:''
const CHECKS={
 C1:['Uốn dương của tôn','Deck positive flexure'],C2:['Uốn âm của tôn tại gối','Deck negative flexure at supports'],
 C3:['Lực cắt bụng tôn','Deck web shear'],C4:['Ép bụng tại gối biên','Web crippling, end support'],
 C5:['Ép bụng tại gối giữa','Web crippling, interior support'],C6:['Tương tác uốn và cắt','Bending and shear interaction'],
 C7:['Tương tác uốn và ép bụng','Bending and web crippling interaction'],C8:['Độ võng khi đổ bê tông','Deflection under wet concrete'],
 C9:['Bước liên kết tôn vào gối','Deck fastener spacing at supports'],
 S1:['Uốn dương tiết diện liên hợp','Composite positive flexure'],S2:['Liên kết trượt dọc giữa tôn và bê tông','Longitudinal shear bond'],
 S3:['Uốn âm tại gối giữa','Negative flexure at interior supports'],S4:['Cắt một phương của sàn','Slab one-way shear'],
 S5:['Độ võng do hoạt tải','Live-load deflection'],S6:['Độ võng tổng có xét dài hạn','Total deflection including creep'],
 S7:['Cốt thép co ngót và nhiệt độ','Shrinkage and temperature steel'],S8:['Cốt thép lớp trên: tối thiểu và bước thép','Top steel: minimum area and spacing'],
 S9:['Chiều dày bê tông trên sóng, lớp bảo vệ và chỗ đặt thép','Concrete topping, cover and room for the bars'],
 S10:['Sàn liên hợp khi tháo cột chống','Composite slab when the shores are removed'],
 S11:['Uốn dương có kể đinh chống cắt','Positive flexure with shear studs'],S12:['Cấu tạo đinh chống cắt','Shear stud detailing'],
 S13:['Tải tập trung: uốn, cắt và độ võng','Concentrated load: flexure, shear and deflection'],
 S14:['Tải tập trung: uốn ngang sóng của lớp bê tông trên tôn','Concentrated load: weak-axis bending of the topping'],
 S15:['Chọc thủng','Punching shear'],
}
const STATUS={
 OK:['Đạt','OK'],NG:['Không đạt','Not OK'],
 OK_LOW_FACTORS:['Đạt theo hệ số tải tự nhập, thấp hơn LRFD','OK with the entered load factors, below LRFD'],
 PROVISION:['Đủ cường độ, chưa đúng quy chuẩn','Strength OK, code provision not met'],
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
 SHEAR_BELOW_SDI:["Vật liệu dưới mức tối thiểu của SDI C-2017 (f'c 21 MPa, Fy 230 MPa). Công thức cắt của SDI được dùng với giá trị thực tế.","Materials are below the SDI C-2017 minimum (f'c 21 MPa, Fy 230 MPa). The SDI shear equations are used with the actual values."],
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
 STUD_NO_ROOM:['Đinh cao quá mặt sàn hoặc không nhô khỏi sóng tôn. D/C = 99 chỉ dùng để đánh dấu không đạt. Chọn lại chiều cao đinh hoặc chiều dày sàn.','The stud reaches the slab surface or does not rise above the deck. D/C = 99 only marks the check as not OK. Change the stud height or the slab depth.'],
 NOT_TENSION_CONTROLLED_NG:['Thiếu cường độ, đồng thời εt < εy + 0.003 nên chưa đúng ACI 318-19 §7.3.3.1. Thêm thép không giải quyết được, cần tăng chiều dày sàn, tăng cấp bê tông hoặc giảm tải.','The strength is insufficient and εt < εy + 0.003, so ACI 318-19 §7.3.3.1 is not met either. More steel does not solve this. Thicken the slab, use stronger concrete or reduce the load.'],
 NOT_TENSION_CONTROLLED:['Ghi chú: cốt thép nhiều so với bê tông nên εt < εy + 0.003, chưa đúng quy định phá hoại dẻo của ACI 318-19 §7.3.3.1. D/C là tỷ số cường độ, đã dùng φ giảm theo Bảng 21.2.2. Để đúng quy chuẩn: giảm thép, tăng chiều dày sàn hoặc tăng cấp bê tông.','Note: the steel is heavy for the concrete, so εt < εy + 0.003 and the ductility provision of ACI 318-19 §7.3.3.1 is not met. The D/C is a strength ratio with φ reduced per Table 21.2.2. To comply, reduce the steel, thicken the slab or use stronger concrete.'],
 NEGATIVE_SECTION:['Không tính được sức kháng uốn âm với số liệu này.','Negative flexural strength is unavailable for these inputs.'],
 DEFLECTION_INPUT:['Kiểm tra giới hạn võng, hệ số ξ và tỷ lệ hoạt tải dài hạn.','Check the deflection limits, ξ and the sustained live-load share.'],
 TEMP_BAR:['Nhập đường kính và bước thép phân bố.','Enter the distribution bar diameter and spacing.'],
 NO_CONCENTRATED:['Không có tải tập trung khi sử dụng.','No concentrated load in service.'],
 CONCENTRATED_INPUT:['Nhập P, kích thước diện truyền tải b2, b3 và chiều dày lớp láng cứng.','Enter P, the loaded area b2, b3 and the rigid topping thickness.'],
 CONCENTRATED_STRENGTH:['Cần sức kháng S1, S3, S4 và độ cứng của sàn để kiểm tra tải tập trung.','The strengths S1, S3, S4 and the slab stiffness are needed for the concentrated load.'],
 WEAK_AXIS_INPUT:['Kiểm tra thép phân bố và vị trí của nó. Thép phải nằm trong lớp bê tông trên đỉnh sóng.','Check the distribution bars and their level. The bars must lie in the concrete above the deck.'],
 COVER:['Nhập lớp bê tông bảo vệ và đường kính thép.','Enter the concrete cover and the bar diameters.'],
 FASTENER_SPACING:['Nhập bước liên kết tôn vào gối.','Enter the deck fastener spacing at supports.'],
 EARLY_INPUT:['Thiếu số liệu của S1, S3 hoặc S4 nên chưa kết luận được khi tháo cột chống.','Input for S1, S3 or S4 is missing, so the shore removal stage cannot be concluded.'],
 EARLY_REDUCED_PHI:["Đủ cường độ khi tháo cột chống. Bê tông mới đạt 75% f'c nên thép trên có εt < εy + 0.003, vì vậy φ đã giảm theo ACI 318-19 Bảng 21.2.2. Điều kiện phá hoại dẻo §7.3.3.1 được kiểm tra ở S3 với f'c thiết kế.","Strength is sufficient when the shores are removed. At 75% of f'c the top steel has εt < εy + 0.003, so φ is reduced per ACI 318-19 Table 21.2.2. The tension-controlled provision §7.3.3.1 is checked in S3 with the specified f'c."],
 TEMP_SPACING_ADVICE:['Khuyến nghị: bước thép phân bố nên ≤ min(5hc, 450 mm) để hạn chế nứt. SDI C-2017 §2.4.B.15 chỉ quy định diện tích thép.','Advice: keep the distribution bar spacing ≤ min(5hc, 450 mm) to limit cracking. SDI C-2017 §2.4.B.15 only sets the steel area.'],
}
/** Why a limit state has no strength among the properties of the deck sheet (Section 02.2, report). Keys are inventory row ids. */
const SECTION_NOTES={
 distortional:['Không áp dụng cho tôn sàn (tole deck). AISI S100 Chương F4 xét cánh chịu nén có một mép tự do với gân mép, như xà gồ C hoặc Z: cánh và gân mép cùng xoay quanh góc nối với bụng. Cánh tôn sàn được bụng giữ ở cả hai bên, không có mép tự do để xoay. Mất ổn định cục bộ của cánh vẫn được tính bằng bề rộng hữu hiệu trong C1 và C2.','Not applicable to floor deck. AISI S100 Chapter F4 covers compression flanges with one free edge and an edge stiffener, such as C and Z purlins: flange and stiffener rotate together about the corner with the web. A deck flange is held by a web on both sides and has no free edge to rotate. Local buckling of the flange is still included through the effective width in C1 and C2.'],
 webCrippling:['Có áp dụng, được tính theo từng gối ở C4 (gối biên) và C5 (gối giữa). Sức kháng ép bụng phụ thuộc bề rộng gối, loại gối và liên kết tôn vào gối, nên không có một giá trị chung cho tiết diện tôn.','Applicable, calculated per support in C4 (end) and C5 (interior). The web crippling strength depends on the bearing width, the support type and the fastening, so the deck section has no single value.'],
 bond:['Có áp dụng cho sàn liên hợp, được tính ở S1 và S2. Liên kết trượt là tính chất của tôn và bê tông làm việc cùng nhau, không phải của riêng tấm tôn. Khi thi công, tôn chịu lực một mình nên chưa có liên kết này.','Applicable to the composite slab, calculated in S1 and S2. Shear bond belongs to deck and concrete acting together, not to the deck sheet alone. During construction the deck carries the load by itself, so this bond does not exist yet.'],
}
/** Assumptions about data that is not confirmed. */
const CONDITIONS={
 STUD_MATERIAL:['Đinh là loại hàn có mũ AWS D1.1 Type B, có Fu không nhỏ hơn cấp đã chọn.','Studs are AWS D1.1 Type B headed studs with Fu not below the selected grade.'],
 STUD_DIAMETER:['Công thức Phụ lục 4 của SDI C-2017 (đinh 19 và 22 mm) được dùng cho đường kính đinh đã nhập.','The SDI C-2017 Appendix 4 equations (19 and 22 mm studs) are used for the entered stud diameter.'],
 MECHANICS_S11:['Sức kháng uốn có đinh S11 dùng vật liệu hoặc chiều dày bê tông ngoài giới hạn của SDI C-2017.','The S11 strength with studs uses materials or a concrete thickness outside the SDI C-2017 limits.'],
 EMBOSSMENT_ASSUMED:['Kích thước gân dập nhập vào là giả thiết, chưa đối chiếu bản vẽ nhà cung cấp. Tôn sử dụng phải có gân đúng kích thước này, chiều cao thực tế ≥ 90% (SDI C-2017 Phụ lục 2).','The entered embossment dimensions are assumed and not yet checked against the supplier drawing. The deck used must have these embossments, with a measured height ≥ 90% (SDI C-2017 Appendix 2).'],
 MECHANICS_S1:['Sức kháng uốn dương S1 tính theo sức bền vật liệu: tiết diện nứt quy đổi, ứng suất đàn hồi trong tôn và bê tông.','The positive flexural strength S1 follows from strength of materials: cracked transformed section, elastic stresses in deck and concrete.'],
 MECHANICS_S4:["Công thức cắt của SDI C-2017 được dùng với f'c hoặc Fy thực tế, dù thấp hơn mức tối thiểu 21 MPa và 230 MPa.","The SDI C-2017 shear equations are used with the actual f'c or Fy, although below the 21 MPa and 230 MPa minimum."],
 BOND_STRESS:['Tôn và bê tông làm việc cùng nhau, gân dập truyền được ứng suất trượt τ ghi ở mục S1. Hệ số K đã giảm sức kháng theo liên kết này.','Deck and concrete act together and the embossments carry the shear stress τ given in check S1. The factor K reduces the strength for this bond.'],
 RATIONAL_DECK:['Sức kháng tôn tính theo AISI S100 §A1.2(c) với φ = 0.80, do tôn ngoài Bảng B4.1-1.','Deck strengths follow AISI S100 §A1.2(c) with φ = 0.80, because the deck is outside Table B4.1-1.'],
 WEB_STRIP:['Sức kháng ép bụng tính theo sức bền vật liệu, do ngoài Bảng G5-5.','The web crippling strength follows from strength of materials, because it is outside Table G5-5.'],
 ENTERED_STRENGTH:['Sức kháng tôn lấy theo giá trị kỹ sư nhập thay cho giá trị tự tính.','Deck strengths are the values entered by the engineer in place of the calculated ones.'],
 K_MINIMUM:['S1 dùng K nhỏ nhất mà Phụ lục 2 của SDI C-2017 cho với tôn này, với gân dập cao từ 0.89 đến 2.67 mm và ps theo Bảng A2-1.','S1 uses the smallest K that SDI C-2017 Appendix 2 gives for this deck, for embossments 0.89 to 2.67 mm high with ps per Table A2-1.'],
 K_CERT:['Hệ số K lấy theo giá trị kỹ sư nhập.','K is the value entered by the engineer.'],
 PROFILE_MATCH:['Gân dập, hình dạng và chiều dày tôn trùng với loại tôn của số liệu đã nhập.','Embossments, shape and thickness match the deck of the entered data.'],
 TEST_REPORT:['Vt lấy theo giá trị kỹ sư nhập.','Vt is the value entered by the engineer.'],
 TEST_MATERIAL:['Vật liệu trùng với mẫu thí nghiệm Vt.','Materials match the Vt test specimens.'],
 TEST_SPAN:['Nhịp cắt và cách đặt tải trùng với thí nghiệm Vt.','Shear span and loading match the Vt test.'],
 TEST_ANCHORAGE:['Neo đầu tôn trùng với thí nghiệm Vt.','End anchorage matches the Vt test.'],
 SHEAR_AREA:['Diện tích cắt Ac lấy theo giá trị kỹ sư nhập.','The shear area Ac is the value entered by the engineer.'],
 DECK_ELONGATION:['Thép tôn có độ giãn dài trên 50 mm ≥ 10% (SDI C-2017 §2.1.C.2).','The deck steel has an elongation over 50 mm of at least 10% (SDI C-2017 §2.1.C.2).'],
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
 UNFASTENED:['Ép bụng lấy hệ số của trường hợp không liên kết (AISI Bảng G5-5), không kể đến liên kết tôn vào gối.','Web crippling uses the unfastened coefficients (AISI Table G5-5) and does not rely on the deck fastening.'],
 END_BEARING_HALF:['Tại gối biên, chiều dài tựa lấy bằng nửa bề rộng cánh dầm. Đây là giả thiết của người thiết kế cho trường hợp hai tấm tôn nối đầu nhau trên một dầm, không phải giá trị do tiêu chuẩn ấn định. Bản vẽ phải bảo đảm mỗi tấm tựa không ít hơn giá trị này.','At end supports the bearing length is half the beam flange width. This is a design assumption for two deck sheets butted over one beam, not a value set by the standard. The drawings must give each sheet at least this bearing.'],
 END_BEARING_ENTERED:['Tại gối biên, chiều dài tôn tựa lên dầm không nhỏ hơn giá trị đã nhập.','At end supports the deck bears on the beam over at least the entered length.'],
 SUPPORT_ATTACHMENT:['Liên kết tôn vào gối với bước không quá 400 mm (SDI C-2017 §3.1.B: trung bình ≤ 400 mm, lớn nhất ≤ 460 mm).','Attach the deck to the supports at a spacing of at most 400 mm (SDI C-2017 §3.1.B: average ≤ 400 mm, maximum ≤ 460 mm).'],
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
 CONFIRMATION_STALE:['Số liệu đã thay đổi sau khi xác nhận hồ sơ K, thí nghiệm hoặc gân dập. Cần đối chiếu lại hồ sơ.','Input changed after the K document, test report or embossments were confirmed. Check the documents again.'],
 FACTOR_LOW:['Có hệ số tải trọng nhỏ hơn giá trị tiêu chuẩn.','At least one load factor is below the standard value.'],
}
export const DECK_LRFD_NOTE_VI='Nội lực tính toán Mu, Vu từ tổ hợp có hệ số được so với sức kháng thiết kế φMn, φVn. φ là hệ số giảm sức kháng, thay đổi theo trạng thái giới hạn, không phải hệ số tải trọng. Độ võng dùng tải tiêu chuẩn không nhân hệ số.'
const lookup=table=>(locale,code)=>pick(table[code],locale)||code
export const completeCheckLabel=lookup(CHECKS)
export const completeStatusLabel=lookup(STATUS)
export const completeReason=lookup(REASONS)
export const completeCondition=lookup(CONDITIONS)
export const completeBasis=lookup(BASIS)
export const sectionNote=(locale,id)=>SECTION_NOTES[id]?pick(SECTION_NOTES[id],locale):''
export const completeExclusion=lookup(EXCLUSIONS)
export const completeWarning=lookup(WARNINGS)
const DETAILING={
 TOPPING:['Bê tông trên đỉnh sóng còn {c} mm, cần ≥ {d} mm (SDI C-2017 §2.4.B.6.a). Tăng chiều dày sàn hoặc dùng sóng thấp hơn.','Concrete above the deck is {c} mm, at least {d} mm is required (SDI C-2017 §2.4.B.6.a). Increase the slab depth or use a shallower deck.'],
 COVER:['Lớp bảo vệ thép là {c} mm, cần ≥ {d} mm (ACI 318-19 Bảng 20.5.1.3.1).','The bar cover is {c} mm, at least {d} mm is required (ACI 318-19 Table 20.5.1.3.1).'],
 BARS_FIT:['Lớp bảo vệ cộng các lớp thép cần {d} mm, bê tông trên đỉnh sóng chỉ có {c} mm. Giảm đường kính thép hoặc tăng chiều dày sàn.','Cover plus the bar layers need {d} mm, but only {c} mm of concrete lies above the deck. Use smaller bars or a thicker slab.'],
 STUD_PROJECTION:['Đinh cao {c} mm, cần ≥ {d} mm để nhô lên khỏi đỉnh sóng 38 mm (AISC 360 §I3.2c).','The stud is {c} mm high, at least {d} mm is required to rise 38 mm above the deck (AISC 360 §I3.2c).'],
 STUD_COVER:['Bê tông phủ trên đầu đinh còn {c} mm, cần ≥ {d} mm (AISC 360 §I3.2c). Dùng đinh thấp hơn hoặc tăng chiều dày sàn.','Concrete above the stud head is {c} mm, at least {d} mm is required (AISC 360 §I3.2c). Use a shorter stud or a thicker slab.'],
 STUD_SPACING:['Bước đinh thực tế theo đáy sóng là {d} mm, vượt quy định ≤ {c} mm của dự án.','The actual stud spacing in the valleys is {d} mm, above the project limit of {c} mm.'],
}
const short=x=>Number.isInteger(Math.round(x*10)/10)?String(Math.round(x)):x.toFixed(1)
export const detailingText=(locale,x)=>pick(DETAILING[x.id],locale).replace('{c}',short(x.capacity)).replace('{d}',short(x.demand))
/** Notes on the bearing length of C4, used by the input panel and the report. */
const END_BEARING_NOTES={
 STANDARD:['Tiêu chuẩn yêu cầu: chiều dài tựa xác định theo AISI S100 (SDI C-2017 §2.4.A.6) và N ≥ 19 mm (AISI §G5). Hai tiêu chuẩn này không ấn định nửa bề rộng cánh.','Required by the standards: bearing length per AISI S100 (SDI C-2017 §2.4.A.6) and N ≥ 19 mm (AISI §G5). Neither standard sets half the flange width.'],
 ASSUMED:['Giả thiết thiết kế: hai tấm tôn nối đầu nhau trên một dầm, mỗi tấm tựa nửa bề rộng cánh.','Design assumption: two deck sheets butt over one beam, each bearing on half the flange width.'],
 ENTERED:['Chiều dài tựa do kỹ sư nhập theo cấu tạo thực tế.','The engineer entered the bearing length from the actual detail.'],
 DRAWING:['Bản vẽ phải ghi chiều dài tựa tối thiểu của mỗi tấm tôn tại gối biên, không nhỏ hơn giá trị dùng trong tính toán.','The drawings must state the minimum bearing of each deck sheet at end supports, not less than the value used in the calculation.'],
 FULL:['Nếu một tấm tôn phủ hết bề rộng cánh ở dầm biên, chiều dài tựa thực tế lớn hơn và kết quả C4 thiên về an toàn. Khi đó có thể nhập bằng bề rộng cánh.','If one sheet covers the full flange of an edge beam, the actual bearing is longer and the C4 result is conservative. The flange width can then be entered.'],
 NARROW:['Cánh dầm hẹp hơn 38 mm thì nửa cánh nhỏ hơn 19 mm. Khi đó C4 tính theo sức bền vật liệu và D/C tăng rất mạnh.','With a beam flange narrower than 38 mm, half the flange is less than 19 mm. C4 then follows from strength of materials and the D/C rises sharply.'],
 SHORT:['Chiều dài tựa đang dùng nhỏ hơn 19 mm, không đạt mức tối thiểu của AISI §G5. Cần tăng chiều dài tựa hoặc dùng dầm có cánh rộng hơn.','The bearing length in use is less than 19 mm, below the minimum of AISI §G5. Increase the bearing or use a beam with a wider flange.'],
}
export const endBearingNotes=(locale,{lengthMm,entered})=>(entered?['STANDARD','ENTERED','DRAWING']:['STANDARD','ASSUMED','DRAWING','FULL','NARROW']).concat(lengthMm<19?['SHORT']:[])
 .map(id=>({id,text:pick(END_BEARING_NOTES[id],locale)}))
export const REPORT_TEXT_TABLES={CHECKS,STATUS,REASONS,CONDITIONS,SECTION_NOTES,BASIS,EXCLUSIONS,WARNINGS,END_BEARING_NOTES,DETAILING}
