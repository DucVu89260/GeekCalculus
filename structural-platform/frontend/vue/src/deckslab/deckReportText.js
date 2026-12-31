/** Bilingual wording for the complete D/C table and the calculation report. */
const pick=(entry,locale)=>entry?entry[locale==='vi'?0:1]:''
const CHECKS={
 C1:['Uốn dương của tôn','Deck positive flexure'],C2:['Uốn âm của tôn tại gối','Deck negative flexure at supports'],
 C3:['Lực cắt bụng tôn','Deck web shear'],C4:['Ép bụng tại gối biên','Web crippling, end support'],
 C5:['Ép bụng tại gối giữa','Web crippling, interior support'],C6:['Tương tác uốn và cắt','Bending and shear interaction'],
 C7:['Tương tác uốn và ép bụng','Bending and web crippling interaction'],C8:['Độ võng khi đổ bê tông','Deflection under wet concrete'],
 S1:['Uốn dương tiết diện liên hợp','Composite positive flexure'],S2:['Liên kết trượt dọc (thí nghiệm)','Tested longitudinal shear bond'],
 S3:['Uốn âm tại gối giữa','Negative flexure at interior supports'],S4:['Cắt một phương của sàn','Slab one-way shear'],
 S5:['Độ võng do hoạt tải','Live-load deflection'],S6:['Độ võng tổng có xét dài hạn','Total deflection including creep'],
 S7:['Cốt thép co ngót và nhiệt độ','Shrinkage and temperature steel'],S8:['Cốt thép lớp trên: tối thiểu và bước thép','Top steel: minimum area and spacing'],
 S9:['Chiều dày bê tông trên sóng và lớp bảo vệ','Concrete topping and cover'],
}
const STATUS={
 OK:['Đạt','OK'],OK_CONDITIONAL:['Đạt, còn chờ hồ sơ','OK, documents pending'],NG:['Không đạt','Not OK'],
 INPUT_REQUIRED:['Thiếu số liệu','Input required'],REVIEW_REQUIRED:['Ngoài phạm vi công thức','Outside the formula limits'],
 NOT_APPLICABLE:['Không áp dụng','Not applicable'],INCOMPLETE:['Chưa đủ kiểm tra','Incomplete'],
}
const REASONS={
 SHORED:['Sàn có chống tạm khi thi công nên bản tính này không kiểm tra tôn làm việc độc lập.','Construction is shored, so the unshored deck checks do not apply.'],
 NO_ANALYSIS:['Chưa có nội lực hợp lệ. Kiểm tra hình học, nhịp và tải trọng.','No valid analysis. Check geometry, spans and loads.'],
 EWM_FAILED:['Không tính được tiết diện hữu hiệu của tôn.','The deck effective section could not be calculated.'],
 SIMPLE_SPAN:['Sơ đồ một nhịp, không có gối giữa.','Single span, no interior support.'],
 SHEAR_INPUT:['Số liệu để tính sức kháng cắt không hợp lệ.','Shear strength input is invalid.'],
 RADIUS:['Nhập bán kính uốn trong R của tôn.','Enter the inside bend radius R of the deck.'],
 G5_LIMITS:['Ngoài phạm vi Bảng G5-5: h/t ≤ 200, N/t ≤ 210, N/h ≤ 3, 45° ≤ θ ≤ 90°, N ≥ 19 mm hoặc giới hạn R/t.','Outside Table G5-5: h/t ≤ 200, N/t ≤ 210, N/h ≤ 3, 45° ≤ θ ≤ 90°, N ≥ 19 mm or the R/t limit.'],
 COMPONENT_STRENGTH:['Thiếu sức kháng thành phần để tính tương tác.','A component strength needed for the interaction is missing.'],
 FC:["Nhập f'c của bê tông.","Enter the concrete f'c."],
 FC_BELOW_SDI:["f'c nhỏ hơn mức tối thiểu 21 MPa của SDI C-2017.","f'c is below the SDI C-2017 minimum of 21 MPa."],
 FY_BELOW_SDI:['Fy của tôn nhỏ hơn mức tối thiểu 230 MPa của SDI C-2017 §2.1.C.','The deck Fy is below the 230 MPa minimum of SDI C-2017 §2.1.C.'],
 APP2_LIMITS:['Ngoài phạm vi Phụ lục 2 của SDI C-2017: góc bụng 55° đến 90°, chiều cao sóng ≤ 76 mm. D/C chỉ để tham khảo, cần kết quả thí nghiệm theo Phụ lục 3.','Outside SDI C-2017 Appendix 2: web angle 55° to 90°, deck depth ≤ 76 mm. The D/C is for information only, use test results with Appendix 3.'],
 TOPPING:['Bê tông trên đỉnh sóng phải ≥ 50 mm.','Concrete above the deck must be ≥ 50 mm.'],
 OVER_REINFORCED_YIELDS:['Tiết diện quá nhiều thép nhưng một phần tôn đã chảy, ngoài điều kiện của pt. A3-6a. D/C tính theo tương thích biến dạng, chỉ để tham khảo. Tăng chiều dày sàn, tăng f\'c hoặc giảm chiều dày tôn.','Over-reinforced section with part of the deck yielding, outside Eq. A3-6a. The D/C follows strain compatibility, for information only. Use a thicker slab, a higher f\'c or a thinner deck.'],
 B4_LIMITS:['Tôn ngoài giới hạn Bảng B4.1-1 của AISI S100: w/t ≤ 500, h/t < 200, R/t ≤ 10, Fy < 552 MPa.','The deck is outside AISI S100 Table B4.1-1: w/t ≤ 500, h/t < 200, R/t ≤ 10, Fy < 552 MPa.'],
 EMBOSSMENT_INPUT:['Nhập đủ kiểu, chiều cao, chiều dài và bước gân dập theo bản vẽ tôn.','Enter the embossment type, height, lengths and spacing from the deck drawing.'],
 EMBOSSMENT_HEIGHT:['Chiều cao gân dập phải từ 0.89 đến 2.67 mm (SDI C-2017 Phụ lục 2). D/C chỉ để tham khảo, cần kết quả thí nghiệm theo Phụ lục 3.','The embossment height must be 0.89 to 2.67 mm (SDI C-2017 Appendix 2). The D/C is for information only, use test results with Appendix 3.'],
 EMBOSSMENT_FACTOR:['Hệ số gân dập ps nhỏ hơn mức tối thiểu của Bảng A2-1. D/C chỉ để tham khảo, cần kết quả thí nghiệm theo Phụ lục 3.','The embossment factor ps is below the Table A2-1 minimum. The D/C is for information only, use test results with Appendix 3.'],
 STIFFNESS_INPUT:['Không tính được độ cứng tiết diện liên hợp. Kiểm tra hình học sàn và vật liệu.','The composite stiffness could not be calculated. Check the slab geometry and materials.'],
 K:['Nhập kích thước gân dập để tính K theo Phụ lục 2, hoặc nhập K của nhà sản xuất.','Enter the embossment dimensions to calculate K per Appendix 2, or enter the manufacturer K.'],
 BOND_BY_K:['Đang dùng phương pháp Phụ lục 2 (hệ số K), không cộng thêm kiểm tra Phụ lục 3.','The Appendix 2 (K factor) method is used, so Appendix 3 is not checked.'],
 VT:['Nhập Vt từ báo cáo thí nghiệm.','Enter Vt from the test report.'],
 TOP_BAR:['Nhập đường kính và bước thép lớp trên.','Enter the top bar diameter and spacing.'],
 NOT_TENSION_CONTROLLED:['Tiết diện không khống chế kéo (εt < εy + 0.003), vi phạm ACI 318-19 §7.3.3.1. Giảm thép hoặc tăng chiều dày sàn.','The section is not tension-controlled (εt < εy + 0.003), contrary to ACI 318-19 §7.3.3.1. Reduce the steel or thicken the slab.'],
 NEGATIVE_SECTION:['Không tính được sức kháng uốn âm với số liệu này.','Negative flexural strength is unavailable for these inputs.'],
 DEFLECTION_INPUT:['Kiểm tra giới hạn võng, hệ số ξ và tỷ lệ hoạt tải dài hạn.','Check the deflection limits, ξ and the sustained live-load share.'],
 TEMP_BAR:['Nhập đường kính và bước thép phân bố.','Enter the distribution bar diameter and spacing.'],
 COVER:['Nhập lớp bê tông bảo vệ.','Enter the concrete cover.'],
}
const CONDITIONS={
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
 FASTENED:['Ép bụng tính theo trường hợp tôn có liên kết vào gối, bước liên kết ≤ 460 mm (AISI Bảng G5-5).','Web crippling uses the fastened case, with support fasteners at ≤ 460 mm (AISI Table G5-5).'],
 UNFASTENED:['Ép bụng tính theo trường hợp tôn không liên kết vào gối (AISI Bảng G5-5).','Web crippling uses the unfastened case (AISI Table G5-5).'],
 SUPPORT_ATTACHMENT:['Liên kết tôn vào gối với bước trung bình ≤ 400 mm và lớn nhất ≤ 460 mm (SDI C-2017 §3.1.B).','Attach the deck to the supports at ≤ 400 mm average and ≤ 460 mm maximum spacing (SDI C-2017 §3.1.B).'],
 FC_SPECIFIED:["Bê tông có f'c mẫu trụ không nhỏ hơn giá trị dùng trong bản tính.","The specified cylinder f'c is not less than the value used in this calculation."],
 EMBOSSMENT_DRAWING:['Gân dập đúng kích thước đã nhập và chiều cao thực tế ≥ 90% chiều cao thiết kế (SDI C-2017 Phụ lục 2).','Embossments follow the entered dimensions, with a measured height ≥ 90% of the design height (SDI C-2017 Appendix 2).'],
 BAR_CONTINUITY:['Thép lớp trên chạy liên tục suốt chiều dài sàn, nối chồng không nhỏ hơn chiều dài nối tính ở mục S3.','The top bars run continuously over the full slab length, lapped by at least the length calculated in check S3.'],
}
const EXCLUSIONS={
 CONCENTRATED:['Tải tập trung và tải đường trên sàn ở giai đoạn sử dụng. Tải tập trung khi thi công có kiểm tra (tổ hợp C-POINT).','Concentrated and line loads on the slab in service. The concentrated construction load is checked (combination C-POINT).'],
 DIAPHRAGM:['Khả năng làm việc như vách cứng ngang.','Diaphragm action.'],
 PUNCHING:['Chọc thủng.','Punching shear.'],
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
