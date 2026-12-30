// Shared Component UI adapter. No engineering equations are implemented here.
export const memberPanelMarkup = `<section class="dg25-panel" id="dg25-tapered-panel" aria-labelledby="elastic-member-title">
<h2 id="elastic-member-title">Member stability · Prismatic &amp; Nonprismatic I/H</h2>
<p class="dg25-warning"><strong>Calculation scope:</strong> finite-element elastic flexural buckling and coupled lateral-torsional buckling (LTB) for explicitly declared load cases; not P–M, imperfections or AISC nominal member strength. The result is <strong>ELASTIC_EIGENVALUE_ONLY / REVIEW_REQUIRED</strong>, never an automatic member PASS. Bracing and support conditions are idealized.</p>
<div id="elastic-eligibility" role="status"></div>
<fieldset id="elastic-current-fields"><legend>Current member</legend>
<h4>Equal-flange I/H geometry (mm)</h4>
<div class="dg25-flex">
<label>End I depth hI <input id="dg25-hi" type="number" min="1" step="any" placeholder="Enter hI"></label>
<label>End J depth hJ <input id="dg25-hj" type="number" min="1" step="any" placeholder="Enter hJ"></label>
<label>Flange width bf <input id="dg25-bf" type="number" min="1" step="any" placeholder="bf"></label>
<label>Flange thickness tf <input id="dg25-tf" type="number" min="0.1" step="any" placeholder="tf"></label>
<label>Web thickness tw <input id="dg25-tw" type="number" min="0.1" step="any" placeholder="tw"></label>
<label><span id="dg25-length-caption">Actual member length L</span> <input id="dg25-L" type="number" min="1" step="any" placeholder="Actual length (not KL or Lb)"></label>
</div>
<p id="dg25-note-length" class="dg25-notice">Use actual model length, not effective buckling length KL or Lb. For prismatic members, hI = hJ.</p>
<label class="elastic-confirm"><input id="elastic-geometry-confirmed" type="checkbox"> Confirm model geometry and ideal restraints.</label>
<h4>Boundary conditions</h4>
<p id="sap-releases"></p><p id="sap-idealization"></p>
<div class="dg25-flex">
<label>Buckling plane <select id="dg25-axis"><option value="major">Major (Ix)</option><option value="minor">Minor (Iy)</option></select></label>
<label>End I <select id="dg25-end-i"><option value="PINNED">Pinned</option><option value="FIXED">Fixed</option><option value="FREE">Free</option></select></label>
<label>End J <select id="dg25-end-j"><option value="PINNED">Pinned</option><option value="FIXED">Fixed</option><option value="FREE">Free</option></select></label>
<label>Lateral brace positions (mm) <input id="dg25-braces" type="text" placeholder="e.g. 2286; blank = none"></label>
<label>FE elements <input id="dg25-elements" type="number" min="8" max="320" step="1" value="48"></label>
</div>
<p class="dg25-notice">E and G are linked to the parent material inputs. Fy does not enter the elastic eigenproblem. Confirm after editing all inputs.</p>
<div class="dg25-flex">
<button class="dg25-inline-btn secondary" type="button" id="dg25-copy-current">Copy current I/H section</button>
<button class="dg25-inline-btn" type="button" id="dg25-run-eigen">Solve eigenbuckling · Pcr</button>
<button class="dg25-inline-btn" type="button" id="dg25-run-variable">Solve variable axial load · γe</button>


</div>
<label class="elastic-confirm" hidden><input type="checkbox" id="independent-ref">Independent reference loads</label>
<p id="sap-ref-info"></p>
<div class="dg25-flex"><label>Reference compression N(x) (mm:kN)
<input id="dg25-axial-profile" type="text" placeholder="0:300; 3000:150; 6000:0"></label></div>
<p class="dg25-notice">For γe only: enter x (mm): compression (kN), separated by semicolons, increasing stations spanning exactly 0 to L. Compression positive, zero allowed. Linear interpolation; no force jumps or tension. Use one simultaneous reference load case, not envelope maxima. SAP N(x) = −P when linked. No load-factor conversion.</p>
<label class="elastic-confirm"><input id="elastic-axial-confirmed" type="checkbox"> Confirm one continuous compression-only load pattern.</label>
<details id="advanced-ltb" open><summary>Elastic lateral-torsional buckling (LTB)</summary>
<p class="dg25-notice">Coupled lateral bending, St Venant torsion and warping with depth taper. Use one pure major-bending reference load case (no axial force). This is an elastic calculation, not an AISC design resistance.</p>
<div class="dg25-flex">
<label>Additional geometry stations (mm:h mm), optional<input id="ltb-depth-stations" type="text" placeholder="0:240; 3000:300; 6000:240"></label>
<label>Signed major moment M(x) (mm:kN·m)<input id="ltb-moment-stations" type="text" placeholder="0:0; 3000:100; 6000:0"></label>
<label>LTB end I<select id="ltb-end-i"><option value="FORK">Fork: lateral + twist fixed</option><option value="FIXED">Fixed: lateral/slope/twist/warping</option><option value="FREE">Free</option></select></label>
<label>LTB end J<select id="ltb-end-j"><option value="FORK">Fork: lateral + twist fixed</option><option value="FIXED">Fixed: lateral/slope/twist/warping</option><option value="FREE">Free</option></select></label>
<label>Internal ideal braces (mm:type)<input id="ltb-braces" type="text" placeholder="3000:FORK; 4500:LATERAL"></label>
<label>Point loads (mm:kN:height mm), optional<input id="ltb-point-loads" type="text" placeholder="3000:40:-145"></label>
<label>Distributed loads (mm:kN/m:height mm), optional<input id="ltb-distributed-loads" type="text" placeholder="0:5:-115; 6000:5:-115"></label>
</div>
<p id="dg25-note-depth" class="dg25-notice">Depth stations override hI/hJ only for LTB; all profiles span 0…L. Brace types: LATERAL / TWIST / FORK — do not treat a purlin or single flange brace as a fork without verification. Height measured from shear centre: above = negative, below = positive; downward force = positive. Blank loads mean loads act through shear centre. Explicit forces and moments must correspond to the same reference pattern. Constant bf/tf/tw only; no plate steps.</p>
<label class="elastic-confirm"><input id="ltb-reference-confirmed" type="checkbox"> Confirm pure major bending, one simultaneous load pattern, verified ideal restraints, and all eccentric transverse loads declared.</label>
<div class="dg25-flex">
<button class="dg25-inline-btn" type="button" id="ltb-run">Solve elastic LTB · γe / Mcr</button>

</div>
</details></fieldset>
<div class="elastic-result"><h3>Current calculation</h3>
<div id="elastic-result-summary" class="elastic-summary" aria-live="polite"></div>
<div class="elastic-station-wrap"><table id="elastic-stations" hidden></table></div>
<div id="dg25-output" class="dg25-output" role="status">INPUT_REQUIRED · Confirm geometry, length and reference load case.</div>
<div class="dg25-flex"><button class="dg25-inline-btn secondary" type="button" id="elastic-download" disabled>Report (.txt)</button></div></div>
<details class="elastic-benchmarks"><summary>Source verification (not the current member)</summary>
<div class="dg25-flex"><button class="dg25-inline-btn secondary" type="button" id="dg25-run-example52">Compare DG25 1st ed. · Example 5.2</button><button class="dg25-inline-btn secondary" type="button" id="dg25-run-example53">Compare DG25 1st ed. · Example 5.3</button><button class="dg25-inline-btn secondary" type="button" id="ltb-benchmark">Verify published tapered WTB1 / WTB3</button></div>
<div id="elastic-benchmark-output" class="dg25-output" role="status">Select a published example.</div></details>
</section>`;
// English is the source text of this panel; Vietnamese is looked up by phrase.
export const memberPanelVi = {
 'Member stability · Prismatic & Nonprismatic I/H':'Ổn định cấu kiện · I/H tiết diện không đổi và thay đổi',
 'Calculation scope:':'Phạm vi tính:',
 'finite-element elastic flexural buckling and coupled lateral-torsional buckling (LTB) for explicitly declared load cases; not P–M, imperfections or AISC nominal member strength. The result is':'mất ổn định uốn đàn hồi và mất ổn định uốn xoắn (LTB) bằng phần tử hữu hạn cho các trường hợp tải được khai báo rõ; không xét tương tác P–M, sai lệch hình học ban đầu hoặc sức kháng danh nghĩa theo AISC. Kết quả là',
 ', never an automatic member PASS. Bracing and support conditions are idealized.':', không tự động kết luận cấu kiện đạt. Giằng và gối được lý tưởng hóa.',
 'Current member':'Cấu kiện hiện tại','Equal-flange I/H geometry (mm)':'Hình học I/H hai cánh bằng nhau (mm)',
 'End I depth hI':'Chiều cao đầu I · hI','End J depth hJ':'Chiều cao đầu J · hJ','Enter hI':'Nhập hI','Enter hJ':'Nhập hJ',
 'Flange width bf':'Bề rộng cánh bf','Flange thickness tf':'Chiều dày cánh tf','Web thickness tw':'Chiều dày bụng tw',
 'Actual member length L':'Chiều dài thực của cấu kiện L','Actual length (not KL or Lb)':'Chiều dài thực (không phải KL hoặc Lb)',
 'Use actual model length, not effective buckling length KL or Lb. For prismatic members, hI = hJ.':'Dùng chiều dài thực của mô hình, không dùng chiều dài tính toán KL hoặc Lb. Với tiết diện không đổi, hI = hJ.',
 'Confirm model geometry and ideal restraints.':'Xác nhận hình học mô hình và điều kiện biên lý tưởng.',
 'Boundary conditions':'Điều kiện biên','Buckling plane':'Phương mất ổn định','Major (Ix)':'Trục mạnh (Ix)','Minor (Iy)':'Trục yếu (Iy)',
 'LTB end I':'Đầu I khi xét LTB','LTB end J':'Đầu J khi xét LTB','End I':'Đầu I','End J':'Đầu J','Pinned':'Khớp','Fixed':'Ngàm','Free':'Tự do',
 'Lateral brace positions (mm)':'Vị trí giằng ngang (mm)','e.g. 2286; blank = none':'ví dụ 2286; để trống = không có','FE elements':'Số phần tử hữu hạn',
 'E and G are linked to the parent material inputs. Fy does not enter the elastic eigenproblem. Confirm after editing all inputs.':'E và G lấy từ vật liệu của cấu kiện hiện tại. Fy không tham gia bài toán trị riêng đàn hồi. Xác nhận sau khi nhập xong dữ liệu.',
 'Copy current I/H section':'Lấy tiết diện I/H hiện tại','Solve eigenbuckling · Pcr':'Giải lực tới hạn · Pcr','Solve variable axial load · γe':'Giải với lực dọc thay đổi · γe',
 'Independent reference loads':'Nhập tải tham chiếu riêng','Reference compression N(x) (mm:kN)':'Lực nén tham chiếu N(x) (mm:kN)',
 'For γe only: enter x (mm): compression (kN), separated by semicolons, increasing stations spanning exactly 0 to L. Compression positive, zero allowed. Linear interpolation; no force jumps or tension. Use one simultaneous reference load case, not envelope maxima. SAP N(x) = −P when linked. No load-factor conversion.':'Chỉ dùng cho γe: nhập x (mm): lực nén (kN), cách nhau bằng dấu chấm phẩy, x tăng dần từ 0 đến đúng L. Nén mang dấu dương, cho phép bằng 0. Nội suy tuyến tính; không có bước nhảy lực hoặc lực kéo. Dùng một trường hợp tải đồng thời, không dùng giá trị bao. Khi liên kết với SAP, N(x) = −P. Không quy đổi hệ số tải.',
 'Confirm one continuous compression-only load pattern.':'Xác nhận lực nén liên tục, cùng một trường hợp tải.',
 'Elastic lateral-torsional buckling (LTB)':'Mất ổn định uốn xoắn đàn hồi (LTB)',
 'Coupled lateral bending, St Venant torsion and warping with depth taper. Use one pure major-bending reference load case (no axial force). This is an elastic calculation, not an AISC design resistance.':'Xét đồng thời uốn ngang, xoắn St Venant và vênh với chiều cao thay đổi. Dùng một trường hợp tải uốn thuần quanh trục mạnh (không có lực dọc). Đây là phép tính đàn hồi, không phải sức kháng thiết kế theo AISC.',
 'Additional geometry stations (mm:h mm), optional':'Mặt cắt hình học bổ sung (mm:h mm), tùy chọn','Signed major moment M(x) (mm:kN·m)':'Mô men trục mạnh có dấu M(x) (mm:kN·m)',
 'Fork: lateral + twist fixed':'Chạc: chặn chuyển vị ngang và xoắn','Fixed: lateral/slope/twist/warping':'Ngàm: chặn chuyển vị ngang, góc xoay, xoắn và vênh',
 'Internal ideal braces (mm:type)':'Giằng trung gian lý tưởng (mm:loại)','Point loads (mm:kN:height mm), optional':'Tải tập trung (mm:kN:cao độ mm), tùy chọn','Distributed loads (mm:kN/m:height mm), optional':'Tải phân bố (mm:kN/m:cao độ mm), tùy chọn',
 'Depth stations override hI/hJ only for LTB; all profiles span 0…L. Brace types: LATERAL / TWIST / FORK — do not treat a purlin or single flange brace as a fork without verification. Height measured from shear centre: above = negative, below = positive; downward force = positive. Blank loads mean loads act through shear centre. Explicit forces and moments must correspond to the same reference pattern. Constant bf/tf/tw only; no plate steps.':'Chiều cao tại các mặt cắt chỉ thay hI/hJ khi xét LTB; mọi biểu đồ trải từ 0 đến L. Loại giằng: LATERAL (ngang) / TWIST (xoắn) / FORK (chạc); không coi xà gồ hoặc giằng một cánh là chạc khi chưa kiểm tra. Cao độ đo từ tâm cắt: phía trên âm, phía dưới dương; lực hướng xuống dương. Để trống nghĩa là tải đi qua tâm cắt. Lực và mô men nhập vào phải thuộc cùng một mẫu tải. bf/tf/tw không đổi, không đổi chiều dày bản.',
 'Confirm pure major bending, one simultaneous load pattern, verified ideal restraints, and all eccentric transverse loads declared.':'Xác nhận uốn thuần quanh trục mạnh, một mẫu tải đồng thời, điều kiện biên lý tưởng đã kiểm tra và đã khai báo mọi tải ngang lệch tâm.',
 'Solve elastic LTB · γe / Mcr':'Giải LTB đàn hồi · γe / Mcr','Current calculation':'Kết quả hiện tại','Report (.txt)':'Báo cáo (.txt)',
 'Confirm geometry, length and reference load case.':'Xác nhận hình học, chiều dài và trường hợp tải tham chiếu.',
 'Source verification (not the current member)':'Kiểm chứng với tài liệu (không phải cấu kiện hiện tại)','Compare DG25 1st ed. · Example 5.2':'So sánh DG25 bản 1 · Ví dụ 5.2','Compare DG25 1st ed. · Example 5.3':'So sánh DG25 bản 1 · Ví dụ 5.3','Verify published tapered WTB1 / WTB3':'Kiểm chứng dầm vát WTB1 / WTB3 đã công bố','Select a published example.':'Chọn một ví dụ đã công bố.',
 'Manual reference · N(x): compression positive. M(x): signed.':'Tải tham chiếu nhập tay · N(x): nén dương. M(x): có dấu.',
 'N(x) unavailable · continuous compression over the full segment is required':'Không có N(x) · cần lực nén liên tục trên toàn đoạn','M33 unavailable · check stations and discontinuities':'Không có M33 · kiểm tra mặt cắt và chỗ gián đoạn','M33 · for reference only; combined loading is not valid for pure-bending LTB':'M33 · chỉ tham khảo; tải kết hợp không dùng cho LTB uốn thuần',
 'Original SAP reference · edited inputs':'Số liệu SAP gốc · đầu vào đã sửa','x = 0 at face I':'x = 0 tại mặt I','Face I → Face J':'Mặt I → Mặt J','I → J · Offsets not verified.':'I → J · Khoảng lùi đầu thanh chưa được xác minh.',
 'Separate elastic model of one segment without intermediate bracing. Confirm the ideal end conditions. Connected ≠ Fixed. Declare LTB and warping restraints separately.':'Mô hình đàn hồi riêng của một đoạn không giằng trung gian. Xác nhận điều kiện biên lý tưởng. Liên kết nối cứng trong SAP chưa chắc là ngàm. Khai báo riêng điều kiện LTB và vênh.',
 'Linked to section h, bf, tf, tw and frame length L. Override only when the elastic model differs.':'Liên kết với h, bf, tf, tw và chiều dài thanh L. Chỉ sửa riêng khi mô hình đàn hồi khác.',
 'Independent end depths':'Chiều cao hai đầu nhập riêng','Independent actual length':'Chiều dài thực nhập riêng',
 'Applicable geometry: equal-flange I/H. Elastic checks only; no nominal design resistance.':'Hình học phù hợp: I/H hai cánh bằng nhau. Chỉ kiểm tra đàn hồi; không cho sức kháng thiết kế.',
 'Calculate a valid equal-flange section first. Unequal flanges are not eligible; wheel-load checks remain separate.':'Hãy tính trước một tiết diện hợp lệ có hai cánh bằng nhau. Hai cánh khác nhau không áp dụng được; kiểm tra tải bánh xe vẫn tính riêng.',
 'Current runway section must be prismatic and doubly symmetric.':'Tiết diện dầm cầu trục hiện tại phải không đổi và đối xứng hai trục.',
 'Current section is outside the elastic solver scope.':'Tiết diện hiện tại nằm ngoài phạm vi của bộ giải đàn hồi.',
 'Current section is outside the symmetric I/H solver scope':'Tiết diện hiện tại nằm ngoài phạm vi của bộ giải I/H đối xứng',
 'Inputs changed. Reconfirm the model and run the solver.':'Đầu vào đã thay đổi. Hãy xác nhận lại mô hình rồi chạy lại.','Current inputs changed. Run again.':'Đầu vào hiện tại đã thay đổi. Hãy chạy lại.',
 'Confirm the current geometry and ideal restraints':'Hãy xác nhận hình học hiện tại và điều kiện biên lý tưởng','Open Advanced Elastic Buckling Solver first.':'Hãy mở phần tính ổn định đàn hồi nâng cao trước.',
 'Confirm both LTB end conditions.':'Hãy xác nhận điều kiện LTB ở cả hai đầu.','A separate pure-bending reference is required.':'Cần khai báo riêng tải tham chiếu uốn thuần.',
 'LTB depth profile must span 0 to the member length L':'Biểu đồ chiều cao dùng cho LTB phải trải từ 0 đến chiều dài L',
 'Crane elastic solver uses the current constant equal-flange section. Update the parent geometry; tapered/asymmetric runway members remain REVIEW_REQUIRED.':'Bộ giải đàn hồi cho dầm cầu trục dùng tiết diện hiện tại, không đổi và có hai cánh bằng nhau. Hãy sửa hình học ở phần đầu vào; dầm vát hoặc bất đối xứng vẫn là REVIEW_REQUIRED.',
 'Enter a valid numeric value:':'Nhập giá trị số hợp lệ:','Review parent geometry:':'Kiểm tra lại hình học đầu vào:','Computing…':'Đang tính…',
 'Calculate the current section properties first.':'Hãy tính đặc trưng tiết diện hiện tại trước.',
 'Analysis':'Phép tính','Geometry':'Hình học','Status':'Trạng thái','Prismatic':'Tiết diện không đổi','Nonprismatic':'Tiết diện thay đổi',
 'Elastic flexural buckling':'Mất ổn định uốn đàn hồi','Elastic lateral-torsional buckling':'Mất ổn định uốn xoắn đàn hồi','Elastic buckling':'Mất ổn định đàn hồi','Select':'Chọn',
 'Uniform compression':'Nén đều','Variable compression':'Nén thay đổi','major':'trục mạnh','minor':'trục yếu','Plane:':'Phương:','Elements':'Số phần tử','Iterations':'Số lần lặp','converged = true':'đã hội tụ','converged = false':'chưa hội tụ','Mesh':'Lưới',
 'Important: Pcr is an elastic eigenvalue, NOT an AISC nominal/design compression strength.':'Lưu ý: Pcr là trị riêng đàn hồi, KHÔNG phải sức kháng nén danh nghĩa/thiết kế theo AISC.',
 'Elastic reference stress at input geometry/load stations (not Fcr):':'Ứng suất đàn hồi tham chiếu tại các mặt cắt nhập vào (không phải Fcr):','N/A (zero compression)':'Không có (lực nén bằng 0)','Station':'Mặt cắt',
 'Only uncoupled Euler-Bernoulli flexural eigenbuckling with uniform compressive axial force.':'Chỉ xét mất ổn định uốn Euler-Bernoulli không tương tác, lực nén dọc đều.',
 'Only uncoupled flexural eigenbuckling with an explicitly specified continuous piecewise-linear nonnegative reference compression. No axial force jumps, tension, follower force or geometric imperfections.':'Chỉ xét mất ổn định uốn không tương tác với lực nén tham chiếu khai báo rõ, liên tục, tuyến tính từng đoạn và không âm. Không có bước nhảy lực dọc, lực kéo, lực bám theo biến dạng hoặc sai lệch hình học.',
 'No torsional, flexural-torsional, lateral-torsional buckling, warping or shear deformation.':'Không xét mất ổn định xoắn, uốn xoắn của cột, uốn xoắn của dầm (LTB), vênh hoặc biến dạng cắt.',
 'Restraints are idealized; no brace-stiffness or global frame stability verification.':'Điều kiện biên được lý tưởng hóa; chưa kiểm tra độ cứng của giằng hoặc ổn định tổng thể khung.',
 'Not a nominal axial design strength: AISC DG25 Q, inelastic effects and all other limit states are not checked.':'Không phải sức kháng nén thiết kế: chưa kiểm tra hệ số Q theo AISC DG25, ảnh hưởng ngoài miền đàn hồi và các trạng thái giới hạn khác.',
 'Elastic LTB only; no AISC nominal moment or ASD/LRFD ratio.':'Chỉ là LTB đàn hồi; không có mô men danh nghĩa theo AISC hoặc tỷ số ASD/LRFD.',
 'Constant flange/web plates and straight centreline, continuous piecewise-linear depth; no plate steps, local buckling, residual stresses or initial imperfections.':'Bản cánh/bụng không đổi, trục thẳng, chiều cao tuyến tính từng đoạn và liên tục; không có đổi chiều dày bản, mất ổn định cục bộ, ứng suất dư hoặc sai lệch ban đầu.',
 'Ideal lateral/twist constraints, no individual flange spring or coupled flange restraint.':'Liên kết chặn chuyển vị ngang/xoắn lý tưởng, không xét lò xo từng cánh hoặc giằng cánh có tương tác.',
 'No axial force, biaxial bending, follower loads or SAP2000 load-case conversion.':'Không xét lực dọc, uốn hai phương, tải bám theo biến dạng hoặc quy đổi trường hợp tải SAP2000.',
 'One-dimensional model; use verified shell/warping beam analysis when taper/local distortion or load path invalidates assumptions.':'Mô hình một chiều; khi độ vát, biến dạng cục bộ hoặc đường truyền tải không còn phù hợp giả thiết, cần dùng mô hình vỏ hoặc phần tử dầm có vênh đã kiểm chứng.',
 'Confirm the reference axial load pattern':'Hãy xác nhận mẫu lực dọc tham chiếu','Enter x_mm:compression_kN pairs separated by semicolons':'Nhập các cặp x_mm:lực_nén_kN cách nhau bằng dấu chấm phẩy','Confirm both flexural buckling end conditions.':'Hãy xác nhận điều kiện biên ở cả hai đầu khi xét mất ổn định uốn.',
 'Invalid row in':'Dòng không hợp lệ ở ô','Invalid number in':'Số không hợp lệ ở ô',
 'Copied current equal-flange section. Enter actual member length, geometry and loads.':'Đã lấy tiết diện hai cánh bằng nhau hiện tại. Nhập chiều dài thực, hình học và tải trọng.',
 'h must be greater than two flange thicknesses':'h phải lớn hơn hai lần chiều dày cánh','Depth must exceed two flange thicknesses':'Chiều cao phải lớn hơn hai lần chiều dày cánh','Web thickness must be less than flange width':'Chiều dày bụng phải nhỏ hơn bề rộng cánh',
 'Station coordinates must be strictly increasing':'Tọa độ mặt cắt phải tăng dần','Reference station coordinates must be strictly increasing':'Tọa độ của biểu đồ tham chiếu phải tăng dần','Reference axial force stations must cover exactly 0 to L':'Biểu đồ lực dọc tham chiếu phải trải đúng từ 0 đến L',
 'Tension/sign-changing reference profiles are not supported':'Không hỗ trợ lực dọc tham chiếu là lực kéo hoặc đổi dấu','Reference profile must contain positive compression':'Biểu đồ tham chiếu phải có lực nén dương',
 'At least one end must have translational restraint':'Ít nhất một đầu phải được chặn chuyển vị','Free end requires the other end to be FIXED':'Khi một đầu tự do, đầu kia phải là ngàm','Elements must be an integer in [8,320]':'Số phần tử phải là số nguyên từ 8 đến 320','Choose 8–320 elements':'Chọn từ 8 đến 320 phần tử',
 'Braces must be strictly inside member length':'Giằng phải nằm trong chiều dài cấu kiện','Point load outside span':'Tải tập trung nằm ngoài nhịp','Internal brace must be LATERAL, TWIST or FORK':'Giằng trung gian phải là LATERAL, TWIST hoặc FORK',
 'Confirm one simultaneous pure-major-bending reference case, with all eccentric load terms declared':'Hãy xác nhận một trường hợp tải uốn thuần quanh trục mạnh, đã khai báo mọi tải lệch tâm',
 'must span exactly 0 to L':'phải trải đúng từ 0 đến L','stations must increase':'phải có tọa độ tăng dần','must be positive':'phải dương','must be a positive finite number':'phải là số dương hữu hạn','must be finite':'phải là số hữu hạn',
 'GeekCalculus · Elastic member stability (NOT AISC nominal/design strength)':'GeekCalculus · Ổn định đàn hồi của cấu kiện (KHÔNG phải sức kháng danh nghĩa/thiết kế theo AISC)','Input and numerical trace':'Dữ liệu đầu vào và số liệu tính',
 'Published verification: LTBWTB (2025), Tables 1, 3, 5 — elastic point load with height above/at/below shear centre':'Kiểm chứng đã công bố: LTBWTB (2025), Bảng 1, 3, 5 — tải tập trung đàn hồi đặt trên/tại/dưới tâm cắt','Height (mm)':'Cao độ (mm)','Published Ritz / shell FEA (kN)':'Ritz / vỏ FEA đã công bố (kN)','Max error':'Sai số lớn nhất','Independent elastic benchmark, not DG25 nominal strength.':'Kiểm chứng đàn hồi độc lập, không phải sức kháng danh nghĩa theo DG25.','Source DOI':'Nguồn DOI',
 'Tapered Column with Simple Bracing':'Cột vát có giằng đơn giản','independent of current input preset':'không phụ thuộc vật liệu đang nhập','In-plane elastic Pex (successive approximations, published)':'Pex đàn hồi trong mặt phẳng (xấp xỉ liên tiếp, đã công bố)','Difference vs publication':'Sai khác so với tài liệu','Material':'Vật liệu','Method':'Phương pháp','(publication)':'(theo tài liệu)','lower unbraced length, deep end':'đoạn không giằng phía dưới, đầu cao','Governing at tested end':'Chi phối tại đầu kiểm tra','publication example subcase only; not full tapered member verification.':'chỉ là một trường hợp của ví dụ trong tài liệu; không kiểm chứng toàn bộ cấu kiện vát.',
 'Out-of-plane reference for isolated lower 90 in. segment (Eq 5.3-11)':'Giá trị tham chiếu ngoài mặt phẳng của đoạn dưới 90 in. (CT 5.3-11)','FEM isolated lower 90-in PIN-PIN segment':'FEM đoạn dưới 90 in., hai đầu khớp','(direct DG25 comparison)':'(so sánh trực tiếp với DG25)','FEM full column, continuous rotation across brace at 90 in.':'FEM toàn cột, góc xoay liên tục qua giằng tại 90 in.','(different model, not comparable to 318)':'(mô hình khác, không so với 318)','Compression benchmark nominal Pn (major / lower / upper)':'Pn danh nghĩa kiểm chứng (trục mạnh / dưới / trên)','AISC published':'AISC công bố','Qs·Qa critical lower':'Qs·Qa đoạn dưới','governing':'chi phối','published':'công bố','elastic flexural buckling ONLY. Section Q, compression design, torsion and overall AISC member PASS not established.':'CHỈ xét mất ổn định uốn đàn hồi. Chưa xét Q của tiết diện, thiết kế nén, xoắn và kết luận chung theo AISC.','Scope':'Phạm vi','DG25 first edition':'DG25 bản 1',
 'elements; difference':'phần tử; sai khác','target':'mục tiêu','(dimensionless)':'(không thứ nguyên)','Critical eigenmode residual':'Sai số dư của dạng mất ổn định tới hạn','kN·m, signed':'kN·m, có dấu',
}
const panelOriginals = new WeakMap()
function phraseReplacer(dictionary){
 const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
 const pattern=new RegExp('(?<![\\p{L}\\p{N}_])(?:'+Object.keys(dictionary).sort((a,b)=>b.length-a.length).map(escape).join('|')+')(?![\\p{L}\\p{N}_])','gu')
 return text=>text.replace(pattern,key=>dictionary[key])
}
let toVietnamese
// For hosts without their own translation layer. Inputs and user data are never touched.
export function localizeMemberPanel(root,locale){
 toVietnamese??=phraseReplacer(memberPanelVi)
 const show=(owner,name,current,write)=>{
  let saved=panelOriginals.get(owner);if(!saved)panelOriginals.set(owner,saved={})
  let entry=saved[name];if(!entry||current!==entry.shown)entry=saved[name]={english:current}
  entry.shown=locale==='vi'?toVietnamese(entry.english):entry.english
  if(entry.shown!==current)write(entry.shown)
 }
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
 while(walker.nextNode()){
  const node=walker.currentNode
  if(node.nodeValue.trim()&&!node.parentElement.closest('style,script'))show(node,'text',node.nodeValue,v=>node.nodeValue=v)
 }
 for(const node of root.querySelectorAll('[placeholder],[title],[aria-label]'))for(const name of ['placeholder','title','aria-label'])
  if(node.hasAttribute(name))show(node,name,node.getAttribute(name),v=>node.setAttribute(name,v))
}

