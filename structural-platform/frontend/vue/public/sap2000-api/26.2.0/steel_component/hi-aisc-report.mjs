// AISC 360-10 calculation report for symmetric I/H members, one language per document.
// Values come from the member kernel. The substitution line is generated from the printed formula,
// so both always describe the same operation. No DOM access: the tests evaluate every substitution.
import {reasonVi} from './hi-report-reasons.mjs'

const finite=Number.isFinite
/** Five or more significant digits, so a reviewer can repeat each step by hand. */
export function num(x){
  if(!finite(x))return '—'
  const a=Math.abs(x)
  if(a!==0&&(a>=1e7||a<1e-3)){
    const [m,e]=x.toExponential(4).split('e')
    return m.replace('-','−')+'\\times10^{'+Number(e)+'}'
  }
  const s=a&&a<1?String(Number(x.toPrecision(5))):x.toFixed(a>=1000?1:a>=100?2:a>=1?3:4)
  return (s.includes('.')?s.replace(/\.?0+$/,''):s).replace('-','−')
}
export const ratio=x=>!finite(x)?'—':x>1&&x<1.0005||x<1&&x>.9995?x.toFixed(6):x.toFixed(3)

const R=String.raw
const KNM='⟦*10^{-6}⟧',KN='⟦*10^{-3}⟧'

