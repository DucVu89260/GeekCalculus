// Undercut and screw anchors: the post-installed procedure of the expansion anchor (ACI 318-19 Chapter 17 with ACI 355.2 product data),
// with the installation limits of their own type and without a product library.
import { expansionAnchor } from './bases.mjs'

/** Upper values of k_c in the SI form: 24 and 30 in inch-pound units. */
const KC_CRACKED = 10; const KC_UNCRACKED = 12.6
const LIMITS = ['ACI 318-19 không có bản gốc để đối chiếu. Mục 17.3.4 (vít neo) đọc trong tài liệu tóm tắt của ICC; giới hạn k_{c} ≤ 10 (17.6.2.2), khoảng cách và mép nhỏ nhất (17.9.2), chiều sâu chôn (17.9.4) và khoảng cách mép tới hạn (17.9.5) được lập trình theo văn bản đã biết của tiêu chuẩn, phải đối chiếu với bản gốc trước khi phát hành hồ sơ.', 'No original copy of ACI 318-19 was available. Section 17.3.4 (screw anchors) was read in a summary published by ICC; the limit k_{c} ≤ 10 (17.6.2.2), the smallest spacing and edge distance (17.9.2), the embedment (17.9.4) and the critical edge distance (17.9.5) are programmed from the known text of the code and must be compared with an original before the report is issued.']
const DROP = new Set(['rod.product', 'rod.type', 'rod.sleeve'])
function variant({ id, type, title, scope, basis, change, defaults, cases, note }) {
  const sections = expansionAnchor.sections.map(s => ({ ...s, fields: s.fields.filter(f => !DROP.has(f.key)).map(f => { const c = change[f.key] ?? {}; const d = defaults[f.key]; return { ...f, ...c, ...(d === undefined ? {} : { value: d }) } }) }))
  const fixed = i => ({ ...i, rod: { ...i.rod, product: '', type, sleeve: false } })
  return {
    ...expansionAnchor, id, title, scope, basis, sections, cases,
    // The rules of the expansion anchor, and no area from the ISO thread: the product gives A_se, or both N_sa and V_sa. The anchor ends inside the member.
    geometryErrors: i => [...new Set([...(i.rod.Ase > 0 || (i.rod.Nsa > 0 && i.rod.Vsa > 0) ? [] : ['rod.Ase']), ...expansionAnchor.geometryErrors(fixed(i)), ...(i.rod.hef >= i.conc.h ? ['rod.hef'] : [])])],
    run(ctx, i, load) {
      const out = expansionAnchor.run(ctx, fixed(i), load); const { kc, kuncr } = i.rod
      // 24 (SI 10) is the coefficient of cast-in anchors; the largest k_uncr seen in a report is 30 (SI 12.6).
      if (i.conc.cracked) ctx.rule('kcMax', ['k_{c} ≤ 10 cho bê tông nứt (dạng SI, giá trị của neo chôn sẵn)', 'k_{c} ≤ 10 for cracked concrete (SI form, the value of cast-in anchors)'], kc, KC_CRACKED, 'max', 'ACI 318-19 17.6.2.2', '')
      else if (kuncr > KC_UNCRACKED) ctx.review('kcUncracked', 'anchor', ['k_{c} cho bê tông không nứt', 'k_{c} for uncracked concrete'], ['k_{c} đã nhập lớn hơn 12,6, tức 30 theo đơn vị inch-pound, là giá trị lớn nhất cho bê tông không nứt đã đọc được trong tài liệu công khai. Kiểm tra lại đơn vị: công thức ở đây dùng dạng SI (24 inch-pound tương ứng 10).', 'The entered k_{c} is above 12.6, which is 30 in inch-pound units, the largest value for uncracked concrete found in public documents. Check the units: the formula here is the SI form (24 in inch-pound units is 10).'])
      ctx.note(...note); ctx.note(...LIMITS); return out
    },
    figure: (i, r, vi) => expansionAnchor.figure(fixed(i), r, vi),
  }
}