const panelStyle = `.dg25-panel{border:1px solid #cfdae0;border-radius:12px;background:#f7fafb;padding:15px 18px;margin:18px 0}
.dg25-panel summary{font-size:16px;font-weight:750;color:#1d526e;cursor:pointer}
.dg25-panel h4{font-size:15px;color:#183e55;margin:17px 0 8px}
.dg25-flex{display:flex;flex-wrap:wrap;align-items:end;gap:11px}
.dg25-flex label{display:grid;gap:5px;font-size:13px;min-width:108px;flex:1 1 125px;color:#344d5e}
.dg25-flex input,.dg25-flex select{width:100%;min-height:36px;border:1px solid #b3c8d2;border-radius:6px;padding:6px;background:white;color:#17384c}
.dg25-inline-btn{background:#1f6783;border:1px solid #14516e;color:white;border-radius:8px;padding:9px 14px;cursor:pointer;min-height:39px}
.dg25-inline-btn:hover{background:#14516e}
.dg25-inline-btn.secondary{color:#1b5068;background:#f0f6f8}
.dg25-output{white-space:pre-wrap;line-height:1.6;margin-top:11px;padding:12px;background:white;border:1px solid #d6e2e8;border-radius:7px;font-size:13px;font-family:ui-monospace,Menlo,Consolas,monospace;overflow:auto}
.dg25-warning{border-left:4px solid #c18b36;background:#fff8e9;padding:11px;font-size:13px;line-height:1.55}
.dg25-notice{font-size:13px;line-height:1.5;color:#586b76;margin:9px 0}

.dg25-panel{scroll-margin-top:86px;min-width:0;color:#243d55}
.dg25-panel h2{margin:0 0 12px;font-size:21px;color:#233d57}
.dg25-panel fieldset{border:1px solid #cfdae0;margin:14px 0;padding:12px;min-width:0;border-radius:8px}
.dg25-panel legend{font-weight:700;color:#233d57;padding:0 5px}
.dg25-panel .elastic-confirm{display:block;line-height:1.5;margin:10px 0}
.dg25-panel .elastic-confirm input{margin-right:6px}
.dg25-panel .dg25-flex label{min-width:0;flex:1 1 155px}
.dg25-panel .dg25-flex input,.dg25-panel .dg25-flex select{min-width:0}
.dg25-panel .dg25-inline-btn{margin:6px 0;white-space:normal}
.dg25-panel .dg25-inline-btn:disabled{opacity:.55;cursor:not-allowed}
.dg25-panel .elastic-summary{display:grid;gap:7px;grid-template-columns:repeat(auto-fit,minmax(145px,1fr))}
.dg25-panel .elastic-summary>div{border:1px solid #d3e1e9;border-radius:7px;padding:10px;background:white;overflow-wrap:anywhere}
.dg25-panel .elastic-summary strong{display:block;margin-top:6px;color:#214f73;font-size:17px}
.dg25-panel .elastic-result h3{font-size:17px;margin:14px 0 9px}
.dg25-panel .elastic-benchmarks{margin-top:14px;padding:10px;border:1px solid #d3e1e9;border-radius:7px}
.dg25-panel .elastic-station-wrap{overflow:auto;margin-top:10px}
.dg25-panel #elastic-stations{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:13px;background:white}
.dg25-panel #elastic-stations th,.dg25-panel #elastic-stations td{padding:8px;border-bottom:1px solid #d3e1e9;text-align:right;white-space:nowrap}
.dg25-panel .dg25-output{overflow-wrap:anywhere;max-width:100%;white-space:pre-wrap}
.dg25-panel #elastic-eligibility{font-size:14px;padding:9px;background:#e7eff5;border-radius:6px}
@media print{.dg25-panel fieldset,.dg25-panel button,.dg25-panel .elastic-benchmarks{display:none!important}.dg25-panel{break-inside:auto}.dg25-panel .dg25-output{overflow:visible}}
`;
export function isEqualFlangeGeometry(d){
 return !!d && ['depth','web_thickness','top_flange_width','top_flange_thickness','bottom_flange_width','bottom_flange_thickness'].every(k=>typeof d[k]==='number'&&Number.isFinite(d[k])&&d[k]>0)
  && d.top_flange_width===d.bottom_flange_width && d.top_flange_thickness===d.bottom_flange_thickness
  && d.depth>2*d.top_flange_thickness && d.web_thickness<d.top_flange_width;
}
export function assertPrismaticCraneGeometry(stations,geometry){
 for(const s of stations)for(const k of ['h_mm','bf_mm','tf_mm','tw_mm'])
  if(s[k]!==geometry[k])throw Error('Crane elastic solver uses the current constant equal-flange section. Update the parent geometry; tapered/asymmetric runway members remain REVIEW_REQUIRED.');
}
// Use the actual model length, independent of the strength-check restraint lengths.
export function linkedMemberDimensions(section,frameLength,overrides={}){
 const {h_mm,bf_mm,tf_mm,tw_mm}=section
 return {
  'dg25-hi':overrides.ends?overrides.hI:h_mm,
  'dg25-hj':overrides.ends?overrides.hJ:h_mm,
  'dg25-L':overrides.length?overrides.L:frameLength,
  'dg25-bf':bf_mm,'dg25-tf':tf_mm,'dg25-tw':tw_mm
 }
}
export function sapEndRestraint(release,axis){
 const rot=axis==='major'?5:4,trans=axis==='major'?1:2
 const m=release?.[rot]??'?',v=release?.[trans]??'?'
 // Rotation release alone does not establish that the joint is laterally restrained.
 return {suggested:m==='released'&&v==='connected'?'PINNED':'',description:'M'+(rot-2)+' · '+m+' / V'+(trans+1)+' · '+v}
}
export function restraintIdentity(s){
 return s?JSON.stringify([s.model,s.pid,s.frame,s.section,s.profile?.stations,s.ends]):null
}