export function buildAiscReport({input,result,section:p,lang,source=null,changes=[],elastic=null}){
  const vi=lang==='vi',t=(en,vn)=>vi?vn:en
  const {section:s,material:m,member:l,forces:f}=input
  const c=result.classification,states=result.limit_states,lrfd=result.mode==='LRFD'
  const symbols=new Map(),used=new Map()
  const sections=[]
  let rows
  const open=title=>{rows=[];sections.push({kind:'calc',title,rows})}
  const text=(value,strong=false)=>rows.push({kind:'text',text:value,strong})
  const def=(key,tex,value,meaning,unit='')=>{symbols.set(key,{tex,value});if(meaning)used.set(key,{tex,meaning,unit})}
  const lookup=key=>{const x=symbols.get(key);if(!x)throw Error('Undefined report symbol '+key);return x}
  const formula=template=>template.replace(/⟦.*?⟧/g,'').replace(/(\d)\*(?=\d)/g,R`$1\times `).replace(/<(\w+)>(\^?)/g,(_,k,power)=>{
    const {tex}=lookup(k)
    return power&&/^[^(]*\//.test(tex)?'('+tex+')^':tex+' '+power
  }).replaceAll('*',R`\,`)
  const substitute=template=>template.replace(/[⟦⟧]/g,'').replace(/<(\w+)>/g,(_,k)=>{
    const v=lookup(k).value,n=num(v)
    return n.includes('times')||v<0?'('+n+')':n
  }).replaceAll('*',R`\times `)
  /** One calculated quantity. Its symbol becomes available to the rows below. */
  function calc(key,tex,name,template,value,unit,clause,note){
    if(!finite(value))return
    def(key,tex,value)
    rows.push({kind:'calc',key,name,tex:(/^[^(/]*\//.test(tex)?'':tex+' = ')+formula(template),sub:/<\w+>/.test(template)?substitute(template):null,value,unit,clause,note})
  }
  function given(key,tex,name,value,unit,clause,note){
    if(!finite(value))return
    def(key,tex,value)
    rows.push({kind:'calc',key,name,tex,sub:null,value,unit,clause,note})
  }
  /** A comparison that selects a branch or accepts a limit. */
  function check(a,op,b,conclusion,clause,ok=null){
    rows.push({kind:'check',tex:lookup(a).tex+' = '+num(lookup(a).value)+' '+op+' '+(typeof b==='number'?num(b):lookup(b).tex+' = '+num(lookup(b).value)),text:conclusion,clause,ok})
  }
  const why=(state,fallback)=>{
    const reason=state?.reason||''
    return vi?reasonVi(reason,state?.clause||fallback):reason||'Review required.'
  }
  const blocked=state=>text(t('Not calculated: ','Chưa tính được: ')+why(state),true)
  const ready=state=>state&&finite(state.nominal)&&finite(state.available)&&!['INPUT_REQUIRED','REVIEW_REQUIRED'].includes(state.status)
  function design(key,tex,nominalKey,state,unit,clause,name){
    const shearException=state.trace?.factor_key==='SHEAR_ROLLED_G21A'
    const factor=lrfd?(shearException?1:.9):(shearException?1.5:1.67)
    symbols.set('factor',{tex:lrfd?R`\phi`:R`\Omega`,value:factor})
    calc(key,tex,name,lrfd?`<factor>*<${nominalKey}>`:R`\frac{<${nominalKey}>}{<factor>}`,state.available,unit,clause)
  }
  const demandRow=(name,tex,demand,capacityKey,clause)=>{
    const cap=lookup(capacityKey)
    const dc=demand/cap.value
    rows.push({kind:'dc',name,tex:R`\frac{`+tex+'}{'+cap.tex+'}',sub:R`\frac{`+num(demand)+'}{'+num(cap.value)+'}',value:dc,clause,ok:dc<=1})
  }

  // Inputs shared by every chapter.
  const d=s.h_mm,bf=s.bf_mm,tw=s.tw_mm,tf=s.tf_mm,hw=c.hw,E=m.e_mpa,Fy=m.fy_mpa,G=l.g_mpa,ho=d-tf
  def('d','d',d,t('Overall depth','Chiều cao toàn tiết diện'),'mm')
  def('bf','b_f',bf,t('Flange width','Bề rộng bản cánh'),'mm')
  def('tw','t_w',tw,t('Web thickness','Chiều dày bản bụng'),'mm')
  def('tf','t_f',tf,t('Flange thickness','Chiều dày bản cánh'),'mm')
  def('Fy','F_y',Fy,t('Specified minimum yield stress','Giới hạn chảy tiêu chuẩn'),'MPa')
  def('E','E',E,t('Modulus of elasticity','Mô đun đàn hồi'),'MPa')
  if(finite(G))def('G','G',G,t('Shear modulus','Mô đun trượt'),'MPa')
  used.set('factor',{tex:lrfd?R`\phi`:R`\Omega`,meaning:lrfd?t('Resistance factor (LRFD)','Hệ số sức kháng (LRFD)'):t('Safety factor (ASD)','Hệ số an toàn (ASD)'),unit:''})

  const N=f.axial_kN,Mx=f.moment_x_kNm,My=f.moment_y_kNm,Vx=f.shear_x_kN,Vy=f.shear_y_kN
  const Pr=Math.abs(N),comp=states.compression,tens=states.tension,major=states.major_flexure,minor=states.minor_flexure
  const web=states.shear_web,flange=states.shear_flange,h1=states.interaction,limits13=states.proportion_limits

  // 1. Design basis
  const status=result.member_compliance?.status||result.overall_status
  const verdict={PASS:t('SATISFACTORY','ĐẠT'),FAIL:t('NOT SATISFACTORY','KHÔNG ĐẠT')}[status]||t('REVIEW REQUIRED','CẦN RÀ SOÁT')
  const basis=[
    t('Design standard: ANSI/AISC 360-10, Specification for Structural Steel Buildings.','Tiêu chuẩn thiết kế: ANSI/AISC 360-10 (Specification for Structural Steel Buildings).'),
    lrfd?t('Design method: LRFD. Required strength from LRFD load combinations; design strength φRn (B3.3).','Phương pháp thiết kế: LRFD. Nội lực lấy từ tổ hợp tải trọng LRFD; sức kháng thiết kế φRn (B3.3).')
      :t('Design method: ASD. Required strength from ASD load combinations; allowable strength Rn/Ω (B3.4).','Phương pháp thiết kế: ASD. Nội lực lấy từ tổ hợp tải trọng ASD; sức kháng cho phép Rn/Ω (B3.4).'),
    lrfd?t('Resistance factors: φ = 0.90 for flexure (F1), compression (E1), tension yielding (D2) and shear (G1).','Hệ số sức kháng: φ = 0.90 cho uốn (F1), nén (E1), kéo chảy dẻo (D2) và cắt (G1).')
      :t('Safety factors: Ω = 1.67 for flexure (F1), compression (E1), tension yielding (D2) and shear (G1).','Hệ số an toàn: Ω = 1.67 cho uốn (F1), nén (E1), kéo chảy dẻo (D2) và cắt (G1).'),
    t('Section: welded built-up, doubly symmetric I/H, one steel grade, rectangular plates, gross section.','Tiết diện: chữ I/H tổ hợp hàn, đối xứng hai trục, cùng một loại thép, bản chữ nhật, tính với tiết diện nguyên.'),
    t('Required strengths are taken from an external second-order Direct Analysis (C2), hence K = 1 (C3). This report does not verify the structural model.','Nội lực lấy từ phân tích trực tiếp bậc hai bên ngoài (C2), do đó K = 1 (C3). Thuyết minh này không kiểm tra mô hình kết cấu.'),
    ...(lrfd?[]:[t('For ASD, C2.1(4) requires the analysis at 1.6 times the ASD combinations, with the results divided by 1.6.','Với ASD, C2.1(4) yêu cầu phân tích với 1.6 lần tổ hợp ASD rồi chia kết quả cho 1.6.')]),
    t('Not covered: bolt holes and net section, connections, concentrated forces (J10), torsion, web openings, fatigue and serviceability.','Không bao gồm: lỗ bu lông và tiết diện thực, liên kết, lực tập trung (J10), xoắn, lỗ khoét bụng, mỏi và trạng thái giới hạn sử dụng.'),
  ]

  // 2. Section properties
  open(t('Section properties','Đặc trưng hình học tiết diện'))
  calc('h','h',t('Clear web height','Chiều cao thông thủy bản bụng'),R`<d>-2*<tf>`,hw,'mm','B4.1b')
  calc('ho','h_o',t('Distance between flange centroids','Khoảng cách trọng tâm hai bản cánh'),R`<d>-<tf>`,ho,'mm','F2.2')
  calc('Ag','A_g',t('Gross area','Diện tích tiết diện nguyên'),R`2*<bf>*<tf>+<h>*<tw>`,p.area_mm2,'mm²','B4.3a')
  calc('Ix','I_x',t('Moment of inertia about x','Mô men quán tính đối với trục x'),R`\frac{<bf>*<d>^3-(<bf>-<tw>)*<h>^3}{12}`,p.ix_mm4,'mm⁴','—')
  calc('Iy','I_y',t('Moment of inertia about y','Mô men quán tính đối với trục y'),R`\frac{2*<tf>*<bf>^3+<h>*<tw>^3}{12}`,p.iy_mm4,'mm⁴','—')
  calc('Sx','S_x',t('Elastic section modulus about x','Mô men kháng uốn đàn hồi trục x'),R`\frac{2*<Ix>}{<d>}`,p.sx_mm3,'mm³','—')
  calc('Sy','S_y',t('Elastic section modulus about y','Mô men kháng uốn đàn hồi trục y'),R`\frac{2*<Iy>}{<bf>}`,p.sy_mm3,'mm³','—')
  calc('Zx','Z_x',t('Plastic section modulus about x','Mô men kháng uốn dẻo trục x'),R`<bf>*<tf>*<ho>+\frac{<tw>*<h>^2}{4}`,p.zx_mm3,'mm³','—')
  calc('Zy','Z_y',t('Plastic section modulus about y','Mô men kháng uốn dẻo trục y'),R`\frac{<tf>*<bf>^2}{2}+\frac{<h>*<tw>^2}{4}`,p.zy_mm3,'mm³','—')
  calc('rx','r_x',t('Radius of gyration about x','Bán kính quán tính trục x'),R`\sqrt{\frac{<Ix>}{<Ag>}}`,p.rx_mm,'mm','—')
  calc('ry','r_y',t('Radius of gyration about y','Bán kính quán tính trục y'),R`\sqrt{\frac{<Iy>}{<Ag>}}`,p.ry_mm,'mm','—')
  calc('J','J',t('Torsional constant (thin plates)','Hằng số xoắn (bản mỏng)'),R`\frac{2*<bf>*<tf>^3+<ho>*<tw>^3}{3}`,p.torsion_constant_j_mm4,'mm⁴','—')
  calc('Cw','C_w',t('Warping constant','Hằng số xoắn vênh'),R`\frac{<tf>*<bf>^3*<ho>^2}{24}`,p.warping_constant_cw_mm6,'mm⁶','—')

  // 3. Classification
  const lim=c.limits,rolled=c.geometry_model.startsWith('ROLLED')||c.geometry_model.startsWith('SHARP')
  open(t('Classification of cross section (B4)','Phân loại tiết diện (B4)'))
  calc('lf',R`\lambda_f`,t('Flange slenderness','Độ mảnh bản cánh'),R`\frac{<bf>}{2*<tf>}`,c.lf,'','B4.1a')
  calc('lw',R`\lambda_w`,t('Web slenderness','Độ mảnh bản bụng'),R`\frac{<h>}{<tw>}`,c.lw,'','B4.1b')
  calc('kc','k_c',t('Coefficient for slender flange elements','Hệ số cho bản cánh của tiết diện tổ hợp'),R`\min(\max(\frac{4}{\sqrt{<lw>}};0.35);0.76)`,c.kc,'',t('Table B4.1, note [a]','Bảng B4.1, chú thích [a]'))
  text(t('Uniform compression (Table B4.1a)','Nén đều (Bảng B4.1a)'),true)
  const caseNo=n=>t('Case ','Trường hợp ')+n
  if(rolled)calc('lrfa',R`\lambda_{rf}`,t('Flange limit','Giới hạn bản cánh'),R`0.56*\sqrt{\frac{<E>}{<Fy>}}`,c.flangeCompressionLimit,'',caseNo(1))
  else calc('lrfa',R`\lambda_{rf}`,t('Flange limit','Giới hạn bản cánh'),R`0.64*\sqrt{\frac{<kc>*<E>}{<Fy>}}`,c.flangeCompressionLimit,'',caseNo(2))
  const sign=(a,b)=>a<=b?R`\le`:'>'
  check('lf',sign(c.lf,c.flangeCompressionLimit),'lrfa',t('Flange: ','Bản cánh: ')+(c.axialFlange==='SLENDER'?t('slender','bản mảnh'):t('nonslender','bản không mảnh')),caseNo(rolled?1:2))
  calc('lrwa',R`\lambda_{rw}`,t('Web limit','Giới hạn bản bụng'),R`1.49*\sqrt{\frac{<E>}{<Fy>}}`,c.webCompressionLimit,'',caseNo(5))
  check('lw',sign(c.lw,c.webCompressionLimit),'lrwa',t('Web: ','Bản bụng: ')+(c.axialWeb==='SLENDER'?t('slender','bản mảnh'):t('nonslender','bản không mảnh')),caseNo(5))
  text(t('Flexure (Table B4.1b)','Uốn (Bảng B4.1b)'),true)
  const kind=x=>({COMPACT:t('compact','đặc chắc'),NONCOMPACT:t('noncompact','không đặc chắc'),SLENDER:t('slender','mảnh')}[x])
  const branch=(key,x,lp,lr,lpKey,lrKey,label,clause)=>x<=lp?check(key,R`\le`,lpKey,label,clause):check(key,'>',x<=lr?lpKey:lrKey,label,clause)
  calc('lpf',R`\lambda_{pf}`,t('Flange compact limit, both axes','Giới hạn đặc chắc bản cánh, hai trục'),R`0.38*\sqrt{\frac{<E>}{<Fy>}}`,lim.lpFlange,'',caseNo(rolled?10:11)+' / 13')
  if(rolled)calc('lrfx',R`\lambda_{rf,x}`,t('Flange noncompact limit, x axis','Giới hạn không đặc chắc bản cánh, trục x'),R`1.0*\sqrt{\frac{<E>}{<Fy>}}`,lim.lrMajorFlange,'',caseNo(10))
  else calc('lrfx',R`\lambda_{rf,x}`,t('Flange noncompact limit, x axis (FL = 0.7Fy)','Giới hạn không đặc chắc bản cánh, trục x (FL = 0.7Fy)'),R`0.95*\sqrt{\frac{<kc>*<E>}{0.7*<Fy>}}`,lim.lrMajorFlange,'',caseNo(11))
  branch('lf',c.lf,lim.lpFlange,lim.lrMajorFlange,'lpf','lrfx',t('Flange, bending about x: ','Bản cánh, uốn quanh trục x: ')+kind(c.flexureFlange),caseNo(rolled?10:11))
  calc('lrfy',R`\lambda_{rf,y}`,t('Flange noncompact limit, y axis','Giới hạn không đặc chắc bản cánh, trục y'),R`1.0*\sqrt{\frac{<E>}{<Fy>}}`,lim.lrMinorFlange,'',caseNo(13))
  branch('lf',c.lf,lim.lpFlange,lim.lrMinorFlange,'lpf','lrfy',t('Flange, bending about y: ','Bản cánh, uốn quanh trục y: ')+kind(c.minorFlange),caseNo(13))
  calc('lpw',R`\lambda_{pw}`,t('Web compact limit','Giới hạn đặc chắc bản bụng'),R`3.76*\sqrt{\frac{<E>}{<Fy>}}`,lim.lpWeb,'',caseNo(15))
  calc('lrw',R`\lambda_{rw,b}`,t('Web noncompact limit','Giới hạn không đặc chắc bản bụng'),R`5.70*\sqrt{\frac{<E>}{<Fy>}}`,lim.lrWeb,'',caseNo(15))
  branch('lw',c.lw,lim.lpWeb,lim.lrWeb,'lpw','lrw',t('Web: ','Bản bụng: ')+kind(c.flexureWeb)+t('. Major-axis flexure follows Section ','. Uốn quanh trục x tính theo mục ')+c.flexureChapter,caseNo(15))

  // 4. Compression
  open(t('Compressive strength (Chapter E)','Sức kháng nén (Chương E)'))
  if(ready(comp)){
    const a=comp.trace
    for(const axis of ['x','y','z']){
      def('K'+axis,'K_'+axis,a['k'+axis],null)
      def('L'+axis,'L_'+axis,a['l'+axis+'_mm'],{x:t('Unbraced length for buckling about x','Chiều dài không giằng khi mất ổn định quanh trục x'),y:t('Unbraced length for buckling about y','Chiều dài không giằng khi mất ổn định quanh trục y'),z:t('Unbraced length for torsional buckling','Chiều dài không giằng xoắn')}[axis],'mm')
    }
    used.set('Kx',{tex:'K_x,K_y,K_z',meaning:t('Effective length factors, 1.0 under C3','Hệ số chiều dài tính toán, bằng 1.0 theo C3'),unit:''})
    for(const axis of ['x','y'])calc('sl'+axis,`(KL/r)_${axis}`,t('Member slenderness about ','Độ mảnh cấu kiện quanh trục ')+axis,R`\frac{<K${axis}>*<L${axis}>}{<r${axis}>}`,a['k'+axis]*a['l'+axis+'_mm']/p['r'+axis+'_mm'],'','E2')
    const slMax=Math.max(symbols.get('slx').value,symbols.get('sly').value)
    if(slMax>200)text(t('Note: KL/r exceeds 200. The E2 user note recommends KL/r ≤ 200 for compression members; it is not a strength limit.','Ghi chú: KL/r vượt 200. Chú thích của E2 khuyến nghị KL/r ≤ 200 cho cấu kiện chịu nén; đây không phải giới hạn về sức kháng.'))
    for(const axis of ['x','y'])calc('Fe'+axis,`F_{e${axis}}`,t('Elastic flexural buckling stress about ','Ứng suất tới hạn đàn hồi uốn quanh trục ')+axis,R`\frac{\pi^2*<E>}{<sl${axis}>^2}`,a['fe'+axis+'_mpa'],'MPa','E3-4')
    calc('Fez','F_{ez}',t('Elastic torsional buckling stress','Ứng suất tới hạn đàn hồi xoắn'),R`\frac{\frac{\pi^2*<E>*<Cw>}{(<Kz>*<Lz>)^2}+<G>*<J>}{<Ix>+<Iy>}`,a.fez_mpa,'MPa','E4-4')
    const fe=Math.min(a.fex_mpa,a.fey_mpa,a.fez_mpa)
    calc('Fe','F_e',t('Governing elastic buckling stress','Ứng suất tới hạn đàn hồi khống chế'),R`\min(<Fex>;<Fey>;<Fez>)`,fe,'MPa','E3, E4',
      fe===a.fey_mpa?t('Flexural buckling about y governs.','Mất ổn định uốn quanh trục y khống chế.'):fe===a.fex_mpa?t('Flexural buckling about x governs.','Mất ổn định uốn quanh trục x khống chế.'):t('Torsional buckling governs.','Mất ổn định xoắn khống chế.'))
    const slender=c.axial==='SLENDER',built=s.fabrication==='BUILT_UP'
    if(slender){
      text(t('Reduction for slender elements (E7)','Hệ số giảm do bản mảnh (E7)'),true)
      const u=c.lf*Math.sqrt(Fy/(E*(built?c.kc:1)))
      if(c.axialFlange!=='SLENDER')given('Qs','Q_s',t('Flange reduction factor, nonslender flange','Hệ số giảm bản cánh, bản cánh không mảnh'),a.qs,'',built?'E7-7':'E7-4')
      else if(built){
        const mid=u<=1.17
        calc('u','u',t('Flange slenderness parameter','Tham số độ mảnh bản cánh'),R`<lf>*\sqrt{\frac{<Fy>}{<E>*<kc>}}`,u,'','E7.1(b)',mid?'0.64 < u ≤ 1.17':'u > 1.17')
        calc('Qs','Q_s',t('Flange reduction factor','Hệ số giảm bản cánh'),mid?R`1.415-0.65*<u>`:R`\frac{0.90*<E>*<kc>}{<Fy>*<lf>^2}`,a.qs,'',mid?'E7-8':'E7-9')
      }else{
        const mid=u<=1.03
        calc('u','u',t('Flange slenderness parameter','Tham số độ mảnh bản cánh'),R`<lf>*\sqrt{\frac{<Fy>}{<E>}}`,u,'','E7.1(a)',mid?'0.56 < u ≤ 1.03':'u > 1.03')
        calc('Qs','Q_s',t('Flange reduction factor','Hệ số giảm bản cánh'),mid?R`1.415-0.74*<u>`:R`\frac{0.69*<E>}{<Fy>*<lf>^2}`,a.qs,'',mid?'E7-5':'E7-6')
      }
      if(c.axialWeb!=='SLENDER')given('Qa','Q_a',t('Web reduction factor, nonslender web','Hệ số giảm bản bụng, bản bụng không mảnh'),a.qa,'','E7.2')
      else{
        const low=Fy/fe<=2.25
        calc('fq','f',t('Stress f = Fcr calculated with Q = 1','Ứng suất f = Fcr tính với Q = 1'),low?R`0.658^{\frac{<Fy>}{<Fe>}}*<Fy>`:R`0.877*<Fe>`,a.reference_fcr_q1_mpa,'MPa',low?'E7.2(a), E3-2':'E7.2(a), E3-3')
        const threshold=1.49*Math.sqrt(E/a.reference_fcr_q1_mpa)
        calc('lew',R`\lambda_{w,f}`,t('Web slenderness limit at stress f','Giới hạn độ mảnh bản bụng ứng với f'),R`1.49*\sqrt{\frac{<E>}{<fq>}}`,threshold,'','E7.2(a)')
        if(c.lw>=threshold)calc('be','b_e',t('Effective web width','Bề rộng hữu hiệu bản bụng'),R`\min(<h>;1.92*<tw>*\sqrt{\frac{<E>}{<fq>}}*[1-\frac{0.34}{<lw>}*\sqrt{\frac{<E>}{<fq>}}])`,a.effective_web_mm,'mm','E7-17')
        else calc('be','b_e',t('Effective web width, web fully effective','Bề rộng hữu hiệu, bản bụng làm việc toàn bộ'),R`<h>`,a.effective_web_mm,'mm','E7.2(a)')
        calc('Ae','A_e',t('Effective area','Diện tích hữu hiệu'),R`<Ag>-(<h>-<be>)*<tw>`,p.area_mm2-(hw-a.effective_web_mm)*tw,'mm²','E7.2')
        calc('Qa','Q_a',t('Web reduction factor','Hệ số giảm bản bụng'),R`\frac{<Ae>}{<Ag>}`,a.qa,'','E7-16')
      }
      calc('Q','Q',t('Net reduction factor','Hệ số giảm tổng'),R`<Qs>*<Qa>`,a.q,'','E7')
      const x=a.q*Fy/fe
      calc('qfe',R`Q\,F_y/F_e`,t('Branch parameter','Tham số chọn công thức'),R`\frac{<Q>*<Fy>}{<Fe>}`,x,'','E7',x<=2.25?t('≤ 2.25, inelastic buckling','≤ 2.25, mất ổn định ngoài đàn hồi'):t('> 2.25, elastic buckling','> 2.25, mất ổn định đàn hồi'))
      calc('Fcr','F_{cr}',t('Critical stress','Ứng suất tới hạn'),x<=2.25?R`<Q>*0.658^{\frac{<Q>*<Fy>}{<Fe>}}*<Fy>`:R`0.877*<Fe>`,a.governing_fcr_mpa,'MPa',x<=2.25?'E7-2':'E7-3')
    }else{
      const x=Fy/fe
      calc('qfe',R`F_y/F_e`,t('Branch parameter','Tham số chọn công thức'),R`\frac{<Fy>}{<Fe>}`,x,'','E3',x<=2.25?t('≤ 2.25, inelastic buckling','≤ 2.25, mất ổn định ngoài đàn hồi'):t('> 2.25, elastic buckling','> 2.25, mất ổn định đàn hồi'))
      calc('Fcr','F_{cr}',t('Critical stress','Ứng suất tới hạn'),x<=2.25?R`0.658^{\frac{<Fy>}{<Fe>}}*<Fy>`:R`0.877*<Fe>`,a.governing_fcr_mpa,'MPa',x<=2.25?'E3-2':'E3-3')
    }
    calc('Pn','P_n',t('Nominal compressive strength','Sức kháng nén danh nghĩa'),`<Fcr>*<Ag>${KN}`,comp.nominal,'kN',slender?'E7-1':'E3-1')
    design('Pc','P_c','Pn',comp,'kN','E1',t('Available compressive strength','Sức kháng nén khả dụng'))
    if(N<0)demandRow(t('Compression ratio','Tỷ số nén'),'P_r',Pr,'Pc','E1')
    else text(t('No compressive demand in this load case.','Trường hợp tải này không có lực nén.'))
  }else blocked(comp)

  // 5. Tension
  open(t('Tensile strength (Chapter D)','Sức kháng kéo (Chương D)'))
  if(ready(tens)){
    calc('Ptn','P_{n,t}',t('Nominal strength, yielding of gross section','Sức kháng danh nghĩa, chảy dẻo tiết diện nguyên'),`<Fy>*<Ag>${KN}`,tens.nominal,'kN','D2-1')
    design('Pt','P_{c,t}','Ptn',tens,'kN','D2(a)',t('Available tensile strength','Sức kháng kéo khả dụng'))
    if(N>0)demandRow(t('Tension ratio','Tỷ số kéo'),'P_r',Pr,'Pt','D2(a)')
    else text(t('No tensile demand in this load case.','Trường hợp tải này không có lực kéo.'))
    text(t('Tensile rupture of the net section (D2-2) depends on the end connection and is outside this report.','Đứt trên tiết diện thực (D2-2) phụ thuộc liên kết đầu cấu kiện và nằm ngoài phạm vi thuyết minh này.'))
  }else blocked(tens)

  // 6. Major-axis flexure
  const chapter=c.flexureChapter
  open(t('Flexural strength about x axis (Section ','Sức kháng uốn quanh trục x (mục ')+chapter+')')
  if(ready(major)){
    const a=major.trace,lb=a.lb_mm,f4=chapter==='F4',f5=chapter==='F5'
    def('Lb','L_b',lb,t('Laterally unbraced length of the compression flange','Chiều dài không giằng ngang của cánh nén'),'mm')
    text(t('Moment gradient factor (F1)','Hệ số phân bố mô men (F1)'),true)
    const dia=result.assumptions?.cb_diagram,basisCb=result.assumptions?.cb_basis,cb=result.assumptions?.cb
    if(basisCb==='SAME_SEGMENT_POINTS'){
      for(const [key,tex,name] of [['mmax','M_{max}',t('Largest absolute moment in the unbraced segment','Mô men lớn nhất (trị tuyệt đối) trong đoạn không giằng')],['ma','M_A',t('Absolute moment at the quarter point','Mô men tuyệt đối tại điểm 1/4')],['mb','M_B',t('Absolute moment at the centerline','Mô men tuyệt đối tại điểm giữa')],['mc','M_C',t('Absolute moment at the three-quarter point','Mô men tuyệt đối tại điểm 3/4')]])given(key,tex,name,Math.abs(dia[key]),'kN·m','F1')
      calc('Cb','C_b',t('Lateral-torsional buckling modification factor','Hệ số điều chỉnh mất ổn định uốn xoắn'),R`\frac{12.5*<mmax>}{2.5*<mmax>+3*<ma>+4*<mb>+3*<mc>}`,cb,'','F1-1')
    }else given('Cb','C_b',t('Lateral-torsional buckling modification factor','Hệ số điều chỉnh mất ổn định uốn xoắn'),cb,'','F1',
      basisCb==='CONSERVATIVE'?t('Conservative value permitted by F1.','Giá trị thiên về an toàn, F1 cho phép.'):basisCb==='ZERO_MOMENT'?t('No moment in the segment.','Đoạn không có mô men.'):t('Cantilever with unbraced free end.','Công xôn có đầu tự do không giằng.'))
    text(t('Yielding','Chảy dẻo'),true)
    let cap
    if(!f4&&!f5){
      calc('Mp','M_p',t('Plastic moment','Mô men dẻo'),`<Fy>*<Zx>${KNM}`,a.mp_kNm,'kN·m','F2-1');cap='Mp'
    }else if(f4){
      const iyc=tf*bf**3/12
      calc('Iyc','I_{yc}',t('Compression flange inertia about y','Mô men quán tính cánh nén đối với trục y'),R`\frac{<tf>*<bf>^3}{12}`,iyc,'mm⁴','F4.2')
      calc('iyr',R`I_{yc}/I_y`,t('Ratio for the web plastification factor','Tỷ số để xác định hệ số dẻo hóa bản bụng'),R`\frac{<Iyc>}{<Iy>}`,a.i_yc_over_i_y,'','F4.2')
      calc('Myc','M_{yc}',t('Yield moment of the compression flange','Mô men chảy của cánh nén'),`<Fy>*<Sx>${KNM}`,a.myc_kNm,'kN·m','F4-4')
      calc('Mp','M_p',t('Plastic moment','Mô men dẻo'),R`\min(<Fy>*<Zx>${KNM};1.6*<Fy>*<Sx>${KNM})`,a.mp_kNm,'kN·m','F4.2')
      if(a.i_yc_over_i_y<=.23)given('Rpc','R_{pc}',t('Web plastification factor, Iyc/Iy ≤ 0.23','Hệ số dẻo hóa bản bụng, Iyc/Iy ≤ 0.23'),a.rpc,'','F4-10')
      else calc('Rpc','R_{pc}',t('Web plastification factor','Hệ số dẻo hóa bản bụng'),R`\min(\frac{<Mp>}{<Myc>}-(\frac{<Mp>}{<Myc>}-1)*\frac{<lw>-<lpw>}{<lrw>-<lpw>};\frac{<Mp>}{<Myc>})`,a.rpc,'','F4-9b')
      calc('Mcfy','R_{pc}M_{yc}',t('Compression flange yielding','Chảy dẻo cánh nén'),`<Rpc>*<Myc>`,a.mn_compression_flange_yielding_kNm,'kN·m','F4-1');cap='Mcfy'
    }else{
      calc('aw','a_w',t('Web to compression flange area ratio, not above 10','Tỷ số diện tích bụng trên cánh nén, không quá 10'),R`\min(\frac{<h>*<tw>}{<bf>*<tf>};10)`,a.aw,'','F4-12, F5.2')
      calc('Rpg','R_{pg}',t('Bending strength reduction factor','Hệ số giảm sức kháng uốn do bụng mảnh'),R`\min(1-\frac{<aw>}{1200+300*<aw>}*(<lw>-5.7*\sqrt{\frac{<E>}{<Fy>}});1)`,a.rpg,'','F5-6')
      calc('Mcfy','M_{n1}',t('Compression flange yielding','Chảy dẻo cánh nén'),`<Rpg>*<Fy>*<Sx>${KNM}`,a.mn_yield_kNm,'kN·m','F5-1');cap='Mcfy'
    }
    text(t('Lateral-torsional buckling','Mất ổn định uốn xoắn (LTB)'),true)
    if(f4||f5){
      if(f4)calc('aw','a_w',t('Web to compression flange area ratio','Tỷ số diện tích bụng trên cánh nén'),R`\frac{<h>*<tw>}{<bf>*<tf>}`,a.aw,'','F4-12')
      calc('rt','r_t',t('Effective radius of gyration for LTB','Bán kính quán tính hữu hiệu cho LTB'),R`\frac{<bf>}{\sqrt{12*(\frac{<ho>}{<d>}+\frac{<aw>}{6}*\frac{<h>^2}{<ho>*<d>})}}`,a.rt_mm,'mm','F4-11')
      calc('Lp','L_p',t('Limiting length for yielding','Chiều dài giới hạn chảy dẻo'),R`1.1*<rt>*\sqrt{\frac{<E>}{<Fy>}}`,a.lp_mm,'mm','F4-7')
    }else{
      calc('rts','r_{ts}',t('Effective radius of gyration for LTB','Bán kính quán tính hữu hiệu cho LTB'),R`\sqrt{\frac{\sqrt{<Iy>*<Cw>}}{<Sx>}}`,a.rts_mm,'mm','F2-7')
      calc('Lp','L_p',t('Limiting length for yielding','Chiều dài giới hạn chảy dẻo'),R`1.76*<ry>*\sqrt{\frac{<E>}{<Fy>}}`,a.lp_mm,'mm','F2-5')
    }
    if(finite(a.lr_mm)){
      if(f5)calc('Lr','L_r',t('Limiting length for inelastic LTB','Chiều dài giới hạn LTB ngoài đàn hồi'),R`\pi*<rt>*\sqrt{\frac{<E>}{0.7*<Fy>}}`,a.lr_mm,'mm','F5-5')
      else{
        const j=f4&&a.i_yc_over_i_y<=.23?0:p.torsion_constant_j_mm4
        def('Jq','J',j)
        calc('FL','F_L',t('Stress at the onset of inelastic buckling','Ứng suất giới hạn đàn hồi có xét ứng suất dư'),R`0.7*<Fy>`,.7*Fy,'MPa',f4?'F4-6a':'F2.2')
        calc('X',R`J/(S_x h_o)`,t('Torsion parameter','Tham số xoắn'),R`\frac{<Jq>}{<Sx>*<ho>}`,j/(p.sx_mm3*ho),'',f4?'F4-8':'F2-6, c = 1',j===0?t('J = 0 because Iyc/Iy ≤ 0.23.','J = 0 do Iyc/Iy ≤ 0.23.'):undefined)
        const r=f4?'rt':'rts'
        calc('Lr','L_r',t('Limiting length for inelastic LTB','Chiều dài giới hạn LTB ngoài đàn hồi'),R`1.95*<${r}>*\frac{<E>}{<FL>}*\sqrt{<X>+\sqrt{<X>^2+6.76*(\frac{<FL>}{<E>})^2}}`,a.lr_mm,'mm',f4?'F4-8':'F2-6')
      }
    }
    const strengths=[[cap,t('yielding','chảy dẻo')]]
    if(lb<=a.lp_mm)check('Lb',R`\le`,'Lp',t('LTB does not apply.','Không xét LTB.'),f5?'F5.2(a)':f4?'F4.2(a)':'F2.2(a)')
    else{
      const r=f4||f5?'rt':'rts',inelastic=lb<=a.lr_mm
      check('Lb','>',inelastic?'Lp':'Lr',inelastic?t('and Lb ≤ Lr: inelastic LTB.','và Lb ≤ Lr: LTB ngoài đàn hồi.'):t('elastic LTB.','LTB đàn hồi.'),(f5?'F5.2':f4?'F4.2':'F2.2')+(inelastic?'(b)':'(c)'))
      if(f5){
        const value=a.mn_ltb_kNm*1e6/(a.rpg*p.sx_mm3)
        calc('FcrL','F_{cr,LTB}',t('Critical stress for LTB, not above Fy','Ứng suất tới hạn LTB, không quá Fy'),inelastic?R`\min(<Cb>*[<Fy>-0.3*<Fy>*\frac{<Lb>-<Lp>}{<Lr>-<Lp>}];<Fy>)`:R`\min(\frac{<Cb>*\pi^2*<E>}{(\frac{<Lb>}{<rt>})^2};<Fy>)`,value,'MPa',inelastic?'F5-3':'F5-4')
        calc('Mltb','M_{n2}',t('Strength for LTB','Sức kháng theo LTB'),`<Rpg>*<FcrL>*<Sx>${KNM}`,a.mn_ltb_kNm,'kN·m','F5-2')
      }else if(inelastic){
        calc('Mr','F_L S_x',t('Moment at the onset of inelastic buckling','Mô men giới hạn đàn hồi'),`<FL>*<Sx>${KNM}`,.7*Fy*p.sx_mm3/1e6,'kN·m',f4?'F4-2':'F2-2')
        calc('Mltb','M_{n2}',t('Strength for LTB','Sức kháng theo LTB'),R`\min(<Cb>*[<${cap}>-(<${cap}>-<Mr>)*\frac{<Lb>-<Lp>}{<Lr>-<Lp>}];<${cap}>)`,a.mn_ltb_kNm,'kN·m',f4?'F4-2':'F2-2')
      }else{
        const v=lb/(a.rt_mm??a.rts_mm),x=lookup('X').value
        calc('v',`L_b/${lookup(r).tex}`,t('LTB slenderness','Độ mảnh LTB'),R`\frac{<Lb>}{<${r}>}`,v,'',f4?'F4-5':'F2-4')
        calc('FcrL','F_{cr,LTB}',t('Critical stress for LTB','Ứng suất tới hạn LTB'),R`\frac{<Cb>*\pi^2*<E>}{(<v>)^2}*\sqrt{1+0.078*<X>*(<v>)^2}`,cb*Math.PI**2*E/v**2*Math.sqrt(1+.078*x*v**2),'MPa',f4?'F4-5':'F2-4')
        calc('Mltb','M_{n2}',t('Strength for LTB','Sức kháng theo LTB'),R`\min(<FcrL>*<Sx>${KNM};<${cap}>)`,a.mn_ltb_kNm,'kN·m',f4?'F4-3':'F2-3')
      }
      strengths.push(['Mltb',t('lateral-torsional buckling','mất ổn định uốn xoắn')])
    }
    text(t('Compression flange local buckling','Mất ổn định cục bộ bản cánh nén (FLB)'),true)
    if(c.flexureFlange==='COMPACT')text(t('Compact flange: FLB does not apply.','Bản cánh đặc chắc: không xét FLB.'))
    else{
      const nc=c.flexureFlange==='NONCOMPACT',value=a.mn_flb_kNm??a.mn_compression_flange_local_buckling_kNm
      if(f5){
        calc('FcrF','F_{cr,FLB}',t('Critical stress for FLB','Ứng suất tới hạn FLB'),nc?R`<Fy>-0.3*<Fy>*\frac{<lf>-<lpf>}{<lrfx>-<lpf>}`:R`\frac{0.9*<E>*<kc>}{<lf>^2}`,value*1e6/(a.rpg*p.sx_mm3),'MPa',nc?'F5-8':'F5-9')
        calc('Mflb','M_{n3}',t('Strength for FLB','Sức kháng theo FLB'),`<Rpg>*<FcrF>*<Sx>${KNM}`,value,'kN·m','F5-7')
      }else if(nc){
        if(!symbols.has('FL'))calc('FL','F_L',t('Stress at the onset of inelastic buckling','Ứng suất giới hạn đàn hồi có xét ứng suất dư'),R`0.7*<Fy>`,.7*Fy,'MPa',f4?'F4-6a':'F3-1')
        calc('Mr','F_L S_x',t('Moment at the onset of inelastic buckling','Mô men giới hạn đàn hồi'),`<FL>*<Sx>${KNM}`,.7*Fy*p.sx_mm3/1e6,'kN·m',f4?'F4-13':'F3-1')
        calc('Mflb','M_{n3}',t('Strength for FLB','Sức kháng theo FLB'),R`<${cap}>-(<${cap}>-<Mr>)*\frac{<lf>-<lpf>}{<lrfx>-<lpf>}`,value,'kN·m',f4?'F4-13':'F3-1')
      }else calc('Mflb','M_{n3}',t('Strength for FLB','Sức kháng theo FLB'),R`\frac{0.9*<E>*<kc>*<Sx>}{<lf>^2}${KNM}`,value,'kN·m',f4?'F4-14':'F3-2')
      strengths.push(['Mflb',t('flange local buckling','mất ổn định cục bộ bản cánh')])
    }
    if(f4||f5)text(t('Tension flange yielding does not apply because Sxt = Sxc.','Không xét chảy dẻo cánh kéo vì Sxt = Sxc.'))
    const governing=strengths.reduce((a,b)=>lookup(b[0]).value<lookup(a[0]).value-1e-9?b:a)
    text(t('Strength','Sức kháng'),true)
    calc('Mnx','M_{nx}',t('Nominal flexural strength about x','Sức kháng uốn danh nghĩa quanh trục x'),strengths.length>1?R`\min(${strengths.map(x=>'<'+x[0]+'>').join(';')})`:`<${cap}>`,major.nominal,'kN·m',chapter,t('Governed by ','Khống chế bởi ')+governing[1]+'.')
    design('Mcx','M_{cx}','Mnx',major,'kN·m','F1',t('Available flexural strength about x','Sức kháng uốn khả dụng quanh trục x'))
    demandRow(t('Flexure ratio, x axis','Tỷ số uốn, trục x'),'M_{rx}',Math.abs(Mx),'Mcx','F1')
  }else blocked(major)

  // 7. Minor-axis flexure
  open(t('Flexural strength about y axis (Section F6)','Sức kháng uốn quanh trục y (mục F6)'))
  if(ready(minor)){
    const a=minor.trace
    calc('Mpy','M_{py}',t('Yielding','Chảy dẻo'),R`\min(<Fy>*<Zy>${KNM};1.6*<Fy>*<Sy>${KNM})`,a.mp_kNm,'kN·m','F6-1')
    if(c.minorFlange==='COMPACT')text(t('Compact flange: FLB does not apply.','Bản cánh đặc chắc: không xét FLB.'))
    else if(c.minorFlange==='NONCOMPACT')calc('Mfy','M_{n,FLB}',t('Flange local buckling, noncompact flange','Mất ổn định cục bộ, bản cánh không đặc chắc'),R`<Mpy>-(<Mpy>-0.7*<Fy>*<Sy>${KNM})*\frac{<lf>-<lpf>}{<lrfy>-<lpf>}`,a.flb_kNm,'kN·m','F6-2')
    else{
      calc('Fcy','F_{cr,y}',t('Critical stress, slender flange','Ứng suất tới hạn, bản cánh mảnh'),R`\frac{0.69*<E>}{<lf>^2}`,.69*E/c.lf**2,'MPa','F6-4')
      calc('Mfy','M_{n,FLB}',t('Flange local buckling','Mất ổn định cục bộ bản cánh'),`<Fcy>*<Sy>${KNM}`,a.flb_kNm,'kN·m','F6-3')
    }
    calc('Mny','M_{ny}',t('Nominal flexural strength about y','Sức kháng uốn danh nghĩa quanh trục y'),symbols.has('Mfy')?R`\min(<Mpy>;<Mfy>)`:'<Mpy>',minor.nominal,'kN·m','F6')
    design('Mcy','M_{cy}','Mny',minor,'kN·m','F1',t('Available flexural strength about y','Sức kháng uốn khả dụng quanh trục y'))
    demandRow(t('Flexure ratio, y axis','Tỷ số uốn, trục y'),'M_{ry}',Math.abs(My),'Mcy','F1')
  }else blocked(minor)

  // 8. Shear
  function cvRows(a,lambda,tag,lower,upper){
    const root=R`\sqrt{\frac{<kv${tag}>*<E>}{<Fy>}}`
    calc('l1'+tag,R`\lambda_{v1}`,t('Limit for shear yielding','Giới hạn chảy dẻo do cắt'),'1.10*'+root,lower,'','G2-3')
    calc('l2'+tag,R`\lambda_{v2}`,t('Limit for inelastic shear buckling','Giới hạn mất ổn định cắt ngoài đàn hồi'),'1.37*'+root,upper,'','G2-4')
    const name=t('Web shear coefficient','Hệ số cắt')
    if(a.cv_branch==='G2-3')given('Cv'+tag,'C_v',name,a.cv,'','G2-3',t('Slenderness within λv1.','Độ mảnh không vượt λv1.'))
    else if(a.cv_branch==='G2-4')calc('Cv'+tag,'C_v',name,R`\frac{<l1${tag}>}{<${lambda}>}`,a.cv,'','G2-4',t('Slenderness between λv1 and λv2.','Độ mảnh nằm giữa λv1 và λv2.'))
    else calc('Cv'+tag,'C_v',name,R`\frac{1.51*<kv${tag}>*<E>}{<${lambda}>^2*<Fy>}`,a.cv,'','G2-5',t('Slenderness above λv2.','Độ mảnh vượt λv2.'))
  }
  open(t('Shear strength of the web, force Vy (Section G2)','Sức kháng cắt bản bụng, lực Vy (mục G2)'))
  if(ready(web)){
    const a=web.trace,kvt=a.kv_trace||{},tfa=a.selected_capacity==='TENSION_FIELD_ACTION'
    calc('Aw','A_w',t('Web area','Diện tích chịu cắt bản bụng'),R`<d>*<tw>`,a.aw_mm2,'mm²','G2.1')
    calc('hw',R`h/t_w`,t('Web slenderness','Độ mảnh bản bụng'),R`\frac{<h>}{<tw>}`,a.h_over_tw,'','G2.1')
    if(a.rolled_g2_1a)given('Cvw','C_v',t('Rolled web within 2.24√(E/Fy)','Bản bụng thép cán, độ mảnh trong 2.24√(E/Fy)'),1,'','G2-2')
    else{
      if(kvt.aOverH){
        def('a','a',input.stiffeners.spacing_mm,t('Clear distance between transverse stiffeners','Khoảng cách thông thủy giữa các sườn ngang'),'mm')
        calc('ah',R`a/h`,t('Panel aspect ratio','Tỷ số kích thước ô bản bụng'),R`\frac{<a>}{<h>}`,kvt.aOverH,'','G2.1(b)(ii)')
        if(a.kv>5)calc('kvw','k_v',t('Plate buckling coefficient, stiffened web','Hệ số ổn định bản, bụng có sườn'),R`5+\frac{5}{<ah>^2}`,a.kv,'','G2-6')
        else given('kvw','k_v',t('Plate buckling coefficient','Hệ số ổn định bản'),a.kv,'','G2-6',t('a/h exceeds 3 or [260/(h/tw)]².','a/h vượt 3 hoặc [260/(h/tw)]².'))
      }else given('kvw','k_v',t('Plate buckling coefficient, unstiffened web','Hệ số ổn định bản, bụng không sườn'),a.kv,'','G2.1(b)(i)',
        input.stiffeners?.spacing_mm>0?t('h/tw < 260. The declared stiffeners are not credited because G2.2 has not been confirmed for them.','h/tw < 260. Sườn đã khai báo không được kể đến vì chưa xác nhận đạt G2.2.'):'h/tw < 260')
      cvRows(a,'hw','w',a.cv_lower_threshold,a.cv_upper_threshold)
    }
    if(tfa){
      calc('VnG2','V_{n,G2}',t('Nominal strength without tension field action','Sức kháng danh nghĩa không kể trường kéo'),`0.6*<Fy>*<Aw>*<Cvw>${KN}`,web.nominal_g2_kN,'kN','G2-1')
      const low=a.h_over_tw<=a.cv_lower_threshold
      calc('Vny','V_{ny}',t('Nominal strength with tension field action','Sức kháng danh nghĩa có kể trường kéo'),low?`0.6*<Fy>*<Aw>${KN}`:R`0.6*<Fy>*<Aw>*[<Cvw>+\frac{1-<Cvw>}{1.15*\sqrt{1+<ah>^2}}]${KN}`,web.nominal,'kN',low?'G3-1':'G3-2')
    }else calc('Vny','V_{ny}',t('Nominal shear strength','Sức kháng cắt danh nghĩa'),`0.6*<Fy>*<Aw>*<Cvw>${KN}`,web.nominal,'kN','G2-1')
    design('Vcy','V_{cy}','Vny',web,'kN',a.rolled_g2_1a?'G2.1(a)':'G1',t('Available shear strength','Sức kháng cắt khả dụng'))
    demandRow(t('Web shear ratio','Tỷ số cắt bản bụng'),'V_{ry}',Math.abs(Vy),'Vcy','G1')
    const st=states.stiffeners
    if(st){
      const q=st.trace||{}
      text(t('Transverse stiffeners (G2.2)','Sườn tăng cứng ngang (G2.2)'),true)
      if(st.status==='NOT_REQUIRED'){
        if(q.not_required_by_ratio){
          calc('l246',R`\lambda_{st}`,t('Slenderness below which stiffeners are not required','Độ mảnh không cần sườn'),R`2.46*\sqrt{\frac{<E>}{<Fy>}}`,q.slenderness_limit,'','G2.2')
          check('hw',R`\le`,'l246',t('Stiffeners are not required.','Không cần sườn tăng cứng.'),'G2.2',true)
        }else text(finite(q.unstiffened_available_kN)?t('Stiffeners are not required: available strength with kv = 5 is ','Không cần sườn tăng cứng: sức kháng khả dụng với kv = 5 là ')+num(q.unstiffened_available_kN)+' kN > Vr = '+num(Math.abs(Vy))+' kN.':t('Stiffeners are not required.','Không cần sườn tăng cứng.'))
      }else if(st.status==='CALCULATED'&&q.required_inertia_trace){
        const r=q.required_inertia_trace
        def('ah2','a/h',r.aOverH);def('bst','b',r.b_mm,t('Smaller of a and h','Giá trị nhỏ hơn giữa a và h'),'mm')
        calc('jst','j',t('Stiffener rigidity factor','Hệ số độ cứng sườn'),R`\max(\frac{2.5}{<ah2>^2}-2;0.5)`,r.j,'','G2-8')
        calc('Ireq','I_{st,min}',t('Required stiffener inertia','Mô men quán tính yêu cầu của sườn'),R`<bst>*<tw>^3*<jst>`,r.required_mm4,'mm⁴','G2-7')
        given('Ist','I_{st}',t('Provided stiffener inertia','Mô men quán tính của sườn'),q.inertia_mm4,'mm⁴','G2.2')
        check('Ist',R`\ge`,'Ireq',t('Stiffener rigidity is adequate.','Sườn đủ độ cứng.'),'G2-7',true)
      }else if(st.status==='CALCULATED'&&q.g3_4)q.g3_4.forEach((g,i)=>{
        def('gi'+i,`I_{st${i+1}}`,g.actual_inertia_mm4);def('gr'+i,`I_{st${i+1},min}`,g.required_inertia_mm4)
        check('gi'+i,R`\ge`,'gr'+i,(i?t('Right','Sườn phải'):t('Left','Sườn trái'))+t(' bounding stiffener is adequate (mm⁴).',' đủ độ cứng (mm⁴).'),'G3-4',true)
      })
      else blocked(st)
    }
    const ts=states.tension_field_action
    if(tfa)text(t('Tension field action is credited: the panel meets the limits of G3.1, G3.3 and G3.4.','Có kể trường kéo: ô bản bụng thỏa các điều kiện G3.1, G3.3 và G3.4.'))
    else if(input.tension_field_action?.enabled)text(t('Tension field action is not credited: ','Không kể trường kéo: ')+why(ts))
    else text(t('Tension field action (G3) is not used.','Không sử dụng trường kéo (G3).'))
  }else blocked(web)

  open(t('Shear strength of the flanges, force Vx (Section G7)','Sức kháng cắt bản cánh, lực Vx (mục G7)'))
  if(ready(flange)){
    const a=flange.trace
    calc('Af','A_{w,f}',t('Shear area of one flange','Diện tích chịu cắt một bản cánh'),R`<bf>*<tf>`,a.aw_per_flange_mm2,'mm²','G7')
    given('kvf','k_v',t('Plate buckling coefficient','Hệ số ổn định bản'),a.kv,'','G7')
    const root=Math.sqrt(a.kv*E/Fy)
    cvRows(a,'lf','f',1.10*root,1.37*root)
    calc('Vnx','V_{nx}',t('Nominal shear strength of two flanges','Sức kháng cắt danh nghĩa của hai bản cánh'),`2*0.6*<Fy>*<Af>*<Cvf>${KN}`,flange.nominal,'kN','G7, G2-1')
    design('Vcx','V_{cx}','Vnx',flange,'kN','G1',t('Available shear strength','Sức kháng cắt khả dụng'))
    demandRow(t('Flange shear ratio','Tỷ số cắt bản cánh'),'V_{rx}',Math.abs(Vx),'Vcx','G1')
  }else blocked(flange)

  // 9. Proportioning limits
  if(limits13?.status==='CALCULATED'){
    const a=limits13.trace,x=a.stiffener_spacing_mm
    open(t('Proportioning limits for slender webs (F13.2)','Giới hạn kích thước cho bụng mảnh (F13.2)'))
    if(x>0){
      def('a','a',x,t('Clear distance between transverse stiffeners','Khoảng cách thông thủy giữa các sườn ngang'),'mm')
      calc('ah',R`a/h`,t('Panel aspect ratio','Tỷ số kích thước ô bản bụng'),R`\frac{<a>}{<h>}`,x/hw,'','F13.2')
      if(x/hw<=1.5)calc('hmax',R`(h/t_w)_{max}`,t('Maximum web slenderness, a/h ≤ 1.5','Độ mảnh bụng lớn nhất, a/h ≤ 1.5'),R`12.0*\sqrt{\frac{<E>}{<Fy>}}`,a.maximum_h_over_tw,'','F13-3')
      else calc('hmax',R`(h/t_w)_{max}`,t('Maximum web slenderness, a/h > 1.5','Độ mảnh bụng lớn nhất, a/h > 1.5'),R`\frac{0.40*<E>}{<Fy>}`,a.maximum_h_over_tw,'','F13-4')
    }else calc('hmax',R`(h/t_w)_{max}`,t('Maximum slenderness, unstiffened web','Độ mảnh lớn nhất, bụng không sườn'),R`\min(\frac{0.40*<E>}{<Fy>};260)`,a.maximum_h_over_tw,'','F13-4, F13.2')
    const ok1=c.lw<=a.maximum_h_over_tw
    check('lw',sign(c.lw,a.maximum_h_over_tw),'hmax',ok1?t('Satisfactory','Đạt'):t('Not satisfactory','Không đạt'),x>0?(x/hw<=1.5?'F13-3':'F13-4'):'F13-4, F13.2',ok1)
    calc('awr','a_{w,0}',t('Web to compression flange area ratio','Tỷ số diện tích bụng trên cánh nén'),R`\frac{<h>*<tw>}{<bf>*<tf>}`,a.aw_actual,'','F13.2')
    const ok2=a.aw_actual<=10
    check('awr',sign(a.aw_actual,10),10,ok2?t('Satisfactory','Đạt'):t('Not satisfactory','Không đạt'),'F13.2',ok2)
  }

  // 10. Interaction
  open(t('Combined axial force and flexure (Chapter H)','Lực dọc và uốn đồng thời (Chương H)'))
  if(h1?.status==='CALCULATED'){
    const {p_ratio:pr,mx_ratio:rx,my_ratio:ry}=h1.trace,cap=N>0?'Pt':'Pc'
    if(symbols.has(cap)){
      def('Pr','P_r',Pr,t('Required axial strength, |N|','Lực dọc yêu cầu, |N|'),'kN')
      calc('rp',R`P_r/P_c`,t('Axial ratio','Tỷ số lực dọc'),R`\frac{<Pr>}{<${cap}>}`,pr,'','H1.1',pr>=.2?t('≥ 0.2, use H1-1a','≥ 0.2, dùng công thức H1-1a'):t('< 0.2, use H1-1b','< 0.2, dùng công thức H1-1b'))
    }
    if(symbols.has('Mcx')){def('Mrx','M_{rx}',Math.abs(Mx),t('Required flexural strength about x, |Mx|','Mô men yêu cầu quanh trục x, |Mx|'),'kN·m');calc('rmx',R`M_{rx}/M_{cx}`,t('Flexure ratio, x axis','Tỷ số uốn, trục x'),R`\frac{<Mrx>}{<Mcx>}`,rx,'','H1.1')}else def('rmx',R`M_{rx}/M_{cx}`,rx)
    if(symbols.has('Mcy')){def('Mry','M_{ry}',Math.abs(My),t('Required flexural strength about y, |My|','Mô men yêu cầu quanh trục y, |My|'),'kN·m');calc('rmy',R`M_{ry}/M_{cy}`,t('Flexure ratio, y axis','Tỷ số uốn, trục y'),R`\frac{<Mry>}{<Mcy>}`,ry,'','H1.1')}else def('rmy',R`M_{ry}/M_{cy}`,ry)
    const high=pr>=.2
    const tex=high?R`\frac{P_r}{P_c}+\frac{8}{9}(\frac{M_{rx}}{M_{cx}}+\frac{M_{ry}}{M_{cy}})`:R`\frac{P_r}{2P_c}+(\frac{M_{rx}}{M_{cx}}+\frac{M_{ry}}{M_{cy}})`
    const sub=high?R`${num(pr)}+\frac{8}{9}\times (${num(rx)}+${num(ry)})`:R`\frac{${num(pr)}}{2}+(${num(rx)}+${num(ry)})`
    rows.push({kind:'dc',name:t('Interaction ratio','Tỷ số tương tác'),tex,sub,value:h1.nominal,clause:N>0?'H1.2, '+h1.clause:h1.clause,ok:h1.nominal<=1})
    if(N>0)text(t('Pc is the available tensile strength. The Cb increase of H1.2 for axial tension is not used, which is conservative.','Pc là sức kháng kéo khả dụng. Không áp dụng việc tăng Cb do lực kéo theo H1.2, thiên về an toàn.'))
  }else blocked(h1)

  // Summary table: only checks with a demand can govern.
  const summary=[]
  const row=(name,demand,capacity,unit,clause,state,dc)=>{
    const usable=ready(state)||state?.status==='CALCULATED'
    const value=usable?(dc??Math.abs(demand)/capacity):NaN
    summary.push({name,demand:demand===null?null:num(demand)+(unit?' '+unit:''),capacity:usable&&finite(capacity)?num(capacity)+(unit?' '+unit:''):'—',dc:value,clause,ok:usable?value<=1:null})
  }
  if(N>0)row(t('Tension','Kéo'),Pr,tens?.available,'kN','D2',tens)
  else row(t('Compression','Nén'),Pr,comp?.available,'kN',c.axial==='SLENDER'?'E7':'E3, E4',comp)
  row(t('Flexure about x','Uốn quanh trục x'),Math.abs(Mx),major?.available,'kN·m',chapter,major)
  row(t('Flexure about y','Uốn quanh trục y'),Math.abs(My),minor?.available,'kN·m','F6',minor)
  row(t('Web shear Vy','Cắt bản bụng Vy'),Math.abs(Vy),web?.available,'kN',web?.trace?.selected_capacity?'G3':'G2',web)
  row(t('Flange shear Vx','Cắt bản cánh Vx'),Math.abs(Vx),flange?.available,'kN','G7',flange)
  if(limits13?.status==='CALCULATED')row(t('Slender web proportions','Giới hạn kích thước bụng mảnh'),null,NaN,'','F13.2',limits13,limits13.nominal)
  row(t('Axial force and biaxial flexure','Lực dọc và uốn hai phương'),null,NaN,'',h1?.clause||'H1',h1,h1?.nominal)
  const valid=summary.filter(x=>finite(x.dc)),governing=valid.length?valid.reduce((a,b)=>b.dc>a.dc?b:a):null

  const notes=[]
  const seen=new Set()
  for(const item of [...(result.member_compliance?.blockers||[]),...(result.warnings||[])]){
    const reason=item.reason||item.message
    if(!reason||seen.has(reason))continue
    seen.add(reason);notes.push(vi?reasonVi(reason,''):reason)
  }
  const force={axial_kN:['N','kN'],moment_x_kNm:['Mx','kN·m'],moment_y_kNm:['My','kN·m'],shear_x_kN:['Vx','kN'],shear_y_kN:['Vy','kN'],torsion_kNm:['T','kN·m']}
  for(const x of changes){const [name,unit]=force[x.key];notes.push(t('Minimum design action: ','Nội lực tính toán tối thiểu: ')+`${name} = ${x.original.toExponential(3)} → ${x.design} ${unit}.`)}

  const diagramCase=result.assumptions?.cb_diagram?.case_label
  const inputs=[
    {title:t('Material','Vật liệu'),cells:[['Fy (MPa)',num(Fy)],['Fu (MPa)',finite(m.fu_mpa)?num(m.fu_mpa):'—'],['E (MPa)',num(E)],['G (MPa)',num(G)]]},
    {title:t('Section dimensions','Kích thước tiết diện'),figure:true,cells:[['d (mm)',num(d)],['bf (mm)',num(bf)],['tw (mm)',num(tw)],['tf (mm)',num(tf)]]},
    {title:t('Unbraced lengths','Chiều dài không giằng'),cells:[['Lx (mm)',num(l.lx_mm)],['Ly (mm)',num(l.ly_mm)],['Lz (mm)',num(l.lz_mm)],['Lb (mm)',num(l.lb_mm)]]},
    {title:t('Required strengths (one simultaneous load case)','Nội lực tính toán (một trường hợp tải đồng thời)'),cells:[['N (kN)',num(N)],['Mx (kN·m)',num(Mx)],['My (kN·m)',num(My)],['Vx (kN)',num(Vx)],['Vy (kN)',num(Vy)],['T (kN·m)',num(f.torsion_kNm)]],
      note:t('N > 0 is tension, N < 0 is compression. x is the major axis; Vy acts parallel to the web, Vx parallel to the flanges.','N > 0 là kéo, N < 0 là nén. x là trục khỏe; Vy song song bản bụng, Vx song song bản cánh.')},
  ]
  if(input.stiffeners?.spacing_mm>0)inputs.push({title:t('Transverse stiffeners (declared)','Sườn tăng cứng ngang (khai báo)'),cells:[['a (mm)',num(input.stiffeners.spacing_mm)],['bst (mm)',num(input.stiffeners.width_mm)],['tst (mm)',num(input.stiffeners.thickness_mm)]]})
  if(source){
    const cells=[[t('Frame','Thanh'),source.frame],[t('Section','Tiết diện'),source.section],[t('Load case','Tổ hợp'),source.case],['x (m)',finite(source.station_m)?num(source.station_m):null]].filter(x=>x[1]!=null&&x[1]!=='').map(([a,b])=>[a,String(b)])
    if(cells.length)inputs.unshift({title:t('Source: SAP2000','Nguồn: SAP2000')+(source.edited?t(' (edited manually)',' (đã sửa tay)'):''),cells})
  }else if(diagramCase)inputs.push({title:t('Load case of the moment diagram','Tổ hợp của biểu đồ mô men'),cells:[[t('Load case','Tổ hợp'),String(diagramCase)]]})

  let elasticSection=null
  if(elastic){
    const names={'Uniform compression':t('Uniform compression','Nén đều'),'Variable compression':t('Variable compression','Nén thay đổi'),'Elastic lateral-torsional buckling':t('Elastic lateral-torsional buckling','Mất ổn định uốn xoắn đàn hồi')}
    let label=elastic.label
    for(const [a,b] of Object.entries(names))label=label.replace(a,b)
    elasticSection={title:t('Elastic buckling reference (Design Guide 25)','Tham khảo ổn định đàn hồi (Design Guide 25)'),label,key:elastic.key,value:elastic.value,geometry:elastic.geometry==='Prismatic'?t('Constant section','Tiết diện không đổi'):t('Tapered member','Cấu kiện vát'),table:elastic.table,
      note:t('Independent elastic result. It is not an AISC design strength and is not used in the ratios above.','Kết quả đàn hồi độc lập. Đây không phải sức kháng thiết kế theo AISC và không dùng trong các tỷ số ở trên.')}
  }
  return {lang,title:t('CALCULATION REPORT','THUYẾT MINH TÍNH TOÁN'),subtitle:t('Welded symmetric I/H member, AISC 360-10','Cấu kiện thép chữ I/H tổ hợp hàn, theo AISC 360-10'),
    method:result.mode,status,verdict,basis,inputs,summary,governing,sections,notes,elastic:elasticSection,symbols:[...used.values()].filter(x=>x.meaning)}
}