export const undercutAnchor = variant({
  id: 'undercut_anchor', type: 'UNDERCUT', title: ['Neo khóa cơ học dưới đáy', 'Undercut anchors'],
  scope: ['Nhóm neo lắp sau khóa cơ học vào phần khoét mở rộng ở đáy lỗ (khoét trước hoặc tự khoét) chịu kéo N, cắt V theo phương x và mô men M trong mặt phẳng x. Cấp neo, k_{c}, kéo tuột và thép lấy từ báo cáo đánh giá sản phẩm theo ACI 355.2. Bản thép coi là cứng.', 'Post-installed anchors that lock into an undercut at the bottom of the hole (pre-drilled or self-undercutting) under tension N, shear V along x and moment M in the x plane. Anchor category, k_{c}, pullout and steel data come from the evaluation report of the product to ACI 355.2. The attachment is taken as rigid.'],
  basis: ['ACI 318-19 Chương 17 (dạng SI) cho neo lắp sau, hệ số φ khi không có cốt thép bổ sung. Số liệu sản phẩm theo ACI 355.2, nhập tay: chưa có thư viện sản phẩm cho loại neo này.', 'ACI 318-19 Chapter 17 (SI form) for post-installed anchors, φ factors without supplementary reinforcement. Product data to ACI 355.2, entered by hand: there is no product library for this type yet.'],
  change: {
    'rod.d': { label: ['Đường kính neo d_{a} (đường kính ngoài tại mặt cắt chịu cắt)', 'Anchor diameter d_{a} (outside diameter at the shear plane)'] },
    'rod.Ase': { label: ['A_{se} theo sản phẩm (mm²)', 'A_{se} of the product (mm²)'] },
    'rod.cac': { label: ['Khoảng cách mép tới hạn c_{ac} (0: 2,5h_{ef})', 'Critical edge distance c_{ac} (0: 2.5h_{ef})'] },
  },
  defaults: { 'rod.d': 16, 'rod.Ase': 157, 'rod.hef': 125, 'rod.noPullout': true }, cases: [{ N: 28, V: 9 }],
  note: ['Neo khóa dưới đáy: khi không có số liệu sản phẩm, khoảng cách mép tới hạn lấy 2,5h_{ef} (ACI 318-19 17.9.5) và khoảng cách mép nhỏ nhất 6d_{a} (17.9.2). Kéo tuột chỉ được bỏ qua khi báo cáo sản phẩm ghi rõ; k_{c} lớn hơn 7 chỉ dùng khi báo cáo cho giá trị đó. Thân neo có ống lót qua mặt cắt: V_{sa} phải lấy từ thử nghiệm của sản phẩm.', 'Undercut anchors: without product data the critical edge distance is 2.5h_{ef} (ACI 318-19 17.9.5) and the smallest edge distance 6d_{a} (17.9.2). Pullout may be left out only where the product report says so; k_{c} above 7 only where the report gives it. Where a sleeve crosses the shear plane, V_{sa} must come from tests of the product.'],
})

export const screwAnchor = variant({
  id: 'screw_anchor', type: 'SCREW', title: ['Vít neo bê tông', 'Concrete screw anchors'],
  scope: ['Nhóm vít neo bê tông lắp sau (ren tự cắt vào thành lỗ khoan) chịu kéo N, cắt V theo phương x và mô men M trong mặt phẳng x. Chiều sâu chôn hiệu quả h_{ef}, thép N_{sa} và V_{sa}, kéo tuột và cấp neo lấy từ báo cáo đánh giá sản phẩm theo ACI 355.2. Bản thép coi là cứng.', 'Post-installed concrete screw anchors (threads cut into the wall of the drilled hole) under tension N, shear V along x and moment M in the x plane. The effective embedment h_{ef}, steel N_{sa} and V_{sa}, pullout and anchor category come from the evaluation report of the product to ACI 355.2. The attachment is taken as rigid.'],
  basis: ['ACI 318-19 Chương 17 (dạng SI) cho vít neo, hệ số φ khi không có cốt thép bổ sung. Số liệu sản phẩm theo ACI 355.2, nhập tay: chưa có thư viện sản phẩm cho loại neo này.', 'ACI 318-19 Chapter 17 (SI form) for screw anchors, φ factors without supplementary reinforcement. Product data to ACI 355.2, entered by hand: there is no product library for this type yet.'],
  change: {
    'rod.d': { label: ['Đường kính danh nghĩa của vít d_{a}', 'Nominal screw diameter d_{a}'] },
    'rod.Ase': { label: ['A_{se} theo sản phẩm (mm², 0 khi đã nhập N_{sa} và V_{sa})', 'A_{se} of the product (mm², 0 where N_{sa} and V_{sa} are entered)'] },
    'rod.Nsa': { label: ['Kéo đứt thép N_{sa} theo sản phẩm (kN)', 'Steel tension N_{sa} of the product (kN)'] },
    'rod.Vsa': { label: ['Cắt thép V_{sa} theo sản phẩm (kN)', 'Steel shear V_{sa} of the product (kN)'] },
    'rod.hef': { label: ['Chiều sâu chôn hiệu quả h_{ef} theo báo cáo sản phẩm', 'Effective embedment h_{ef} from the product report'] },
  },
  defaults: { 'rod.d': 12, 'rod.Ase': 0, 'rod.Nsa': 60, 'rod.Vsa': 30, 'rod.fy': 640, 'rod.fu': 800, 'rod.ductile': false, 'rod.hef': 80, 'rod.Npcr': 12, 'rod.Npun': 20, sx: 120, sy: 120 }, cases: [{ N: 14, V: 8 }],
  note: ['Vít neo: phương pháp vỡ bê tông của ACI 318-19 chỉ áp dụng khi 5d_{a} ≤ h_{ef} ≤ 10d_{a} và h_{ef} ≥ 38 mm (17.3.4); h_{ef} nhỏ hơn chiều sâu vặn danh nghĩa và phải lấy từ báo cáo sản phẩm. Thép vít tôi cứng coi là không dẻo; N_{sa} và V_{sa} lấy từ thử nghiệm của sản phẩm. Khi không có số liệu sản phẩm: khoảng cách mép tới hạn 4h_{ef}, mép nhỏ nhất 6d_{a}, khoảng cách neo không nhỏ hơn 0,6h_{ef} và 6d_{a}.', 'Screw anchors: the concrete breakout method of ACI 318-19 applies only for 5d_{a} ≤ h_{ef} ≤ 10d_{a} and h_{ef} ≥ 38 mm (17.3.4); h_{ef} is less than the nominal embedment and must come from the product report. Hardened screw steel is taken as not ductile; N_{sa} and V_{sa} come from tests of the product. Without product data: critical edge distance 4h_{ef}, smallest edge 6d_{a}, spacing not less than 0.6h_{ef} and 6d_{a}.'],
})