export function mountElasticMemberPanel(host,context){
 host.innerHTML=memberPanelMarkup;
 const style=document.createElement('style');style.textContent=panelStyle;host.prepend(style);
 const byId=id=>host.querySelector('#'+id)??context.inputHost?.querySelector('#'+id);
 const parent=context.inputHost
 let previousMember=null
 const linked=()=>context.getSapSource?.()
 const advanced=!!context.getSapSource
 function releaseLabels(reset=false){
  if(!advanced)return
  const s=linked(),axis=byId('dg25-axis').value
  const notes=[]
  for(const [k,id] of ['i','j'].entries()){
   const flags=s?.ends?.releases?.[k]
   const info=sapEndRestraint(flags,axis)
   if(reset&&s)byId('dg25-end-'+id).value=info.suggested
   notes.push(id.toUpperCase()+' · '+info.description+' / T · '+(flags?.[3]??'?'))
  }
  byId('sap-releases').textContent=s?notes.join('   |   '):''
 }
 function refreshReferences(){
  const s=linked()
  if(!advanced)return
  const trace=s?.trace
  const manual=!s||byId('independent-ref').checked
  byId('independent-ref').closest('label').hidden=!s
  for(const [id,key] of [['dg25-axial-profile','axial'],['ltb-moment-stations','moment']]){
   const field=byId(id)
   field.readOnly=!manual
   field.value=manual?'':trace?.[key]??''
   if(!manual&&context.displayDigits!=null){
    field.dataset.rawProfile=field.value
    field.value=field.value.replace(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi,v=>Number(v).toFixed(context.displayDigits))
   }
   field.placeholder=manual?'x (mm) : value ; …':'—'
  }
  byId('sap-ref-info').textContent=manual?'Manual reference · N(x): compression positive. M(x): signed.':
   [trace?.axial?'N(x) = −P · kN':'N(x) unavailable · continuous compression over the full segment is required',
    !trace?.moment?'M33 unavailable · check stations and discontinuities':trace.pure?'M(x) = M33 · kN·m':'M33 · for reference only; combined loading is not valid for pure-bending LTB'].join(' | ')
  updateGates()
 }
 function referenceText(id){
  const field=byId(id)
  return field.readOnly&&field.dataset?.rawProfile!=null?field.dataset.rawProfile:field.value
 }
 function updateGates(){
  if(!advanced)return
  const s=linked(),source=s&&!byId('independent-ref').checked
  const axial=!!byId('dg25-axial-profile').value.trim()
  const moment=!!byId('ltb-moment-stations').value.trim()&&(!source||s.trace?.pure===true)
  byId('elastic-axial-confirmed').disabled=!axial
  byId('ltb-reference-confirmed').disabled=!moment
  byId('dg25-run-variable').disabled=!axial
  byId('ltb-run').disabled=!moment
  if(!axial)byId('elastic-axial-confirmed').checked=false
  if(!moment)byId('ltb-reference-confirmed').checked=false
 }
 function showBasis(){
  if(!advanced)return
  const s=linked(),f=s?.ends?.faces
  const lengths=context.getRestraints().map(n=>Number.isFinite(n)?n.toFixed(3):'—')
  const title=s?[s.frame,s.case,s.step_type,s.step_num,'x = '+s.station_m.toFixed(3)+' m'].join(' · '):'Manual'
  const profile=s?.profile
  const note=profile?' · hI / hJ = '+profile.hI.toFixed(3)+' / '+profile.hJ.toFixed(3)+' mm · L = '+(s.length.value*1000).toFixed(3)+' mm':''
  document.getElementById('stability-source').textContent=(s&&context.sourceEdited?.()?'Original SAP reference · edited inputs · ':'')+title+note+' · Lx / Ly / Lb / Lz (mm) = '+lengths.join(' / ')
  document.getElementById('stability-ends').textContent=s?['I','J'].map((end,i)=>{
   const flags=s.ends?.releases?.[i]
   return end+' · M33 '+(flags?.[5]??'?')+' · M22 '+(flags?.[4]??'?')+' · T '+(flags?.[3]??'?')
  }).join(' | '):''
  byId('sap-idealization').textContent=s?
   (f?'Face I → Face J · x = 0 at face I · Lclear = '+(f.clear*1000).toFixed(3)+' mm. ':'I → J · Offsets not verified. ')+
   'Separate elastic model of one segment without intermediate bracing. Confirm the ideal end conditions. Connected ≠ Fixed. Declare LTB and warping restraints separately.':''
  byId('dg25-braces').closest('label').hidden=!!s
  byId('ltb-braces').closest('label').hidden=!!s
  byId('ltb-depth-stations').closest('label').hidden=!!s
  byId('dg25-note-depth').hidden=!!s
  byId('dg25-note-length').hidden=!!s
  byId('dg25-length-caption').textContent=f?'Lclear (mm)':'Actual member length L (mm)'
  releaseLabels()
 }


 if(parent){
  const fields=byId('elastic-current-fields')
  parent.replaceChildren(fields)
  if(advanced){
   byId('advanced-ltb').open=false
   for(const id of ['dg25-end-i','dg25-end-j','ltb-end-i','ltb-end-j'])
    byId(id).insertAdjacentHTML('afterbegin','<option value="">Select</option>')
   byId('dg25-axis').addEventListener('change',()=>{releaseLabels(true);invalidate()})
   byId('independent-ref').closest('label').hidden=true
   byId('independent-ref').addEventListener('change',()=>{refreshReferences();invalidate()})
  }
  byId('dg25-copy-current').hidden=true
  fields.querySelector('.dg25-flex').insertAdjacentHTML('beforebegin',
   '<p class="dg25-notice">Linked to section h, bf, tf, tw and frame length L. Override only when the elastic model differs.</p>'+
   '<label class="elastic-confirm"><input type="checkbox" id="separate-depths">Independent end depths</label>'+
   '<label class="elastic-confirm"><input type="checkbox" id="separate-length">Independent actual length</label>')
  for(const id of ['dg25-bf','dg25-tf','dg25-tw'])byId(id).closest('label').hidden=true
  for(const id of ['separate-depths','separate-length'])byId(id).addEventListener('change',()=>syncMember())
  const feedback=document.createElement('p')
  feedback.setAttribute('role','status')
  feedback.className='dg25-notice'
  parent.append(feedback)
  new MutationObserver(()=>{feedback.textContent=byId('elastic-result-summary').children.length?'04 · Elastic buckling · REVIEW_REQUIRED':output}).observe(byId('dg25-output'),{childList:true})
 }
 function syncMember(){
  if(!parent)return
  const profile=context.getProfile?.()
  for(const id of ['separate-depths','separate-length']){
   byId(id).closest('label').hidden=!!profile
   byId(id).disabled=!!profile
   if(profile)byId(id).checked=false
  }
  byId('ltb-depth-stations').readOnly=!!profile
  if(profile)byId('ltb-depth-stations').value=''
  const ends=byId('separate-depths').checked,length=byId('separate-length').checked
  const dims=linkedMemberDimensions(context.getGeometry(),context.getFrameLength(),{
   ends,length,hI:byId('dg25-hi').value,hJ:byId('dg25-hj').value,L:byId('dg25-L').value
  })
  if(profile){
   dims['dg25-hi']=profile.hI;dims['dg25-hj']=profile.hJ
   dims['dg25-L']=profile.stations.at(-1).x_mm
  }
  for(const [id,n] of Object.entries(dims)){
   const node=byId(id)
   node.readOnly=!(id==='dg25-L'?length:ends&&['dg25-hi','dg25-hj'].includes(id))
   if(node.readOnly&&context.writeNumber)context.writeNumber(node,Number.isFinite(n)&&n>0?n:null)
   else if(node.readOnly)node.value=Number.isFinite(n)&&n>0?String(n):''
  }
  showBasis()
  invalidate()
  refreshEligibility()
 }
 function resetMember(){
  if(!parent)return
  const key=restraintIdentity(linked()),same=key!==null&&key===previousMember
  previousMember=key
  const retained=new Set(['dg25-axis','dg25-end-i','dg25-end-j','dg25-elements','ltb-end-i','ltb-end-j'])
  if(advanced&&!same){
   document.getElementById('stability-advanced').open=false
   byId('advanced-ltb').open=false
  }
  for(const node of byId('elastic-current-fields').querySelectorAll('input,select')){
   if(same&&retained.has(node.id))continue
   if(node.type==='checkbox')node.checked=false
   else if(node.tagName==='SELECT')node.selectedIndex=0
   else node.value=node.defaultValue
  }
  if(advanced){
   releaseLabels(!same)
   refreshReferences()
  }
  syncMember()
 }
 const val=id=>{const raw=byId(id).value.trim(),n=context.readNumber?context.readNumber(byId(id)):Number(raw);if(!raw||!Number.isFinite(n))throw Error('Enter a valid numeric value: '+id);return n;};
 let output='';
 const display=result=>{output=result;byId('dg25-output').textContent=result;};
 const benchDisplay=result=>{byId('elastic-benchmark-output').textContent=result;};
 const material=()=>context.getMaterial().e_mpa;
 const solverModule=()=>import('./nonprismatic-eigenbuckling.mjs');
 let generation=0,benchmarkGeneration=0,snapshot=null;
 function clearSummary(){snapshot=null;byId('elastic-result-summary').replaceChildren();const table=byId('elastic-stations');table.replaceChildren();table.hidden=true;byId('elastic-download').disabled=true;}
 function invalidate(message='INPUT_REQUIRED · Inputs changed. Reconfirm the model and run the solver.'){
  generation++;clearSummary();display(message);
  for(const id of ['elastic-geometry-confirmed','elastic-axial-confirmed','ltb-reference-confirmed'])byId(id).checked=false;
 }
 function refreshEligibility(){
  const eligible=context.isEligible();
  byId('elastic-current-fields').disabled=!eligible;
  byId('elastic-eligibility').textContent=eligible
   ? 'Applicable geometry: equal-flange I/H. Elastic checks only; no nominal design resistance.'
   : 'REVIEW_REQUIRED · Calculate a valid equal-flange section first. Unequal flanges are not eligible; wheel-load checks remain separate.';
  if(!eligible)invalidate('REVIEW_REQUIRED · Current section is outside the elastic solver scope.');
 }
 function assertEligible(confirm=true){
  if(advanced&&confirm&&!document.getElementById('stability-advanced').open)throw Error('Open Advanced Elastic Buckling Solver first.')
  if(!context.isEligible())throw Error('Current section is outside the symmetric I/H solver scope');
  if(confirm&&!byId('elastic-geometry-confirmed').checked)throw Error('Confirm the current geometry and ideal restraints');
 }
 function checkCraneGeometry(stations){if(context.crane)assertPrismaticCraneGeometry(stations,context.getGeometry());}
 function setResult(label,key,value,input,result){
  const source=linked()
  const sap=source?{frame:source.frame,case:source.case,step:source.step_type,step_num:source.step_num,ends:source.ends,manual_reference:byId('independent-ref').checked}:null
  snapshot={sap,calculation:label,method_context:context.getMethod(),status:'REVIEW_REQUIRED',input,result};
  const summary=byId('elastic-result-summary');
  const model=input.stations.every(r=>r.h_mm===input.stations[0].h_mm && r.bf_mm===input.stations[0].bf_mm && r.tf_mm===input.stations[0].tf_mm && r.tw_mm===input.stations[0].tw_mm)?'Prismatic':'Nonprismatic';
  for(const [name,v] of [['Analysis',label],[key,value],['Geometry',model],['Status','REVIEW_REQUIRED']]){
   const card=document.createElement('div'),caption=document.createElement('span'),number=document.createElement('strong');caption.textContent=name;number.textContent=v;card.append(caption,number);summary.append(card);
  }
  const table=byId('elastic-stations');
  const rows=result.station_results||result.station_elastic_stress;
  if(rows?.length){
   const ltb=!!result.station_results;
   const headers=ltb?['x (mm)','h (mm)','Mref (kN·m)','Mcr (kN·m)','Fe (MPa)']:['x (mm)','Nref (kN)','A (mm²)','Fe (MPa)'];
   const makeRow=(values,tag)=>{const tr=document.createElement('tr');for(const v of values){const cell=document.createElement(tag);cell.textContent=v;tr.append(cell);}return tr;};
   const head=document.createElement('thead'),body=document.createElement('tbody');head.append(makeRow(headers,'th'));
   for(const r of rows){
    const data=ltb?[r.x_mm,r.h_mm,r.reference_moment_kNm,r.critical_moment_kNm,r.elastic_bending_stress_MPa]:[r.x_mm,r.reference_compression_kN,r.area_mm2,r.elastic_buckling_stress_MPa];
    body.append(makeRow(data.map(v=>v===null?'N/A':Number(v).toFixed(3)),'td'));
   }
   table.append(head,body);table.hidden=false;
  }
  byId('elastic-download').disabled=false;
  context.showResult?.();
 }
 byId('elastic-download').onclick=()=>{
  if(!snapshot)return;
  const heading='GeekCalculus · Elastic member stability (NOT AISC nominal/design strength)\n',trace='\n\nInput and numerical trace\n',say=document.documentElement.lang==='vi'?(toVietnamese??=phraseReplacer(memberPanelVi)):v=>v;
  const report=say(heading)+byId('dg25-output').textContent+say(trace)+JSON.stringify(snapshot,null,2);
  const url=URL.createObjectURL(new Blob([report],{type:'text/plain;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='GeekCalculus-elastic-member-report.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 // Preserve results when a source benchmark runs. Any current input change invalidates
 // the result; checkbox changes only clear result, not the checkbox just selected.
 byId('elastic-current-fields').addEventListener('input',event=>{
  generation++;clearSummary();display('INPUT_REQUIRED · Current inputs changed. Run again.');updateGates()
  if(!event.target.matches('input[type=checkbox]')){
   for(const id of ['elastic-geometry-confirmed','elastic-axial-confirmed','ltb-reference-confirmed'])byId(id).checked=false;
  }
 });
 if(context.crane){
  for(const id of ['dg25-hi','dg25-hj','dg25-bf','dg25-tf','dg25-tw','ltb-depth-stations'])byId(id).readOnly=true;
  byId('elastic-eligibility').title='Current runway section must be prismatic and doubly symmetric.';
 }
function stationInputs(){
 const hI=val('dg25-hi'),hJ=val('dg25-hj'),L=val('dg25-L');
 const common={bf_mm:val('dg25-bf'),tf_mm:val('dg25-tf'),tw_mm:val('dg25-tw')};
 const linked=context.getProfile?.()
 if(linked)return linked.stations.map(r=>({...r,...common}))
 const stations=[{x_mm:0,h_mm:hI,...common},{x_mm:L,h_mm:hJ,...common}]; checkCraneGeometry(stations); return stations;
}
async function solve(input){
 const m=await solverModule();
 return m.solveNonprismaticElasticBuckling(input);
}
async function runClicked(fn,benchmark=false){
benchmark?benchDisplay('Computing…'):display('Computing…');
 const token=benchmark?++benchmarkGeneration:++generation; if(!benchmark)clearSummary();
 try{if(!benchmark)assertEligible(); await fn(token)}catch(e){if(token===(benchmark?benchmarkGeneration:generation)){(benchmark?benchDisplay:display)('INPUT_REQUIRED / NOT_VERIFIED: '+e.message);if(!benchmark)clearSummary();}}
}
byId('dg25-copy-current').onclick=()=>{
 try{
  if(context.getProfile?.()){syncMember();return}
  assertEligible(false);
  const geometry=context.getGeometry();
  for(const [id,key] of [['dg25-hi','h_mm'],['dg25-hj','h_mm'],['dg25-bf','bf_mm'],['dg25-tf','tf_mm'],['dg25-tw','tw_mm']]){
   const n=geometry[key]; if(!Number.isFinite(n)||n<=0)throw Error('Review parent geometry: '+key);
   if(context.writeNumber)context.writeNumber(byId(id),n);else byId(id).value=String(n);
  }
  byId('dg25-braces').value=''; byId('ltb-depth-stations').value='';
  invalidate('INPUT_REQUIRED · Copied current equal-flange section. Enter actual member length, geometry and loads.');
 }catch(error){invalidate('INPUT_REQUIRED: '+error.message)}
};
byId('dg25-run-eigen').onclick=()=>runClicked(async token=>{
 const e=material();if(!Number.isFinite(e)||e<=0)throw Error('E must be a positive numeric value (MPa)');
 if(advanced&&(!byId('dg25-end-i').value||!byId('dg25-end-j').value))throw Error('Confirm both flexural buckling end conditions.')
 const braces=linked()?[]:byId('dg25-braces').value.trim().split(/[;,\s]+/).filter(Boolean).map(x=>Number(x));
 const input={
  stations:stationInputs(),e_mpa:e,axis:byId('dg25-axis').value,
  end_i:byId('dg25-end-i').value,end_j:byId('dg25-end-j').value,
  braces_mm:braces,elements:val('dg25-elements')
 };
 const result=await solve(input);
 if(token!==generation)return;
 setResult('Uniform compression · '+result.axis,'Pcr',result.pcr_kN.toFixed(3)+' kN',input,result);
 display('ELASTIC_EIGENVALUE_ONLY / REVIEW_REQUIRED\nPlane: '+result.axis+'\nPcr = '+result.pcr_kN.toFixed(3)+' kN\nElements = '+result.elements+
 '\nIterations = '+result.iterations+'; converged = '+result.converged+
 '\nImportant: Pcr is an elastic eigenvalue, NOT an AISC nominal/design compression strength.\n'+result.limitations.join('\n'));
});
byId('dg25-run-variable').onclick=()=>runClicked(async token=>{
 if(!byId('elastic-axial-confirmed').checked)throw Error('Confirm the reference axial load pattern');
 const stations=stationInputs(),e=material();
 const profile=referenceText('dg25-axial-profile').trim().split(';').map(part=>{
  const fields=part.split(':').map(v=>v.trim());
  if(fields.length!==2||fields.some(v=>v===''||!Number.isFinite(Number(v))))throw Error('Enter x_mm:compression_kN pairs separated by semicolons');
  return {x_mm:Number(fields[0]),compression_kN:Number(fields[1])};
 });
 if(advanced&&(!byId('dg25-end-i').value||!byId('dg25-end-j').value))throw Error('Confirm both flexural buckling end conditions.')
 const braces=linked()?[]:byId('dg25-braces').value.trim().split(/[;,\s]+/).filter(Boolean).map(Number);
 const input={
  stations,e_mpa:e,axis:byId('dg25-axis').value,end_i:byId('dg25-end-i').value,end_j:byId('dg25-end-j').value,
  braces_mm:braces,elements:val('dg25-elements'),reference_axial_stations:profile
 };
 const result=(await solverModule()).solveNonprismaticVariableAxialBuckling(input);
 if(token!==generation)return;
 setResult('Variable compression · '+result.axis,'γe',result.gamma_e.toFixed(context.displayDigits??5),input,result);
 display('ELASTIC_EIGENVALUE_ONLY / REVIEW_REQUIRED\nPlane: '+result.axis+'\nγe = '+result.gamma_e.toFixed(context.displayDigits??5)+' (dimensionless)\nElements = '+result.elements+
 '\nElastic reference stress at input geometry/load stations (not Fcr):\n'+result.station_elastic_stress.map(row=>
  'x = '+row.x_mm.toFixed(context.displayDigits??2)+' mm; Nref = '+row.reference_compression_kN.toFixed(3)+' kN; Fe = '+(row.elastic_buckling_stress_MPa===null?'N/A (zero compression)':row.elastic_buckling_stress_MPa.toFixed(3)+' MPa')).join('\n')+
 '\n'+result.limitations.join('\n'));
});
function ltbRows(id,fields,optional=false){
 const raw=referenceText(id).trim();if(!raw&&optional)return [];
 if(!raw)throw Error('Enter '+id);
 return raw.split(';').map(row=>{
  const vals=row.split(':').map(v=>v.trim());
  if(vals.length!==fields.length||vals.some(v=>!v))throw Error('Invalid row in '+id+': '+row);
  return Object.fromEntries(fields.map((k,i)=>{
   const v=k==='type'?vals[i].toUpperCase():Number(vals[i]);
   if(k!=='type'&&!Number.isFinite(v))throw Error('Invalid number in '+id);
   return [k,v];
  }));
 });
}
async function ltbModule(){return await import('./nonprismatic-ltb.mjs')}
byId('ltb-run').onclick=()=>runClicked(async token=>{
 if(advanced&&(!byId('ltb-end-i').value||!byId('ltb-end-j').value))throw Error('Confirm both LTB end conditions.')
 if(linked()&&!byId('independent-ref').checked&&!linked().trace?.pure)throw Error('A separate pure-bending reference is required.')
 const e=material(),g=context.getMaterial().g_mpa;
 const L=val('dg25-L'),common={bf_mm:val('dg25-bf'),tf_mm:val('dg25-tf'),tw_mm:val('dg25-tw')};
 const depthRows=ltbRows('ltb-depth-stations',['x_mm','h_mm'],true);
 const stations=depthRows.length?depthRows.map(r=>({...r,...common})):stationInputs();
 checkCraneGeometry(stations);
 if(stations[0].x_mm!==0||stations.at(-1).x_mm!==L)throw Error('LTB depth profile must span 0 to the member length L');
 const count=val('dg25-elements');
 const input={stations,e_mpa:e,g_mpa:g,element_count:count,
  moment_stations:ltbRows('ltb-moment-stations',['x_mm','moment_kNm']),
  end_i:byId('ltb-end-i').value,end_j:byId('ltb-end-j').value,
  braces:linked()?[]:ltbRows('ltb-braces',['x_mm','type'],true),
  point_loads:ltbRows('ltb-point-loads',['x_mm','force_kN','height_mm'],true),
  distributed_load_stations:ltbRows('ltb-distributed-loads',['x_mm','q_kNm','height_mm'],true),
  reference_confirmed:byId('ltb-reference-confirmed').checked};
 const {solveNonprismaticLTB:solve}=await ltbModule(),coarse=solve(input);
 const refinedCount=count<320?Math.min(320,2*count):Math.floor(count/2);
 const refined=solve({...input,element_count:refinedCount});
 const result=refinedCount>count?refined:coarse;
 const delta=100*Math.abs(coarse.gamma_e-refined.gamma_e)/result.gamma_e;
 if(token!==generation)return;
 setResult('Elastic lateral-torsional buckling', 'γe · max |Mcr|',result.gamma_e.toFixed(context.displayDigits??6)+' · '+result.critical_moment_max_kNm.toFixed(3)+' kN·m',{...input,element_count:refinedCount>count?refinedCount:count},{...result,mesh_difference_percent:delta,mesh_comparison:{coarse_elements:coarse.elements,refined_elements:refined.elements}});
 display('ELASTIC_LTB_ONLY / REVIEW_REQUIRED'+(delta>0.5?' / MESH_REFINEMENT_REQUIRED':'')+
  '\nγe,LTB = '+result.gamma_e.toFixed(context.displayDigits??6)+' (dimensionless)\nmax |Mcr| = '+result.critical_moment_max_kNm.toFixed(3)+' kN·m'+
  '\nMesh '+coarse.elements+' → '+refined.elements+' elements; difference '+delta.toFixed(context.displayDigits??4)+'% (target ≤ 0.5%)'+
  '\nCritical eigenmode residual = '+result.mode_residual.toExponential(3)+
  '\nStation | h (mm) | Mref (kN·m) | Mcr (kN·m, signed) | Fe,LTB (MPa)\n'+
  result.station_results.map(r=>[r.x_mm.toFixed(context.displayDigits??2),r.h_mm.toFixed(context.displayDigits??2),r.reference_moment_kNm.toFixed(3),r.critical_moment_kNm.toFixed(3),r.elastic_bending_stress_MPa===null?'N/A':r.elastic_bending_stress_MPa.toFixed(3)].join(' | ')).join('\n')+
  '\n'+result.limitations.join('\n'));
});
byId('ltb-benchmark').onclick=()=>runClicked(async token=>{
 const {solveNonprismaticLTB:solve}=await ltbModule(),lines=['Published verification: LTBWTB (2025), Tables 1, 3, 5 — elastic point load with height above/at/below shear centre','L (mm) | Height (mm) | GeekCalculus Pcr (kN) | Published Ritz / shell FEA (kN) | Max error'];
 const refs=[[6000,[[48.3,48.3],[69.9,68.5],[100.4,99.6]]],[8000,[[27.3,27.3],[36.9,36.5],[49.5,49.3]]]];
 for(const [L,expected] of refs)for(const [i,height_mm] of [-144.65,0,144.65].entries()){
  const section=(x_mm,h_mm)=>({x_mm,h_mm,bf_mm:150,tf_mm:10.7,tw_mm:7.1});
  const r=solve({stations:[section(0,240),section(L/2,300),section(L,240)],e_mpa:210000,g_mpa:210000/2.6,element_count:64,
   reference_confirmed:true,moment_stations:[{x_mm:0,moment_kNm:0},{x_mm:L/2,moment_kNm:L/4000},{x_mm:L,moment_kNm:0}],
   point_loads:[{x_mm:L/2,force_kN:1,height_mm}]});
  const err=100*Math.max(...expected[i].map(v=>Math.abs(r.gamma_e-v)/v));
  lines.push([L,height_mm,r.gamma_e.toFixed(3),expected[i].join(' / '),err.toFixed(context.displayDigits??2)+'%'].join(' | '));
 }
 if(token===benchmarkGeneration)benchDisplay(lines.join('\n')+'\nELASTIC_LTB_ONLY / REVIEW_REQUIRED. Source DOI: 10.3390/app15137572. Independent elastic benchmark, not DG25 nominal strength.');
},true);
byId('dg25-run-example52').onclick=()=>runClicked(async token=>{
 const inch=25.4,ksi=6.894757293168361,kipToKN=4.4482216152605;
 const ref={fy_ksi:55,e_ksi:29000,L_in:144,deep_web_in:24,small_web_in:12,bf_in:6,tf_in:.25,tw_in:.125};
 const common={bf_mm:ref.bf_in*inch,tf_mm:ref.tf_in*inch,tw_mm:ref.tw_in*inch};
 const make=(x,web)=>({x_mm:x*inch,h_mm:(web+2*ref.tf_in)*inch,...common});
 const all=[make(0,12),make(144,24)];
 const output=await solve({stations:all,e_mpa:ref.e_ksi*ksi,axis:'major',end_i:'PINNED',end_j:'PINNED',elements:96});
 // 90 inch simple lateral brace: only out-of-plane weak-axis, so the
 // major-axis in-plane example must NOT be assigned this brace.
 const weak=await solve({stations:all,e_mpa:ref.e_ksi*ksi,axis:'minor',end_i:'PINNED',end_j:'PINNED',braces_mm:[90*inch],elements:96});
 const lower=await solve({stations:[make(0,12),make(90,19.5)],e_mpa:ref.e_ksi*ksi,axis:'minor',end_i:'PINNED',end_j:'PINNED',elements:64});
 const pexKip=output.pcr_kN/kipToKN,weakKip=weak.pcr_kN/kipToKN,lowerKip=lower.pcr_kN/kipToKN;
 const benchmark=await (await import('./dg25-example52-compression.mjs')).calculateDG25Example52Compression({elements:96});
 const tolPct=Math.abs(pexKip-3980)/3980*100;
 if(token===benchmarkGeneration)benchDisplay('AISC DG25 1st ed., Example 5.2 — Tapered Column with Simple Bracing\n'+
  'Material: Fy=55 ksi; E=29,000 ksi · independent of current input preset\n'+
  'In-plane elastic Pex (successive approximations, published): 3,980 kip\n'+
  'GeekCalculus FEM Pex: '+pexKip.toFixed(context.displayDigits??2)+' kip ('+output.pcr_kN.toFixed(context.displayDigits??2)+' kN)\n'+
  'Difference vs publication: '+tolPct.toFixed(3)+'%\n'+
  'Out-of-plane reference for isolated lower 90 in. segment (Eq 5.3-11): 318 kip\n'+
  'FEM isolated lower 90-in PIN-PIN segment: '+lowerKip.toFixed(context.displayDigits??2)+' kip (direct DG25 comparison)\n'+
  'FEM full column, continuous rotation across brace at 90 in.: '+weakKip.toFixed(context.displayDigits??2)+' kip (different model, not comparable to 318)\n'+
  'Compression benchmark nominal Pn (major / lower / upper): '+
   benchmark.planes.in_plane.critical.Pn_kip.toFixed(context.displayDigits??2)+' / '+
   benchmark.planes.out_of_plane_lower.critical.Pn_kip.toFixed(context.displayDigits??2)+' / '+
   benchmark.planes.out_of_plane_upper.critical.Pn_kip.toFixed(context.displayDigits??2)+' kip; AISC published: 168 / 139 / 158 kip\n'+
  'Qs·Qa critical lower: '+benchmark.planes.out_of_plane_lower.critical.Q.toFixed(context.displayDigits??4)+
   '; governing: '+benchmark.governing+
   '; D/C LRFD='+benchmark.design_utilization.LRFD.toFixed(context.displayDigits??4)+
   ', ASD='+benchmark.design_utilization.ASD.toFixed(context.displayDigits??4)+
   ' (published 0.0903 / 0.0901)\n'+
  'Scope: elastic flexural buckling ONLY. Section Q, compression design, torsion and overall AISC member PASS not established.\n'+
  'Source: DG25 first edition, Example 5.2, pp. 38–48.');
},true);
byId('dg25-run-example53').onclick=()=>runClicked(async token=>{
 const m=await import('./dg25-example53-ltb.mjs');
 const method=context.getMethod();
 const loads=method==='LRFD'?{moment_mid_kipin:560,moment_deep_kipin:1120}:{moment_mid_kipin:375,moment_deep_kipin:750};
 const r=m.calculateDG25Example53LowerLTB({...m.DG25_EXAMPLE_53_LOWER,...loads,method});
 if(token===benchmarkGeneration)benchDisplay('AISC DG25 1st ed. — Example 5.3, lower unbraced length, deep end\n'+
  'Method: '+method+' · material Fy=55 ksi, E=29,000 ksi (publication)\n'+
  'Cb='+r.intermediate.cb_stress.toFixed(context.displayDigits??4)+'; Rpg='+r.intermediate.r_pg.toFixed(context.displayDigits??4)+'; FeLTB='+r.intermediate.fe_ltb_cb1_ksi.toFixed(3)+' ksi\n'+
  'Mn LTB='+r.result.mn_ltb_kipin.toFixed(context.displayDigits??2)+' kip-in · D/C='+r.result.dc_ltb.toFixed(context.displayDigits??4)+'\n'+
  'Mn FLB='+r.result.mn_flb_kipin.toFixed(context.displayDigits??2)+' kip-in · D/C='+r.result.dc_flb.toFixed(context.displayDigits??4)+'\n'+
  'Mn tension flange rupture='+r.result.mn_tfr_kipin.toFixed(context.displayDigits??2)+' kip-in · D/C='+r.result.dc_tfr.toFixed(context.displayDigits??4)+'\n'+
  'Governing at tested end: '+r.result.governing_known_limit_state+'; D/C='+r.result.dc_governing_known.toFixed(context.displayDigits??4)+'\n'+
  'REVIEW_REQUIRED: publication example subcase only; not full tapered member verification.');
},true);
 refreshEligibility();
 if(parent)resetMember()
 return {invalidate,refreshEligibility,syncMember,resetMember,dispose(){generation++;benchmarkGeneration++;host.replaceChildren();parent?.replaceChildren();}};
}
