/**
 * Printable calculation report in one language at a time.
 * buildDeckReport() -> locale-specific blocks; deckReportHtml() -> standalone
 * HTML page. Every number is read from deckCompleteChecks(), not recomputed.
 */
import {deckLibraryProfile,isLibraryShape} from './deckProfileLibrary.js'
import {sdiLambda,concreteDensityKgM3} from './lrfdResistanceFactors.js'
import {SERVICE_DEFAULTS,endBearing} from './deckCompleteChecks.js'
import {inspectEnvelopeAtX} from './loadPatternEnvelope.js'
import {ringOf} from '../connections/ratio-ring.js'
import {detailingWarnings} from './detailingWarnings.js'
import {bearingIllustrationSvg} from './bearingIllustration.js'
import {completeCheckLabel,completeStatusLabel,completeReason,completeCondition,completeBasis,completeExclusion,completeWarning,sectionNote,endBearingNotes,detailingText} from './deckReportText.js'

const finite=x=>typeof x==='number'&&Number.isFinite(x)
const f=(x,d=2)=>finite(x)?x.toFixed(d):'—'
// Small deflections need a third decimal to agree with their D/C.
const digits=r=>r.unit==='mm'?3:2
const big=x=>finite(x)?x.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g,'\\,'):'—'
const plain=x=>finite(x)?x.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g,' '):'—'
export const DECK_STANDARDS=Object.freeze([
 'ANSI/SDI C-2017','AISI S100-16 (2020) w/S3-22','ACI 318-19','ASCE/SEI 7-16 §2.3.1',
])
export function locationText(r,locale){
 const vi=locale==='vi',out=[]
 const support=r.supportName??(r.support?'S'+r.support:null),span=r.spanName??r.span
 if(support)out.push((support[0]==='T'?(vi?'Hàng chống ':'Shore line '):(vi?'Gối ':'Support '))+support)
 if(span)out.push((vi?'Nhịp L':'Span L')+span)
 if(finite(r.xM))out.push('X = '+f(r.xM)+' m')
 return out.join(', ')||'—'
}
/** Formula, substitution and result lines for one check. */
export function checkEquations(r,input,locale){
 const L=(vi,en)=>locale==='vi'?vi:en,d=r.data,p=input.profile,eq=[],add=(tex,note='')=>eq.push({tex,note})
 if(!d)return eq
 const dc=(sym,cap)=>finite(r.ratio)&&add(`D/C=\\frac{${sym}}{${cap}}=\\frac{${f(r.demand,digits(r))}}{${f(r.capacity)}}=${f(r.ratio,3)}`)
 if(r.id==='C1'||r.id==='C2'){
  const sgn=r.id==='C1'?'+':'-'
  if(d.entered)add(`\\phi_b M_n^{${sgn}}=${f(r.capacity)}\\ \\text{kN·m/m}`,L('Sức kháng do kỹ sư nhập.','Strength entered by the engineer.'))
  else{
   const s=d.section,t=input.geometry.designThicknessMm
   for(const e of s.flanges){
    const w=e.widthMm,where=e.lap?L('Đáy tại mí nối tấm, không có gân. ','Valley at the side lap, no stiffener. '):''
    if(e.stiffened){
     add(`A_s=${f(e.AsMm2,1)}\\ \\text{mm}^2;\\quad I_{sp}=${f(e.IspMm4,0)}\\ \\text{mm}^4;\\quad\\gamma=\\frac{10.92I_{sp}}{b_ot^3}=${f(e.gamma,1)};\\quad\\delta=\\frac{A_s}{b_ot}=${f(e.delta,3)};\\quad\\beta=(1+2\\gamma)^{1/4}=${f(e.beta,3)}`,L(`Cánh nén có một gân dọc giữa cánh (AISI Phụ lục 1, §1.4.1.1): bo = ${f(e.bo,1)} mm, bp = ${f(e.bp,1)} mm.`,`Compression flange with one longitudinal stiffener at mid-width (AISI Appendix 1, §1.4.1.1): bo = ${f(e.bo,1)} mm, bp = ${f(e.bp,1)} mm.`))
     add(`k_{loc}=4\\left(\\frac{b_o}{b_p}\\right)^2=${f(e.kloc,1)};\\quad k_d=\\frac{(1+\\beta^2)^2+2\\gamma}{\\beta^2(1+2\\delta)}=${f(e.kd,1)};\\quad R=${f(e.R)};\\quad k=\\min(Rk_d,\\ k_{loc})=${f(e.k,1)}`,e.mode==='LOCAL'?L('Mất ổn định cục bộ giữa gân và bụng khống chế.','Local buckling between stiffener and web governs.'):L('Mất ổn định của cả cánh cùng với gân khống chế.','Buckling of the whole flange with the stiffener governs.'))
    }
    add(`F_{cr}=k\\frac{\\pi^2E}{12(1-\\mu^2)}\\left(\\frac{t}{w}\\right)^2=${f(e.k,e.stiffened?1:0)}\\cdot\\frac{\\pi^2\\cdot${f(p.steelModulusMpa,0)}}{12(1-${p.steelPoissonRatio}^2)}\\left(\\frac{${f(t)}}{${f(w,1)}}\\right)^2=${f(e.FcrMPa,1)}\\ \\text{MPa}`,where+(e.stiffened?'':L('Cánh chịu nén, k = 4','Compression flange, k = 4')))
    add(`\\lambda=\\sqrt{\\frac{F_y}{F_{cr}}}=${f(e.lambda,3)};\\quad \\rho=${e.lambda<=.673?'1':`\\frac{1-0.22/\\lambda}{\\lambda}=${f(e.rho,3)}`};\\quad b_e=${e.stiffened?'\\rho A_g/t':'\\rho w'}=${f(e.effectiveWidthMm,1)}\\ \\text{mm}`,e.stiffened?L('be tính cả gân, đặt tại trọng tâm của cánh có gân.','be includes the stiffener and acts at the centroid of the stiffened flange.'):'')
   }
   add(`I_e=${big(s.inertiaMm4M)}\\ \\text{mm}^4/\\text{m};\\quad S_e=${big(s.effectiveSectionModulusMm3M)}\\ \\text{mm}^3/\\text{m}`,L('Lặp trục trung hòa, có xét phần bụng nén theo §1.1.2.','Neutral axis iterated, web compression per §1.1.2.'))
   const m=d.limits
   add(`\\frac wt=${f(m.wt,1)}\\le500;\\quad\\frac ht=${f(m.ht,1)}<200${m.hasRadius?`;\\quad\\frac Rt=${f(m.rt,1)}\\le10`:''};\\quad F_y=${f(m.Fy,0)}<552\\ \\text{MPa}`,m.b4Ok?L('Trong giới hạn Bảng B4.1-1.','Within the limits of Table B4.1-1.'):L('Có giá trị ngoài giới hạn Bảng B4.1-1, dùng φ = 0.80 (§A1.2(c)).','At least one value is outside Table B4.1-1, so φ = 0.80 is used (§A1.2(c)).'))
   add(`F_n=F_y=${f(d.Fy,0)}\\ \\text{MPa}`,L('Tôn nhiều bụng uốn quanh trục song song với cánh nên không oằn ngang (F2.1). Cánh nén có bụng giữ hai bên, không có gân mép nên F4 không áp dụng.','A deck with many webs bent about the axis parallel to its flanges does not buckle laterally (F2.1). The compression flange has a web on both sides and no edge stiffener, so F4 does not apply.'))
   add(`\\phi_bM_n=\\phi_bS_eF_y=${f(d.phi)}\\cdot${big(s.effectiveSectionModulusMm3M)}\\cdot${f(d.Fy,0)}\\cdot10^{-6}=${f(r.capacity)}\\ \\text{kN·m/m}`)
  }
  dc('M_u','\\phi_bM_n')
 }
 if(r.id==='C3'){
  if(d.entered)add(`\\phi_vV_n=${f(r.capacity)}\\ \\text{kN/m}`,L('Sức kháng do kỹ sư nhập.','Strength entered by the engineer.'))
  else{
   add(`V_y=0.6\\,h\\,t\\,F_y=0.6\\cdot${f(d.webMm,1)}\\cdot${f(d.tMm)}\\cdot${f(d.Fy,0)}\\cdot10^{-3}=${f(d.VyPerWebN/1000)}\\ \\text{kN}`,L('Một bụng tôn','One web'))
   add(`V_{cr}=\\frac{\\pi^2Ek_v}{12(1-\\mu^2)(h/t)^2}\\,h\\,t=${f(d.VcrPerWebN/1000)}\\ \\text{kN},\\ k_v=5.34;\\quad \\lambda_v=\\sqrt{V_y/V_{cr}}=${f(d.lambdaV,3)}`)
   add(d.lambdaV<=.587?`\\lambda_v\\le0.587:\\ V_n=V_y=${f(d.VnPerWebN/1000)}\\ \\text{kN}`:`V_n=\\left[1-0.25\\left(\\tfrac{V_{cr}}{V_y}\\right)^{0.65}\\right]\\left(\\tfrac{V_{cr}}{V_y}\\right)^{0.65}V_y=${f(d.VnPerWebN/1000)}\\ \\text{kN}`)
   add(`\\phi_vV_n=\\phi_v\\,V_n\\sin\\theta\\,n_w=${f(d.phi)}\\cdot${f(d.VnPerWebN/1000)}\\cdot\\sin${f(d.webAngleDeg,1)}^\\circ\\cdot${f(2000/p.pitchMm,1)}=${f(r.capacity)}\\ \\text{kN/m}`,L('n_w là số bụng trên 1 m','n_w is the number of webs per metre'))
  }
  dc('V_u','\\phi_vV_n')
 }
 if(r.id==='C4'){
  const half=r.basis.includes('END_BEARING_HALF')
  add(`N_{end}=${half?`\\frac{${f(d.bearingFullMm*2,0)}}{2}=`:''}${f(d.bearingFullMm,1)}\\ \\text{mm}`,
   L('Chiều dài tựa tại gối biên, xem lưu ý bên dưới.','Bearing length at the end support, see the notes below.'))
 }
 if((r.id==='C4'||r.id==='C5')&&d.strip){
  const s=d.strip
  add(`P_y=\\frac{F_y\\,t\\,N}{1+6e/t}=\\frac{${f(d.Fy,0)}\\cdot${f(d.tMm)}\\cdot${f(d.bearingMm,0)}}{1+6\\cdot${f(s.e)}/${f(d.tMm)}}\\cdot10^{-3}=${f(s.yieldN/1000)}\\ \\text{kN}`,L('Dải bụng rộng N chịu nén lệch tâm e = R + t/2, không kể lực lan rộng.','Web strip of width N under compression with eccentricity e = R + t/2, no load spread.'))
  add(`P_{cr}=\\frac{\\pi^2E\\,t^3N}{12(1-\\mu^2)h^2}=${f(s.bucklingN/1000)}\\ \\text{kN}`,L(`Mất ổn định của dải bụng khớp hai đầu, h = ${f(d.webMm,1)} mm.`,`Buckling of the pin-ended web strip, h = ${f(d.webMm,1)} mm.`))
  add(`P_{strip}=\\min(P_y,P_{cr})\\sin\\theta=${f(s.stripN/1000)}\\ \\text{kN}`)
  if(s.boundN!==null)add(`P_{G5}=${f(s.boundN/1000)}\\ \\text{kN}`,L('Pt. G5-1 ngoại suy với số liệu thực tế, chỉ dùng làm chặn trên của mô hình dải bụng.','Eq. G5-1 extrapolated with the actual input, used only as an upper bound of the strip model.'))
  add(`P_n=${s.boundN!==null?'\\min(P_{strip},P_{G5})':'P_{strip}'}=${f(d.PnPerWebN/1000)}\\ \\text{kN};\\quad\\phi_wP_n=${f(d.coefficientSet.phi)}\\cdot${f(d.PnPerWebN/1000)}\\cdot${f(d.websPerM,1)}=${f(r.capacity)}\\ \\text{kN/m}`)
  dc('R_u','\\phi_wP_n')
 }else if(r.id==='C4'||r.id==='C5'){
  const c=d.coefficientSet
  add(`P_n=Ct^2F_y\\sin\\theta\\left(1-C_R\\sqrt{\\tfrac Rt}\\right)\\left(1+C_N\\sqrt{\\tfrac Nt}\\right)\\left(1-C_h\\sqrt{\\tfrac ht}\\right)`,
   L(`Trường hợp ${d.loadCase}, ${d.fastened?'có':'không'} liên kết: C = ${c.C}, C_R = ${c.CR}, C_N = ${c.CN}, C_h = ${c.Ch}, φw = ${f(c.phi)}`,`Case ${d.loadCase}, ${d.fastened?'fastened':'unfastened'}: C = ${c.C}, C_R = ${c.CR}, C_N = ${c.CN}, C_h = ${c.Ch}, φw = ${f(c.phi)}`))
  add(`P_n=${c.C}\\cdot${f(d.tMm)}^2\\cdot${f(d.Fy,0)}\\sin${f(d.angle,1)}^\\circ\\left(1-${c.CR}\\sqrt{\\tfrac{${f(d.radiusMm,1)}}{${f(d.tMm)}}}\\right)\\left(1+${c.CN}\\sqrt{\\tfrac{${f(d.bearingMm,0)}}{${f(d.tMm)}}}\\right)\\left(1-${c.Ch}\\sqrt{\\tfrac{${f(d.webMm,1)}}{${f(d.tMm)}}}\\right)\\cdot10^{-3}=${f(d.PnPerWebN/1000)}\\ \\text{kN}`,L('Một bụng tôn','One web')+(r.id==='C4'?L(`, chiều dài tựa tại gối biên ${f(d.bearingFullMm,0)} mm`,`, bearing length at the end support ${f(d.bearingFullMm,0)} mm`):'')+(d.bearingMm<d.bearingFullMm?L(`. Chỉ tính N = ${f(d.bearingMm,0)} mm trong ${f(d.bearingFullMm,0)} mm theo giới hạn N/t ≤ 210 và N/h ≤ 3.`,`. Only N = ${f(d.bearingMm,0)} mm of ${f(d.bearingFullMm,0)} mm counts, limits N/t ≤ 210 and N/h ≤ 3.`):''))
  add(`\\phi_wP_n=${f(c.phi)}\\cdot${f(d.PnPerWebN/1000)}\\cdot${f(d.websPerM,1)}=${f(r.capacity)}\\ \\text{kN/m}`)
  dc('R_u','\\phi_wP_n')
 }
 if(r.id==='C6')add(`\\sqrt{\\left(\\frac{M_u}{\\phi_bM_n}\\right)^2+\\left(\\frac{V_u}{\\phi_vV_n}\\right)^2}=\\sqrt{\\left(\\frac{${f(d.M)}}{${f(d.Ma)}}\\right)^2+\\left(\\frac{${f(d.V)}}{${f(d.Va)}}\\right)^2}=${f(r.ratio,3)}\\ ${r.ratio>1?'>':'\\le'}\\ 1`,L('M và V lấy cùng tiết diện, cùng tổ hợp.','M and V from the same section and combination.'))
 if(r.id==='C7'){
  add(`\\frac{P_u}{\\phi_wP_n}=\\frac{${f(d.PuPerWebKn,3)}}{${f(d.phiW)}\\cdot${f(d.Pn,3)}}=${f(d.individualP,3)};\\quad\\frac{M_u}{\\phi_bM_{n\\ell o}}=\\frac{${f(d.MuPerWebKnM,3)}}{${f(d.phiB)}\\cdot${f(d.Mnlo,3)}}=${f(d.individualM,3)}`,L('Giá trị cho một bụng tôn','Values for one web'))
  add(`\\frac{0.91\\,P_u/P_n+M_u/M_{n\\ell o}}{1.33\\,\\phi}=\\frac{0.91\\cdot${f(d.PuPerWebKn/d.Pn,3)}+${f(d.MuPerWebKnM/d.Mnlo,3)}}{1.33\\cdot${f(d.phiB)}}=${f(d.interaction,3)}`,L('Pt. H3-1','Eq. H3-1'))
  add(`D/C=\\max(${f(d.individualP,3)},${f(d.individualM,3)},${f(d.interaction,3)})=${f(r.ratio,3)}`)
 }
 if(r.id==='C8'){
  add(`EI=${f(d.E,0)}\\cdot${big(d.I)}\\cdot10^{-9}=${f(d.EI,1)}\\ \\text{kN·m}^2/\\text{m}`,d.entered?L('I do kỹ sư nhập.','I entered by the engineer.'):L('I là giá trị nhỏ hơn của I_e⁺ và I_e⁻.','I is the smaller of I_e⁺ and I_e⁻.'))
  add(`q=D_{deck}+D_{concrete}+D_{steel}=${f(d.q,3)}\\ \\text{kN/m}^2`,L('Không nhân hệ số, đặt trên mọi nhịp, không kể hoạt tải thi công.','Unfactored, on all spans, no construction live load.'))
  add(`\\Delta_{lim}=\\min\\left(\\frac{L_n}{180},19\\right)=\\min\\left(\\frac{${f(d.clearMm,0)}}{180},19\\right)=${f(r.capacity)}\\ \\text{mm}`)
  dc('\\Delta','\\Delta_{lim}')
 }
 if(r.id==='S1'){
  add(`f_{yd}=${d.elongation==='below10'?`\\min(345,\\ 0.75F_y)=\\min(345,\\ 0.75\\cdot${f(p.steelFyMPa,0)})`:`\\min(345,\\ F_y)=\\min(345,\\ ${f(p.steelFyMPa,0)})`}=${f(d.FyDesignMPa,1)}\\ \\text{MPa}`,L('Giới hạn chảy tính toán của tôn khi làm cốt thép sàn (SDI C-2017 §2.1.C.2).','Design yield stress of the deck as slab reinforcement (SDI C-2017 §2.1.C.2).'))
  add(`E_c=${sdiLambda(Number(p.concreteUnitWeightKnM3))<1?`0.043\\cdot${f(concreteDensityKgM3(Number(p.concreteUnitWeightKnM3)),0)}^{1.5}`:'4700'}\\sqrt{f'_c}=${f(d.Ec,0)}\\ \\text{MPa};\\quad n=\\frac{E_s}{E_c}=${f(d.modularRatio)}`,L(`f'c dùng để tính = ${f(d.fcDesignMPa,1)} MPa (tối đa 42 MPa)`,`f'c used = ${f(d.fcDesignMPa,1)} MPa (42 MPa maximum)`))
  if(d.mech){
   const m=d.mech
   add(`y=${f(m.y,1)}\\ \\text{mm};\\quad I_{cr}=\\frac{b\\,a^3}{12n}+\\frac{b\\,a}n\\left(y-\\tfrac a2\\right)^2+I_s+A_s(d-y)^2=${big(m.Icr)}\\ \\text{mm}^4/\\text{m}`,L(`Tiết diện quy đổi về thép, bê tông chỉ chịu nén, vùng nén a = ${f(m.depth,1)} mm, d = ${f(m.d,1)} mm.`,`Section transformed to steel, concrete in compression only, compressed depth a = ${f(m.depth,1)} mm, d = ${f(m.d,1)} mm.`))
   add(`M_s=\\frac{f_{yd}I_{cr}}{h-y}=${f(m.steelKnM)}\\ \\text{kN·m/m};\\quad M_c=\\frac{0.85f'_c\\,n\\,I_{cr}}{y}=${f(m.concreteKnM)}\\ \\text{kN·m/m}`,L("Ứng suất σ = M·y/I: đáy tôn đạt fyd và mặt trên bê tông đạt 0.85f'c.","Stress σ = M·y/I: deck soffit at fyd and slab surface at 0.85f'c."))
   add(`\\phi M_n=\\min(0.85${d.tested?'':`\\cdot K`}M_s,\\ 0.65M_c)=\\min(${f(m.phiS*m.K*m.steelKnM)},\\ ${f(m.phiC*m.concreteKnM)})=${f(r.capacity)}\\ \\text{kN·m/m}`,d.tested?'':L(`K = ${f(m.K,3)}, không lớn hơn K nhỏ nhất của Phụ lục 2, để sức kháng không cao hơn trường hợp trong phạm vi SDI.`,`K = ${f(m.K,3)}, not above the smallest Appendix 2 K, so the strength is not higher than inside the SDI limits.`))
   add(`\\tau=\\frac{V_uA_s(d-y)}{I_{cr}u}=${f(d.interface.tauMPa,3)}\\ \\text{MPa}`,L(`Ứng suất trượt giữa tôn và bê tông tại Vu = ${f(d.interface.V)} kN/m, u là chu vi tiếp xúc trên 1 m.`,`Shear stress between deck and concrete at Vu = ${f(d.interface.V)} kN/m, u is the contact length per metre width.`))
   dc('M_u','\\phi M_n')
   return eq
  }
  if(!finite(d.MyKnMPerM))return eq
  add(`y_{cc}=${d.limitedToTopping?'h_c=':''}${f(d.crackedNeutralAxisFromTopMm,1)}\\ \\text{mm};\\quad I_{cr}=\\frac{b\\,y_{cc}^3}{3n}+I_s+A_s(d-y_{cc})^2=${big(d.IcrMm4M)}\\ \\text{mm}^4/\\text{m}`,d.limitedToTopping?L('ycc lấy bằng chiều dày bê tông trên sóng (pt. A5-1).','ycc is limited to the concrete above the deck (Eq. A5-1).'):'')
  add(`M_y=\\frac{f_{yd}I_{cr}}{h-y_{cc}}=\\frac{${f(d.FyDesignMPa,1)}\\cdot${big(d.IcrMm4M)}}{${f(d.steelDistanceMm,1)}}\\cdot10^{-6}=${f(d.MyKnMPerM)}\\ \\text{kN·m/m}`)
  const q=d.classification,o=d.over,e=d.emboss
  if(finite(q?.compressionRatio))add(`\\frac cd=${f(q.compressionRatio,3)}\\ ${o||q.classification==='OVER_REINFORCED'?'\\ge':'<'}\\ \\left(\\frac cd\\right)_b=${f(q.balancedRatio,3)}`,q.classification==='OVER_REINFORCED'?L('Tiết diện nhiều thép, bê tông khống chế (pt. A3-6a).','Over-reinforced section, concrete governs (Eq. A3-6a).'):L('Tiết diện ít thép, tôn chảy trước (pt. A3-5a).','Under-reinforced section, the deck yields first (Eq. A3-5a).'))
  if(e&&finite(e.K1)){
   const parts=[e.ps1!==null?`p_{s1}=${f(e.ps1,1)}`:'',e.ps2!==null?`p_{s2}=${f(e.ps2,1)}`:''].filter(Boolean).join(';\\ ')
   add(`${parts};\\quad p_s=${f(e.ps,1)}${finite(e.psMin)?`\\ ${e.ps<e.psMin?'<':'\\ge'}\\ ${f(e.psMin,1)}`:''};\\quad p_h=${f(e.ph)}\\ \\text{mm};\\quad D_w=${f(e.Dw,1)}\\ \\text{mm}`,L(`Gân dập loại ${e.type}, pt. A2-1 đến A2-4 và Bảng A2-1.`,`Type ${e.type} embossment, Eqs. A2-1 to A2-4 and Table A2-1.`))
   if(e.type!==2)add(`K_{1}${e.type===3?"'":''}=\\min\\left(1.55,\\frac{0.07\\sqrt{D_w}}{p_h}\\right)=${f(e.K11,3)}`,L('Dw, ph tính bằng inch (pt. A2-12).','Dw and ph in inches (Eq. A2-12).'))
   if(e.type!==1)add(`K_{1}${e.type===3?"''":''}=\\frac{15t}{D_w\\sqrt{p_h}}=${f(e.K12,3)}`,L('t, Dw, ph tính bằng inch (pt. A2-13).','t, Dw and ph in inches (Eq. A2-13).'))
   if(e.type===3)add(`K_1=\\frac{K_1'p_{s1}+K_1''p_{s2}}{p_{s1}+p_{s2}}=${f(e.K1,3)}`,L('Pt. A2-14.','Eq. A2-14.'))
   add(`K=\\frac{K_3}{K_1}=\\frac{1.4}{${f(e.K1,3)}}\\le1\\Rightarrow K=${f(e.K,3)}`,L('Pt. A2-10, K3 = 1.4 cho dải sàn có nhiều sóng tôn kề nhau.','Eq. A2-10, K3 = 1.4 for a slab with many adjacent ribs.'))
  }
  if(d.minimumK){
   const m=d.minimumK
   add(`K_1=\\max\\left(1.55,\\ \\frac{15t}{D_w\\sqrt{p_h}}\\right)=\\max(1.55,\\ ${f(m.K12,3)})=${f(m.K1,3)};\\quad K_{min}=\\frac{1.4}{${f(m.K1,3)}}\\le1\\Rightarrow K=${f(m.K,3)}`,L(`Chưa có kích thước gân dập: K nhỏ nhất cho mọi loại gân của Phụ lục 2, với ph = ${f(m.ph)} mm (nhỏ nhất cho phép) và Dw = ${f(m.Dw,1)} mm (pt. A2-10 đến A2-14).`,`No embossment dimensions yet: smallest K for all embossment types of Appendix 2, with ph = ${f(m.ph)} mm (least permitted) and Dw = ${f(m.Dw,1)} mm (Eqs. A2-10 to A2-14).`))
  }
  if(o){
   add(`c=d\\left[\\sqrt{\\rho m+\\left(\\tfrac{\\rho m}2\\right)^2}-\\tfrac{\\rho m}2\\right]=${f(o.cMm,1)}\\ \\text{mm};\\quad\\rho=${f(o.rho,4)};\\quad m=${f(o.m,2)}`,L('Pt. A3-7 đến A3-9.','Eqs. A3-7 to A3-9.'))
   add(`\\varepsilon_{bot}=0.003\\frac{h-c}c=${f(o.bottomStrain,5)}\\ ${o.bottomStrain<=o.yieldStrain?'\\le':'>'}\\ \\frac{f_{yd}}{E_s}=${f(o.yieldStrain,5)}`,L('Biến dạng ở đáy tôn.','Strain at the bottom of the deck.'))
   if(finite(o.cYieldedMm))add(`c=${f(o.cYieldedMm,1)}\\ \\text{mm};\\quad\\phi_cM_n=0.65\\cdot${f(o.concreteKnMPerM)}=${f(o.phiC*o.concreteKnMPerM)}\\ \\text{kN·m/m}`,L('Cân bằng lực theo tương thích biến dạng, ứng suất tôn không vượt fyd.','Force equilibrium by strain compatibility, deck stress capped at fyd.'))
   else add(`\\phi_cf'_cb\\beta_1c\\left(d-\\tfrac{\\beta_1c}2\\right)=0.65\\cdot${f(o.concreteKnMPerM)}=${f(o.phiC*o.concreteKnMPerM)}\\ \\text{kN·m/m}`)
  }
  if(finite(r.ratio)){
   if(o)add(`\\phi M_n=\\min(${f(o.phiC*o.concreteKnMPerM)},\\ ${d.tested?'\\phi_sM_y':'\\phi_sKM_y'}=${f(o.limitKnMPerM)})=${f(d.sdiKnM)}\\ \\text{kN·m/m}`)
   else add(d.tested?`\\phi_sM_n=\\phi_sM_y=0.85\\cdot${f(d.MyKnMPerM)}=${f(d.sdiKnM)}\\ \\text{kN·m/m}`:`\\phi_sM_n=\\phi_sKM_y=${f(d.phi)}\\cdot${f(d.K,3)}\\cdot${f(d.MyKnMPerM)}=${f(d.sdiKnM)}\\ \\text{kN·m/m}`)
   if(d.elastic){
    const m=d.elastic
    add(`M_s=\\frac{f_{yd}I_{cr}}{h-y}=${f(m.steelKnM)}\\ \\text{kN·m/m};\\quad M_c=\\frac{0.85f'_c\\,n\\,I_{cr}}{y}=${f(m.concreteKnM)}\\ \\text{kN·m/m}`,L(`Kiểm tra theo sức bền vật liệu, σ = M·y/I trên tiết diện nứt quy đổi, y = ${f(m.y,1)} mm: đáy tôn đạt fyd, mặt trên bê tông đạt 0.85f'c.`,`Strength-of-materials check, σ = M·y/I on the cracked transformed section, y = ${f(m.y,1)} mm: deck soffit at fyd, slab surface at 0.85f'c.`))
    add(`\\phi M_n=\\min(${f(d.sdiKnM)},\\ 0.85${d.tested?'':'K'}M_s,\\ 0.65M_c)=\\min(${f(d.sdiKnM)},\\ ${f(m.phiS*m.K*m.steelKnM)},\\ ${f(m.phiC*m.concreteKnM)})=${f(r.capacity)}\\ \\text{kN·m/m}`,L('Lấy giá trị nhỏ nhất giữa SDI C-2017 và sức bền vật liệu.','The smallest of SDI C-2017 and strength of materials governs.'))
   }
   dc('M_u','\\phi M_n')
  }
 }
 if(r.id==='S2'){
  if(d.fromK){
   add(`V_{u,b}=\\frac{4M_u}{L}=\\frac{4\\cdot${f(d.Mu)}}{${f(d.L)}}=${f(r.demand)}\\ \\text{kN/m}`,L('Lực cắt tương ứng với mô men dương, dầm chịu tải đều (pt. A3-2).','Shear that corresponds to the positive moment under uniform load (Eq. A3-2).'))
   add(`V_t=\\frac{4KM_y}{L}=\\frac{4\\cdot${f(d.Mbond)}}{${f(d.L)}}=${f(d.Vt)}\\ \\text{kN/m}`,L(`Suy từ K = ${f(d.K,3)} ở mục S1, không phải Vt thí nghiệm.`,`Derived from K = ${f(d.K,3)} in S1, not a tested Vt.`))
  }
  add(`\\phi_vV_t=0.75\\cdot${f(d.Vt)}=${f(r.capacity)}\\ \\text{kN/m}`);dc(d.fromK?'V_{u,b}':'V_u','\\phi_vV_t')
 }
 if(r.id==='S11'){
  const y=d.layout
  add(`Q_n=0.5A_{sa}\\sqrt{f'_cE_c}=0.5\\cdot${f(d.Asa,0)}\\sqrt{${f(d.fc,1)}\\cdot${f(d.Ec,0)}}\\cdot10^{-3}=${f(d.QconcreteKn,1)}\\ \\text{kN}\\ \\le A_{sa}F_u=${f(d.QsteelKn,1)}\\Rightarrow Q_n=${f(d.QnKn,1)}\\ \\text{kN}`,L(`Đinh D${f(y.d,0)}, pt. A4-8. Giới hạn Asa·Fu được thêm để an toàn.`,`Stud D${f(y.d,0)}, Eq. A4-8. The limit Asa·Fu is added for safety.`))
  add(`N_s=\\frac{1000\\cdot${f(y.perRib,0)}}{${f(y.ribs,0)}\\cdot${f(y.pitch,1)}}=${f(d.Ns)}\\ \\text{/m}`,L(`Bước nhập ${f(y.entered,0)} mm, làm tròn lên bội số bước sóng: ${f(y.spacingMm,0)} mm.`,`Entered spacing ${f(y.entered,0)} mm, rounded up to a multiple of the rib pitch: ${f(y.spacingMm,0)} mm.`))
  if(finite(d.full))add(`\\phi M_n=${f(d.full)}\\ \\text{kN·m/m}`,L('Tiết diện nhiều thép: bê tông khống chế, đinh không làm tăng thêm (pt. A4-12a).','Over-reinforced: concrete governs and studs add no strength (Eq. A4-12a).'))
  else{
   add(`F_T=f_{yd}\\left(A_s-\\frac{A_{webs}}2-A_{bf}\\right)=${f(d.Fy,1)}\\left(${f(d.As,0)}-\\frac{${f(d.Awebs,0)}}2-${f(d.Abf,0)}\\right)\\cdot10^{-3}=${f(d.FTkN,1)}\\ \\text{kN/m};\\quad N_{su}=\\frac{F_T}{Q_n}=${f(d.Nsu)}\\ \\text{/m}`,L('Pt. A4-6, A4-7.','Eqs. A4-6, A4-7.'))
   add(`a=\\frac{A_sf_{yd}}{0.85f'_cb}=${f(d.aMm,1)}\\ \\text{mm};\\quad M_{nu}=A_sf_{yd}\\left(d-\\tfrac a2\\right)=${f(d.MnuKnM)}\\ \\text{kN·m/m}`,L(`Pt. A4-4, A4-5, d = ${f(d.dMm,1)} mm.`,`Eqs. A4-4, A4-5, d = ${f(d.dMm,1)} mm.`))
   add(d.share>=1?`N_s\\ge N_{su}\\Rightarrow M_n=M_{nu}=${f(d.MnKnM)}\\ \\text{kN·m/m}`:`M_n=M_{no}+(M_{nu}-M_{no})\\frac{N_s}{N_{su}}=${f(d.MnoKnM)}+(${f(d.MnuKnM)}-${f(d.MnoKnM)})\\cdot${f(d.share,3)}=${f(d.MnKnM)}\\ \\text{kN·m/m}`,d.share>=1?L('Pt. A4-9.','Eq. A4-9.'):L('Pt. A4-10, Mno là mô men không kể đinh ở mục S1.','Eq. A4-10, Mno is the moment without studs from S1.'))
   add(`\\phi_sM_n=0.85\\cdot${f(d.MnKnM)}=${f(r.capacity)}\\ \\text{kN·m/m}`)
  }
  dc('M_u','\\phi M_n')
 }
 if(r.id==='S12'){
  const label={PROJECTION:L('Đinh nhô trên đỉnh sóng ≥ 38 mm: chiều cao đinh','Stud ≥ 38 mm above the deck crest: stud height'),COVER:L('Bê tông trên mũ đinh ≥ 13 mm','Concrete above the stud head ≥ 13 mm'),
   SLENDER:L('Chiều cao đinh ≥ 4d','Stud height ≥ 4d'),RIB:L('Bề rộng trung bình của sóng ≥ 50 mm','Average rib width ≥ 50 mm'),
   MIN_SPACING:L('Bước đinh ≥ 4d','Stud spacing ≥ 4d'),MAX_SPACING:L('Bước đinh ≤ 914 mm (SDI §A4.3)','Stud spacing ≤ 914 mm (SDI §A4.3)')}
  for(const x of d.items)add(x.provided>0?`\\frac{${f(x.required,0)}}{${f(x.provided,0)}}=${f(x.ratio,3)}`:`${f(x.provided,0)}\\ \\text{mm}<${f(x.required,0)}\\ \\text{mm}`,label[x.id])
  add(`D/C=${f(r.ratio,3)}`)
 }
 if(r.id==='S13'){
  add(`P_u=${f(d.gammaL,1)}P=${f(d.gammaL,1)}\\cdot${f(d.P)}=${f(d.PuKn)}\\ \\text{kN};\\quad q_D=${f(d.qDead,3)}\\ \\text{kN/m}^2`)
  add(`b_m=b_2+2t_c+2t_t=${f(d.b2Mm,0)}+2\\cdot${f(d.hcMm,0)}+2\\cdot${f(d.toppingMm,0)}=${f(d.parts[0].bm,0)}\\ \\text{mm}`,L('P thay cho hoạt tải phân bố (ASCE 7-16 §4.4), đặt tại mỗi 1/20 chiều dài nhịp. Tĩnh tải có hệ số đặt trên mọi nhịp.','P replaces the uniform live load (ASCE 7-16 §4.4) and is placed at every 1/20 of each span. The factored dead load acts on all spans.'))
  const name={S1:['M_u^+','\\phi M_n^+','kN·m/m'],S3:['M_u^-','\\phi M_n^-','kN·m/m'],S4:['V_u','\\phi V_n','kN/m'],S2:['V_u','\\phi_vV_t','kN/m'],S5:['\\Delta_P','','mm']}
  for(const x of d.parts){
   const k=x.factor===4/3?'\\tfrac43':String(x.factor)
   if(x.id!=='S2')add(`b_e=b_m+${k==='1'?'':k}\\left(1-\\tfrac xL\\right)x=${f(x.beMm,0)}\\ \\text{mm}\\ \\left(\\le106.8\\cdot25.4\\,\\tfrac{t_c}h=${f(x.limit,0)}\\right);\\quad P/b_e=${f((x.id==='S5'?d.P:d.PuKn)*1000/x.beMm)}\\ \\text{kN/m}`,L(`P tại nhịp ${x.span}, x = ${f(x.xMm,0)} mm từ gối gần nhất.`,`P in span ${x.span}, x = ${f(x.xMm,0)} mm from the nearest support.`))
   const [a,b,u]=name[x.id]
   add(`\\frac{${a}}{${x.id==='S5'?'\\Delta_{lim}':b}}=\\frac{${f(x.value,x.id==='S5'?3:2)}}{${f(x.capacity)}}=${f(x.ratio,3)}`,x.id==='S5'?L('Độ võng do P không hệ số, giới hạn như S5 (mm).','Deflection from the unfactored P, same limit as S5 (mm).'):L(`Sức kháng lấy từ ${x.id} (${u}).`,`Strength from ${x.id} (${u}).`))
  }
  add(`D/C=${f(r.ratio,3)}`)
 }
 if(r.id==='S14'){
  add(`b_e=${f(d.beMm,0)}\\ \\text{mm};\\quad W=\\frac L2+b_3=${f(d.WMm,0)}\\ \\text{mm}\\ (\\le L);\\quad M_{wa}=\\frac{P_ub_e}{15W}=\\frac{${f(d.PuKn)}\\cdot${f(d.beMm,0)}}{15\\cdot${f(d.WMm,0)}}=${f(d.MwaKnM,3)}\\ \\text{kN·m/m}`,L('P đặt giữa nhịp, nơi be lớn nhất.','P at midspan, where be is largest.'))
  add(`a=\\frac{A_sf_y}{0.85f'_c\\cdot1000}=\\frac{${f(d.As,0)}\\cdot${f(d.fy,0)}}{0.85\\cdot${f(d.fc,1)}\\cdot1000}=${f(d.aMm)}\\ \\text{mm};\\quad\\varepsilon_t=${f(d.epsilonT,4)}\\ ${d.tensionControlled?'\\ge':'<'}\\ ${f(d.limit,4)}`,`${d.designation}`)
  add(`\\phi M_n=\\phi A_sf_y\\left(d-\\tfrac a2\\right)=${f(d.phi,3)}\\cdot${f(d.As,0)}\\cdot${f(d.fy,0)}\\,(${f(d.dMm,1)}-${f(d.aMm/2)})\\cdot10^{-6}=${f(d.phiMnKnM,3)}\\ \\text{kN·m/m}`,d.auto?L('d tính từ mặt sàn đến tâm thép phân bố, đặt ngay dưới thép lớp trên.','d is measured from the slab surface to the distribution bars, placed directly under the top bars.'):L('d do kỹ sư nhập.','d entered by the engineer.'))
  add(`\\frac{M_{wa}}{\\phi M_n}=${f(d.items.moment,3)};\\quad\\frac{0.0018\\cdot1000\\,t_c}{A_s}=\\frac{${f(d.AsMin,0)}}{${f(d.As,0)}}=${f(d.items.area,3)};\\quad\\frac s{\\min(3t_c,450)}=\\frac{${f(d.s,0)}}{${f(d.sMax,0)}}=${f(d.items.spacing,3)}`,L('0.0018·1000·tc là cốt thép chịu uốn tối thiểu của dải này (ACI 318-19 §7.6.1.1), lớn hơn mức co ngót và nhiệt độ ở mục S7.','0.0018·1000·tc is the minimum flexural steel of this strip (ACI 318-19 §7.6.1.1), larger than the shrinkage and temperature steel of check S7.'))
  add(`D/C=${f(r.ratio,3)}`)
 }
 if(r.id==='S15'){
  add(`b_o=2(b_2+h_c)+2(b_3+h_c)=${f(d.boMm,0)}\\ \\text{mm};\\quad\\beta_c=${f(d.betaC)};\\quad0.043\\left(2+\\tfrac4{\\beta_c}\\right)\\le0.332\\Rightarrow${f(d.factor,3)}`,L('Tiết diện tới hạn cách mép diện truyền tải hc/2.','Critical section at hc/2 from the loaded area.'))
  add(`V_{pr}=\\phi_v\\cdot${f(d.factor,3)}\\sqrt{f'_c}\\,b_oh_c=${f(d.phi)}\\cdot${f(d.factor,3)}\\sqrt{${f(d.fc,1)}}\\cdot${f(d.boMm,0)}\\cdot${f(d.hcMm,0)}\\cdot10^{-3}=${f(r.capacity)}\\ \\text{kN}`)
  dc('P_u','V_{pr}')
 }
 if(r.id==='S3'){
  add(`A_s=${f(d.AsMm2M,0)}\\ \\text{mm}^2/\\text{m};\\quad d=${f(d.dMm,1)}\\ \\text{mm};\\quad A_sf_y=0.85f'_c\\int_0^a b(y)\\,dy\\Rightarrow a=${f(d.aMm)}\\ \\text{mm}`,L(`${d.designation}, fy = ${f(d.fyBar,0)} MPa. b(y) là bề rộng bê tông trong sóng.`,`${d.designation}, fy = ${f(d.fyBar,0)} MPa. b(y) is the concrete width in the ribs.`))
  add(`c=\\frac{a}{\\beta_1}=${f(d.cMm)}\\ \\text{mm};\\quad\\varepsilon_t=0.003\\frac{d-c}{c}=${f(d.epsilonT,5)}\\ ${d.epsilonT<d.epsY+.003?'<':'\\ge'}\\ \\varepsilon_y+0.003=${f(d.epsY+.003,5)}`)
  if(finite(r.ratio)){
   add(`\\phi M_n=\\phi A_sf_y(d-y_c)=${f(d.phi,3)}\\cdot${f(d.AsMm2M,0)}\\cdot${f(d.fyBar,0)}\\,(${f(d.dMm,1)}-${f(d.compressionCentroidYfromBottomMm)})\\cdot10^{-6}=${f(r.capacity)}\\ \\text{kN·m/m}`)
   dc('M_u','\\phi M_n')
   const v=d.development
   if(v)add(`\\ell_d=\\frac{f_y\\psi_t\\psi_e\\psi_g}{${v.coefficient}\\lambda\\sqrt{f'_c}}d_b\\ge300\\Rightarrow\\ell_d=${f(v.ldMm,0)}\\ \\text{mm};\\quad\\ell_{st}=1.3\\ell_d=${f(v.lapMm,0)}\\ \\text{mm}`,L(`Chiều dài neo và nối chồng lớp B của thép lớp trên, ψt = ${v.psiT}, ψe = 1, ψg = ${v.psiG} (ACI 318-19 §25.4.2.3, §25.5.2).`,`Development and Class B lap length of the top bars, ψt = ${v.psiT}, ψe = 1, ψg = ${v.psiG} (ACI 318-19 §25.4.2.3, §25.5.2).`))
  }
 }
 if(r.id==='S4'){
  add(d.autoAc?`A_c=\\frac{1000}{s_r}\\left(\\frac{b_1+b_2}2h_d+\\frac{b_2+b_3}2h_c\\right)=\\frac{1000}{${f(d.pitch,1)}}\\left(\\frac{${f(d.wb,1)}+${f(d.area.crestMm,1)}}2\\cdot${f(d.h,0)}+\\frac{${f(d.area.crestMm,1)}+${f(d.area.topMm,1)}}2\\cdot${f(d.H-d.h,0)}\\right)=${big(d.Ac)}\\ \\text{mm}^2/\\text{m}`:`A_c=${big(d.Ac)}\\ \\text{mm}^2/\\text{m}`,
   d.autoAc?L('Theo Hình 2-1: b1, b2, b3 là bề rộng bê tông tại đáy sóng, đỉnh sóng và mặt sàn. Cạnh trên kéo dài theo phương bụng tôn, b3 không lớn hơn bước sóng.','Per Figure 2-1: b1, b2, b3 are the concrete widths at the rib bottom, deck crest and slab surface. The upper sides continue the web lines and b3 is limited to the pitch.'):L('Ac do kỹ sư nhập.','Ac entered by the engineer.'))
  add(`V_c=0.166\\lambda\\sqrt{f'_c}A_c=0.166\\cdot${f(d.lambda)}\\sqrt{${f(d.fc,1)}}\\cdot${big(d.Ac)}\\cdot10^{-3}=${f(d.Vc)}\\ \\text{kN/m};\\quad V_D=${f(d.VD)}\\ \\text{kN/m}`,L(`V_D là sức kháng cắt danh nghĩa của tôn theo AISI G2 với fyd = ${f(d.FyDesign,1)} MPa.`,`V_D is the nominal deck shear strength per AISI G2 with fyd = ${f(d.FyDesign,1)} MPa.`))
  add(`\\phi V_n=\\phi_cV_c+\\phi_sV_D=${f(d.phiC)}\\cdot${f(d.Vc)}+${f(d.phiS)}\\cdot${f(d.VD)}=${f(d.sum)}\\ \\text{kN/m}`)
  add(`\\phi V_n\\le\\phi_c\\,0.332\\sqrt{f'_c}A_c=${f(d.cap)}\\ \\text{kN/m}\\Rightarrow\\phi V_n=${f(r.capacity)}\\ \\text{kN/m}`)
  dc('V_u','\\phi V_n')
 }
 if(r.id==='S5'||r.id==='S6'){
  const s=d.stiffness
  add(d.entered?`EI=${f(d.EI,1)}\\ \\text{kN·m}^2/\\text{m}`:`I_d=\\frac{I_u+I_{cr}}2=\\frac{${big(s.IuMm4M)}+${big(s.IcrMm4M)}}2=${big(s.IdMm4M)}\\ \\text{mm}^4/\\text{m};\\quad EI=${f(d.EI,1)}\\ \\text{kN·m}^2/\\text{m}`,d.entered?L('EI do kỹ sư nhập.','EI entered by the engineer.'):L('Quy đổi về thép, phương trình A5-1 đến A5-5.','Transformed to steel, Eqs. A5-1 to A5-5.'))
  if(r.id==='S5')add(`\\Delta_L=${f(d.live,3)}\\ \\text{mm};\\quad\\Delta_{lim}=\\frac L{${f(d.liveRatio,0)}}=${f(r.capacity)}\\ \\text{mm}`,L(`q = ${f(d.qLive)} kN/m², cách đặt hoạt tải bất lợi nhất.`,`q = ${f(d.qLive)} kN/m², worst live-load pattern.`))
  else{
   add(`\\Delta=\\Delta_L(1+\\xi\\psi)+\\Delta_{sus}(1+\\xi)=${f(d.live,3)}(1+${d.xi}\\cdot${f(d.psi)})+${f(d.sustained,3)}(1+${d.xi})=${f(d.total,3)}\\ \\text{mm}`,L(`Tải dài hạn ${f(d.qSus)} kN/m², ρ' = 0 nên λΔ = ξ = ${d.xi}.`,`Sustained load ${f(d.qSus)} kN/m², ρ' = 0 so λΔ = ξ = ${d.xi}.`))
   add(`\\Delta_{lim}=\\frac L{${f(d.totalRatio,0)}}=${f(r.capacity)}\\ \\text{mm}`)
  }
  dc('\\Delta','\\Delta_{lim}')
 }
 if(r.id==='S7'){
  add(`A_{s,min}=\\max(0.00075\\cdot1000\\,h_c,\\ 59.3)=\\max(0.75\\cdot${f(d.topping,0)},\\ 59.3)=${f(r.demand,1)}\\ \\text{mm}^2/\\text{m}`)
  add(`A_s=${f(r.capacity,1)}\\ \\text{mm}^2/\\text{m}`,`${d.designation}. `+L(`Bước ${f(d.s,0)} mm, khuyến nghị ≤ ${f(d.sRecommended,0)} mm.`,`Spacing ${f(d.s,0)} mm, recommended ≤ ${f(d.sRecommended,0)} mm.`));dc('A_{s,min}','A_s')
 }
 if(r.id==='S8'){
  add(`\\frac{A_{s,min}}{A_s}=\\frac{0.0018\\cdot1000\\cdot${f(d.H,0)}}{${f(d.As,0)}}=${f(d.area,3)};\\quad\\frac s{s_{max}}=\\frac{${f(d.s,0)}}{${f(d.sMax,0)}}=${f(d.spacing,3)}`,d.designation)
  add(`s_{max}=\\min\\left(3h,\\ 450,\\ 380\\tfrac{280}{f_s}-2.5c_c,\\ 300\\tfrac{280}{f_s}\\right)=${f(d.sMax,0)}\\ \\text{mm};\\quad f_s=\\tfrac23f_y=${f(d.fs,0)}\\ \\text{MPa};\\quad c_c=${f(d.cc,0)}\\ \\text{mm}`,L('Hai số hạng sau là giới hạn kiểm soát nứt, Bảng 24.3.2.','The last two terms are the crack-control limit of Table 24.3.2.'))
  add(`D/C=${f(r.ratio,3)}`)
 }
 if(r.id==='C9')add(`s=${f(d.s,0)}\\ \\text{mm};\\quad s_{max}=400\\ \\text{mm};\\quad D/C=\\frac{${f(d.s,0)}}{400}=${f(r.ratio,3)}`,L('SDI C-2017 §3.1.B: bước trung bình ≤ 400 mm. Các liên kết cách đều nhau, nên giới hạn này áp dụng cho từng bước.','SDI C-2017 §3.1.B: average spacing ≤ 400 mm. The spacing is uniform, so the limit applies to every fastener.'))
 if(r.id==='S10'){
  add(`f'_{c,t}=0.75f'_c=${f(d.fcEarly,1)}\\ \\text{MPa};\\quad D=${f(d.slab,3)}\\ \\text{kN/m}^2;\\quad L=${f(d.live,3)}\\ \\text{kN/m}^2`,L('Tổ hợp 1.4D và 1.2D + 1.6L trên các nhịp chính (hệ số sử dụng). Phản lực hàng chống trả lại sàn cộng với moment sẵn có trong tôn bằng moment của trọng lượng sàn phân bố đều. Ứng suất có sẵn trong tôn từ lúc đổ bê tông không cộng riêng, theo cách tính của SDI C-2017.','Combinations 1.4D and 1.2D + 1.6L on the permanent spans (service factors). The released shore reactions plus the moment already in the deck equal the moment of the uniform slab weight. The stress locked in the deck since concrete placement is not added separately, as in the SDI C-2017 method.'))
  for(const x of d.parts)add(`\\text{${x.id}}:\\ D/C=\\frac{${f(x.demand)}}{${f(x.capacity)}}=${f(x.ratio,3)}`,completeCheckLabel(locale,x.id))
  add(`D/C=${f(r.ratio,3)}`)
  if(d.reduced)add(`\\varepsilon_t=${d.reduced.epsilonT.toFixed(5)}<\\varepsilon_y+0.003=${d.reduced.limit.toFixed(5)};\\quad\\phi=${f(d.reduced.phi,3)}`,L("S3 khi tháo chống dùng φ giảm theo ACI 318-19 Bảng 21.2.2. ACI §26.11.2.1(c) yêu cầu đủ cường độ tại thời điểm tháo chống. Điều kiện §7.3.3.1 xét ở mục S3 với f'c thiết kế.","S3 at shore removal uses the reduced φ of ACI 318-19 Table 21.2.2. ACI §26.11.2.1(c) requires sufficient strength at the time of removal. Provision §7.3.3.1 is checked in S3 with the specified f'c."))
 }
 if(r.id==='S9'){
  const [top,cover,fit]=d.items
  add(`h_c=${f(top.capacity,0)}${top.ratio>1?'<':'\\ge '}50\\ \\text{mm};\\quad D/C=\\frac{50}{${f(top.capacity,0)}}=${f(top.ratio,3)}`,L('Bê tông trên đỉnh sóng (SDI C-2017 §2.4.B.6.a)','Concrete above the deck (SDI C-2017 §2.4.B.6.a)'))
  add(`c=${f(cover.capacity,1)}\\ \\text{mm};\\quad D/C=\\frac{20}{${f(cover.capacity,1)}}=${f(cover.ratio,3)}`,L('Lớp bảo vệ nhỏ nhất (ACI 318-19 Bảng 20.5.1.3.1)','Smallest cover (ACI 318-19 Table 20.5.1.3.1)'))
  add(`\\frac{c+\\Sigma d_b}{h_c}=\\frac{${f(fit.demand,1)}}{${f(fit.capacity,0)}}=${f(fit.ratio,3)}`,L('Các lớp thép phải nằm trong bê tông trên đỉnh sóng','The bar layers must lie in the concrete above the deck'))
  add(`D/C=${f(r.ratio,3)}`)
 }
 return eq
}
function sectionSvg(p,g,locale){
 const W=700,H=210,k=Math.min(620/(3*p.pitchMm),130/p.slabTotalDepthMm),x0=(W-3*p.pitchMm*k)/2,y0=165
 const X=x=>(x0+x*k).toFixed(1),Y=y=>(y0-y*k).toFixed(1),pts=[0,1,2].flatMap(i=>g.points.map(([x,y])=>[x+i*p.pitchMm,y]))
 const line=pts.map(([x,y],i)=>(i?'L':'M')+X(x)+' '+Y(y)).join(' ')
 const label=locale==='vi'?'Mặt cắt ngang, đơn vị mm':'Cross-section, mm'
 return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}"><path d="${line} L${X(3*p.pitchMm)} ${Y(p.slabTotalDepthMm)} L${X(0)} ${Y(p.slabTotalDepthMm)} Z" fill="#e3e6e9"/><path d="${line}" fill="none" stroke="#17466b" stroke-width="2.5"/>`+
  `<path d="M${X(0)} 180H${X(p.pitchMm)} M${X(0)} 175v10 M${X(p.pitchMm)} 175v10" stroke="#333" fill="none"/><text x="${X(p.pitchMm/2)}" y="200" text-anchor="middle">s = ${f(p.pitchMm,1)}</text>`+
  `<text x="${X(1.5*p.pitchMm)}" y="${Y(p.slabTotalDepthMm)-6}" text-anchor="middle">h = ${f(p.slabTotalDepthMm,0)}; h<tspan dy="3" font-size="9">r</tspan><tspan dy="-3"> = ${f(p.deckDepthMm,0)}</tspan>; t = ${f(p.nominalThicknessMm-p.coatingDeductionMm)}</text></svg>`
}
/** M and V envelopes with the extreme values written at every support and at the section of the largest M of every span. */
function envelopeSvg(envelope,locale){
 const W=700,x0=40,x1=690,mBase=108,vBase=290,total=envelope.spansM.reduce((a,b)=>a+b,0),X=x=>x0+(x1-x0)*x/total
 const spans=[],peaks=[];let o=0
 envelope.spansM.forEach((s,i)=>{
  const at=(x,side)=>({x:o+x,v:inspectEnvelopeAtX(envelope,o+x,side)}),top=envelope.perSpan?.[i]?.Mmax?.localXM
  // A span without an interior maximum is labelled at midspan.
  const peak=at(top>s*.02&&top<s*.98?top:s/2,'left')
  peaks.push(peak)
  spans.push([...Array.from({length:33},(_,j)=>at(s*j/32,j?'left':'right')),peak].sort((a,b)=>a.x-b.x));o+=s
 })
 const flat=spans.flat(),mMax=Math.max(1e-9,...flat.flatMap(q=>[Math.abs(q.v.Mmax.M),Math.abs(q.v.Mmin.M)])),vMax=Math.max(1e-9,...flat.flatMap(q=>[Math.abs(q.v.Vmax.V),Math.abs(q.v.Vmin.V)]))
 const mY=m=>mBase+66*m/mMax,vY=v=>vBase-62*v/vMax,C={Mmax:'#17659b',Mmin:'#9b5686',Vmax:'#b36b27',Vmin:'#4c7a62'}
 const curve=(get,Y,color)=>spans.map(s=>`<path d="${s.map((q,i)=>(i?'L':'M')+X(q.x).toFixed(1)+' '+Y(get(q.v)).toFixed(1)).join(' ')}" fill="none" stroke="${color}" stroke-width="1.8"/>`).join('')
 const size=(x1-x0)*Math.min(...envelope.spansM)/total<50?7.5:9.5
 const label=(x,y,value,key,anchor='middle')=>`<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" style="font-size:${size}px;fill:${C[key]};stroke:#fff;stroke-width:2.5px;paint-order:stroke">${f(value)}</text>`
 const above=-4,below=size+2,labels=[],wide=size*2.9
 // Curve heights of one span under a label, so the number stays clear of the line.
 const under=(i,from,to,y)=>spans[i].filter(q=>X(q.x)>=from-1&&X(q.x)<=to+1).map(q=>y(q.v))
 peaks.forEach(({x,v},i)=>labels.push(label(X(x),mY(v.Mmax.M)+below,v.Mmax.M,'Mmax'),label(X(x),Math.min(mBase,mY(v.Mmin.M),...under(i,X(x)-wide/2,X(x)+wide/2,q=>mY(q.Mmin.M)))+above,v.Mmin.M,'Mmin')))
 spans.forEach((s,i)=>{
  const a=s[0],b=s.at(-1)
  if(i)labels.push(label(X(a.x),mY(a.v.Mmin.M)+above,a.v.Mmin.M,'Mmin'),label(X(a.x),Math.max(mBase,mY(a.v.Mmax.M))+below,a.v.Mmax.M,'Mmax'))
  for(const [q,dx,anchor] of [[a,3,'start'],[b,-3,'end']]){const from=X(q.x)+(dx<0?dx-wide:0),to=X(q.x)+(dx<0?0:dx+wide);labels.push(label(X(q.x)+dx,Math.min(vBase,...under(i,from,to,v=>vY(v.Vmax.V)))+above,q.v.Vmax.V,'Vmax',anchor),label(X(q.x)+dx,Math.max(vBase,...under(i,from,to,v=>vY(v.Vmin.V)))+below,q.v.Vmin.V,'Vmin',anchor))}
 })
 let sx=0;const supports=[0,...envelope.spansM.map(s=>sx+=s)].map((x,i)=>`<path d="M${X(x)} 22V372" stroke="#bbb" stroke-dasharray="3 4"/><text x="${X(x)}" y="387" text-anchor="middle">${envelope.supportNames?.[i]??'S'+(i+1)}</text>`).join('')
 return `<svg viewBox="0 0 ${W} 395" role="img" aria-label="${locale==='vi'?'Biểu đồ bao M và V':'M and V envelope'}">${supports}<path d="M${x0} ${mBase}H${x1} M${x0} ${vBase}H${x1}" stroke="#555"/>`+
  `<text x="2" y="14">M (kN·m/m)</text><text x="2" y="210">V (kN/m)</text>`+
  curve(v=>v.Mmax.M,mY,C.Mmax)+curve(v=>v.Mmin.M,mY,C.Mmin)+curve(v=>v.Vmax.V,vY,C.Vmax)+curve(v=>v.Vmin.V,vY,C.Vmin)+labels.join('')+'</svg>'
}
export function buildDeckReport(input,checks,{locale='vi',meta={}}={}){
 const L=(vi,en)=>locale==='vi'?vi:en,p=input.profile,g=input.geometry,sections=[]
 const sec=(title,...blocks)=>sections.push({title:`${sections.length+1}. ${title}`,blocks:blocks.filter(Boolean)})
 const table=(head,rows,numeric=true)=>({type:'table',head,rows,numeric}),para=text=>({type:'p',text}),list=items=>({type:'list',items})
 const status=r=>completeStatusLabel(locale,r.status)
 sec(L('Tiêu chuẩn và phạm vi','Standards and scope'),
  para(L('Phương pháp LRFD. Tính cho dải sàn rộng 1 m. Tiêu chuẩn áp dụng:','LRFD method. A 1 m wide strip is designed. Standards used:')),list(DECK_STANDARDS),
  para(L('Phạm vi: tôn làm cốp pha khi đổ bê tông, sau đó sàn liên hợp khi sử dụng (uốn, cắt, độ võng, tải tập trung, chọc thủng, cốt thép tối thiểu). Chưa kiểm tra:','Scope: deck as formwork during concrete placement, then the composite slab in service (flexure, shear, deflection, concentrated load, punching, minimum reinforcement). Not checked:')),
  list(checks.exclusions.map(c=>completeExclusion(locale,c))))
 const s={...SERVICE_DEFAULTS,...input.forms.service}
 sec(L('Số liệu đầu vào','Input data'),{type:'svg',svg:sectionSvg(p,g,locale)},
  table([L('Thông số','Parameter'),L('Giá trị','Value'),L('Đơn vị','Unit')],[
   [L('Loại tôn','Deck profile'),p.name||'—',''],[L('Bước sóng s','Rib pitch s'),f(p.pitchMm,1),'mm'],
   ...(p.libraryId?[[L('Nguồn hình học','Shape source'),(isLibraryShape(p)?L('Mô hình DXF theo','DXF model after'):L('Đã chỉnh sửa từ mô hình','Edited from the model of'))+' '+deckLibraryProfile(p.libraryId).supplier,'']]:[]),
   [L('Cánh trên / cánh dưới','Top / bottom flat'),`${f(p.topFlatMm,1)} / ${f(p.bottomFlatMm,1)}`,'mm'],
   ...(g.flanges.bottom[1]?[[L('Đáy trong tấm / đáy tại mí nối','Valley inside the sheet / at the side lap'),`${f(g.flanges.bottom[0].widthMm,1)} / ${f(g.flanges.bottom[1].widthMm,1)}`,'mm']]:[]),
   ...[['top',L('Gân dọc cánh trên (miệng / mặt / cao)','Crest stiffener (opening / face / height)')],['bottom',L('Gân dọc cánh dưới (miệng / mặt / cao)','Valley stiffener (opening / face / height)')]].flatMap(([k,label])=>{const q=g.flanges[k][0].stiffener;return q?[[label,`${f(q.widthMm,1)} / ${f(q.faceMm,1)} / ${f(q.depthMm,1)}`,'mm']]:[]}),
   [L('Chiều cao sóng / chiều dày sàn','Deck depth / slab depth'),`${f(p.deckDepthMm,0)} / ${f(p.slabTotalDepthMm,0)}`,'mm'],
   [L('Chiều dày tôn thiết kế t','Design thickness t'),f(g.designThicknessMm,3),'mm'],[L('Giới hạn chảy của tôn Fy','Deck yield strength Fy'),f(p.steelFyMPa,0),'MPa'],
   [L('Mô đun đàn hồi thép','Steel modulus'),f(p.steelModulusMpa,0),'MPa'],[L('Diện tích tôn As','Deck area As'),f(g.gross.areaMm2M,0),'mm²/m'],
   [L('Trọng tâm / mô men quán tính nguyên','Centroid / gross inertia'),`${f(g.gross.centroidYmm,1)} mm / ${plain(g.gross.inertiaMm4M)}`,'mm⁴/m'],
   [L("Bê tông f'c","Concrete f'c"),f(s.fcMPa,1)+(s.confirmedCylinderFcMPa?'':L(` (quy đổi từ ${s.concreteClass||'cấp B'})`,` (converted from ${s.concreteClass||'class B'})`)),'MPa'],
   [L('Thép lớp trên','Top bars'),`D${s.topBarDiameterMm}a${s.topBarSpacingMm}, fy ${f(s.rebarFyMPa,0)} MPa`,''],
   [L('Thép phân bố','Distribution bars'),`D${s.tempBarDiameterMm}a${s.tempBarSpacingMm}`,''],[L('Lớp bảo vệ trên','Top cover'),f(s.topCoverMm,0),'mm'],
   s.compositeMethod==='testedShearBond'?[L('Vt thí nghiệm / nguồn','Tested Vt / source'),`${f(s.testedVtKnPerM)} kN/m / ${s.testSource||'—'}`,'']:s.kMethod==='embossment'?[L('Gân dập','Embossment'),L(`Loại ${s.embossmentType}, ph = ${f(s.embossmentHeightMm)}, l = ${[s.embossmentL1Mm,...(s.embossmentType===1?[]:[s.embossmentL2Mm])].map(x=>f(x,1)).join(' + ')}, S = ${[s.embossmentS1Mm,...(s.embossmentType===3?[s.embossmentS2Mm]:[])].map(x=>f(x,1)).join(' / ')}`,`Type ${s.embossmentType}, ph = ${f(s.embossmentHeightMm)}, l = ${[s.embossmentL1Mm,...(s.embossmentType===1?[]:[s.embossmentL2Mm])].map(x=>f(x,1)).join(' + ')}, S = ${[s.embossmentS1Mm,...(s.embossmentType===3?[s.embossmentS2Mm]:[])].map(x=>f(x,1)).join(' / ')}`),'mm']:[L('Hệ số K / nguồn','K factor / source'),`${f(s.K,3)} / ${s.positiveSource||'—'}`,''],
   ...(p.shearStudDiameterMm&&p.shearStudHeightMm&&p.shearStudSpacingMm?[[L('Đinh chống cắt','Shear studs'),L(`D${f(p.shearStudDiameterMm,0)} cao ${f(p.shearStudHeightMm,0)}, bước ${f(p.shearStudSpacingMm,0)}, ${p.shearStudsPerRib??1} đinh mỗi sóng`,`D${f(p.shearStudDiameterMm,0)} height ${f(p.shearStudHeightMm,0)}, spacing ${f(p.shearStudSpacingMm,0)}, ${p.shearStudsPerRib??1} per rib`),'mm']]:[]),
   [L('Các nhịp','Spans'),input.spansM.map(x=>f(x)).join(' / '),'m'],[L('Bề rộng cánh dầm phụ / gối N','Beam flange / support width N'),f(input.supportWidthMm,0),'mm'],
   [L('Chiều dài tựa tại gối biên','Bearing length at end supports'),`${f(endBearing(input.supportWidthMm,input.forms?.construction),0)} ${input.forms?.construction?.endBearingMm>0?L('(kỹ sư nhập)','(entered)'):L('(giả thiết: nửa bề rộng cánh)','(assumed: half the flange width)')}`,'mm'],
   [L('Chống tạm khi thi công','Temporary shoring'),input.shoring?L(`${input.shoring.count} hàng mỗi nhịp, đầu chống rộng ${f(input.shoring.shoreWidthMm,0)} mm`,`${input.shoring.count} line(s) per span, bearing width ${f(input.shoring.shoreWidthMm,0)} mm`):L('Không','No'),''],
  ],false))
 const c=input.loads.construction,v=input.loads.service,F=input.factors
 sec(L('Tải trọng và tổ hợp','Loads and combinations'),
  table([L('Tải trọng tiêu chuẩn','Characteristic load'),'kN/m²',L('Hệ số thi công','Construction factor'),L('Hệ số sử dụng','Service factor')],[
   [L('Tôn','Steel deck'),f(input.dead.steel,3),f(F.construction.deck,1),f(F.service.dead,1)],
   [L('Bê tông','Concrete'),f(input.dead.concrete,3),f(F.construction.concrete,1),f(F.service.dead,1)],
   [L('Cốt thép và phụ kiện','Reinforcement and allowance'),f(input.dead.reinforcement,3),f(F.construction.mesh,1),f(F.service.dead,1)],
   [L('Hoạt tải khi đổ bê tông','Live load with wet concrete'),f(c.constructionLive),f(F.construction.constructionLive,1),'—'],
   [L('Hoạt tải trên tôn trần','Live load on bare deck'),f(c.prePourLive),f(F.construction.prePourLive,1),'—'],
   [L('Tải tập trung khi thi công P (kN trên 1 m bề rộng)','Concentrated construction load P (kN per 1 m width)'),f(c.point),f(F.construction.point,1),'—'],
   [L('Thiết bị thi công','Construction equipment'),f(c.equipment),f(F.construction.equipment,1),'—'],
   [L('Tĩnh tải thi công khác','Other construction dead load'),f(c.otherDead),f(F.construction.otherDead,1),'—'],
   [L('Tải treo','Suspended dead load'),f(v.col),'—',f(F.service.col,1)],[L('Tĩnh tải hoàn thiện','Superimposed dead load'),f(v.otherDead),'—',f(F.service.otherDead,1)],
   [L('Hoạt tải sử dụng','Service live load'),f(v.mell),'—',f(F.service.live,1)],
   ...(s.concentratedKn>0?[[L(`Tải tập trung khi sử dụng P (kN) trên diện ${f(s.concentratedB2Mm,0)} × ${f(s.concentratedB3Mm,0)} mm`,`Concentrated service load P (kN) on ${f(s.concentratedB2Mm,0)} × ${f(s.concentratedB3Mm,0)} mm`),f(s.concentratedKn),'—',f(F.service.live,1)]]:[])]),
  list([
   L('C-WET: tôn + bê tông ướt + hoạt tải khi đổ bê tông (SDI C-2017 §2.4.A.2.b, pt. 2.4.4).','C-WET: deck + wet concrete + live load during placement (SDI C-2017 §2.4.A.2.b, Eq. 2.4.4).'),
   L('C-BARE: tôn + hoạt tải trên tôn trần (SDI C-2017 §2.4.A.2.b, pt. 2.4.6).','C-BARE: deck + live load on bare deck (SDI C-2017 §2.4.A.2.b, Eq. 2.4.6).'),
   ...(c.point>0?[L('C-POINT: tôn + bê tông ướt + tải tập trung P, không cộng hoạt tải phân bố khi đổ bê tông (SDI C-2017 §2.4.A.2.b, pt. 2.4.5).','C-POINT: deck + wet concrete + concentrated load P, without the uniform live load during placement (SDI C-2017 §2.4.A.2.b, Eq. 2.4.5).')]:[]),
   L('S-D: 1.4D (ASCE 7-16 §2.3.1).','S-D: 1.4D (ASCE 7-16 §2.3.1).'),L('S-DL: tĩnh tải + hoạt tải với hệ số trong bảng (ASCE 7-16 §2.3.1).','S-DL: dead + live with the tabulated factors (ASCE 7-16 §2.3.1).'),
   ...(s.concentratedKn>0?[L('S-P: tĩnh tải + tải tập trung P với hệ số trong bảng, không cộng hoạt tải phân bố (ASCE 7-16 §2.3.1, §4.4). Xem S13 đến S15.','S-P: dead + concentrated load P with the tabulated factors, without the uniform live load (ASCE 7-16 §2.3.1, §4.4). See S13 to S15.')]:[])]),
  c.point>0?para(L('Vị trí P được xét tại mỗi 1/20 chiều dài của từng nhịp, kể cả sát hai mép gối. Ký hiệu C-POINT:P06@L3:0.55 là cách chất tải 6, P đặt tại 0.55L của nhịp 3.','P is placed at every 1/20 of each span, including just beside both supports. C-POINT:P06@L3:0.55 means load pattern 6 with P at 0.55L of span 3.')):null,
  c.point>0?null:para(L('Tải tập trung khi thi công được nhập bằng 0 nên tổ hợp C-POINT không được tính.','The concentrated construction load was entered as zero, so combination C-POINT is not calculated.')),
  checks.warnings.length?list(checks.warnings.map(w=>completeWarning(locale,w))):null)
 const forces=[]
 for(const [stage,name] of [['construction',L('Thi công','Construction')],['service',L('Sử dụng','Service')]]){
  const e=input.envelopes[stage];if(e?.status!=='ENVELOPE_ANALYSIS')continue
  const q=k=>e.governing[k]
  forces.push({type:'h',text:name},table([L('Nội lực','Action'),L('Giá trị','Value'),L('Vị trí','Location'),L('Tổ hợp','Combination')],
   [['M+ (kN·m/m)','Mmax'],['M− (kN·m/m)','Mmin'],['|V| (kN/m)','Vabs']].map(([label,k])=>[label,f(k==='Vabs'?Math.abs(q(k).value):q(k).value),locationText({span:q(k).span,spanName:e.spanNames?.[q(k).span-1],xM:q(k).globalXM},locale),q(k).caseId])),
   {type:'svg',svg:envelopeSvg(e,locale)})
 }
 sec(L('Nội lực','Internal forces'),para(L('Dầm liên tục EI không đổi, tải phân bố đều và một tải tập trung khi thi công. Hoạt tải và bê tông ướt được đặt bất lợi theo từng nhịp. M dương vẽ xuống dưới. Số trên biểu đồ là giá trị bao lớn nhất và nhỏ nhất: M tại gối và tại tiết diện có M dương lớn nhất của mỗi nhịp, V tại mép trái và mép phải mỗi gối.','Continuous beam with constant EI, uniform loads and one concentrated construction load. Live load and wet concrete are patterned span by span. Positive M is drawn downward. The numbers on the diagrams are the largest and smallest envelope values: M at the supports and at the section of the largest positive M of each span, V on the left and right side of each support.')),
  input.shoring?para(L('Khi thi công, tôn là dầm liên tục trên các gối S và hàng chống T, coi là gối cứng. Nhịp L1.2 là đoạn thứ hai của nhịp 1.','In construction the deck is a continuous beam over the supports S and the shore lines T, all rigid. Span L1.2 is the second segment of span 1.')):null,...forces,
  ...(checks.construction.data?.shores?[{type:'h',text:L('Phản lực lên hàng chống','Shore line reactions')},table([L('Hàng chống','Shore line'),'X (m)',L('Ru tính toán (kN/m)','Factored Ru (kN/m)'),L('Do trọng lượng sàn, không hệ số (kN/m)','From slab weight, unfactored (kN/m)'),L('Tổ hợp','Combination')],checks.construction.data.shores.map(s=>[s.name,f(s.xM),f(s.RuKn),f(s.slabKn),s.caseId]))]:[]))
 for(const [stage,title] of [['construction',L('Kiểm tra giai đoạn thi công','Construction stage checks')],['service',L('Kiểm tra giai đoạn sử dụng','Service stage checks')]]){
  const blocks=[]
  if(stage==='construction')blocks.push({type:'h',text:L('Trạng thái giới hạn của tấm tôn','Limit states of the deck sheet')},list([
   [L('Mất ổn định biến dạng (AISI S100 Chương F4)','Distortional buckling (AISI S100 Chapter F4)'),'distortional'],[L('Ép bụng tại gối (AISI S100 §G5)','Web crippling at supports (AISI S100 §G5)'),'webCrippling'],
   [L('Liên kết trượt tôn và bê tông (SDI C-2017 Phụ lục 2, 3)','Deck-to-concrete shear bond (SDI C-2017 Appendices 2, 3)'),'bond']].map(([name,id])=>`${name}: ${sectionNote(locale,id)}`)))
  for(const r of checks[stage].rows){
   blocks.push({type:'check',id:r.id,title:`${r.id}. ${completeCheckLabel(locale,r.id)}`,clause:r.clause,
    where:finite(r.ratio)?[locationText(r,locale),r.caseId].filter(x=>x&&x!=='—').join('; '):'',
    equations:checkEquations(r,input,locale),reason:r.reasonCode?completeReason(locale,r.reasonCode):'',status:r.status,statusText:status(r),ratio:finite(r.ratio)?r.ratio:null,
    notes:r.id==='C4'&&finite(r.ratio)?endBearingNotes(locale,{lengthMm:r.data.bearingFullMm,entered:!r.basis.includes('END_BEARING_HALF')}).map(n=>n.text):[]})
   if(r.id==='C5'||r.id==='C4'&&input.spansM.length===1&&!input.shoring){const d=checks.construction.data?.bearing;if(d)blocks.push({type:'svg',svg:bearingIllustrationSvg(d,locale)})}
  }
  sec(title,...blocks)
 }
 sec(L('Tổng hợp D/C','D/C summary'),table(['',L('Kiểm tra','Check'),L('Nhu cầu','Demand'),L('Khả năng','Capacity'),L('Đơn vị','Unit'),'D/C',L('Kết quả','Result')],
  checks.rows.map(r=>[r.id,completeCheckLabel(locale,r.id),f(r.demand,digits(r)),f(r.capacity),r.unit,finite(r.ratio)?{text:f(r.ratio,3),ratio:r.ratio}:f(r.ratio,3),status(r)])))
 const o=checks.overall,assumed=[...o.conditions.map(x=>completeCondition(locale,x)),...o.basis.map(x=>completeBasis(locale,x))]
 const blocked=checks.rows.filter(r=>['INPUT_REQUIRED','REVIEW_REQUIRED'].includes(r.status))
 const decided=o.decidedBy.length?L(', do ',', from ')+o.decidedBy.join(', '):''
 const lowFactors=checks.warnings.includes('FACTOR_LOW'),removal=checks.rows.find(r=>r.id==='S10'),sf=input.forms?.service??{}
 const detailing=detailingWarnings({profile:input.profile,topCoverMm:sf.topCoverMm,topBarMm:input.spansM.length>1?sf.topBarDiameterMm:0,tempBarMm:sf.tempBarDiameterMm??SERVICE_DEFAULTS.tempBarDiameterMm,tempBarDepthMm:sf.tempBarDepthMm}).map(x=>detailingText(locale,x))
 const failed=checks.rows.filter(r=>r.status==='NG'),noted=checks.rows.filter(r=>r.status==='PROVISION')
 sec(L('Kết luận','Conclusion'),
  para(o.governing?L(`D/C lớn nhất = ${f(o.maxRatio,3)} tại ${o.governing.id} (${completeCheckLabel(locale,o.governing.id)}). Mục này: ${completeStatusLabel(locale,o.governing.status)}. Kết quả chung của bản tính: ${completeStatusLabel(locale,o.status)}${decided}.`,`Maximum D/C = ${f(o.maxRatio,3)} at ${o.governing.id} (${completeCheckLabel(locale,o.governing.id)}). This check: ${completeStatusLabel(locale,o.governing.status)}. Overall result of the calculation: ${completeStatusLabel(locale,o.status)}${decided}.`):completeStatusLabel(locale,o.status)),
  lowFactors?para(L('Kết quả trên dùng hệ số tải do người dùng nhập, có giá trị nhỏ hơn bộ hệ số LRFD của ASCE 7-16 và SDI C-2017. Không dùng làm kết luận đạt theo tiêu chuẩn.','The result uses entered load factors, at least one of which is below the LRFD factors of ASCE 7-16 and SDI C-2017. It is not a conclusion of compliance with the standards.')):null,
  removal?para(finite(removal.ratio)?L(`Khi tháo cột chống (S10): ${completeStatusLabel(locale,removal.status)}, D/C = ${f(removal.ratio,3)}. `,`At shore removal (S10): ${completeStatusLabel(locale,removal.status)}, D/C = ${f(removal.ratio,3)}. `)+(removal.reasonCode?completeReason(locale,removal.reasonCode):''):L('Khi tháo cột chống (S10): chưa kết luận được. ','At shore removal (S10): not concluded. ')+completeReason(locale,removal.reasonCode)):null,
  ...(detailing.length?[para(L('Cảnh báo cấu tạo:','Detailing warnings:')),list(detailing)]:[]),
  ...(failed.length?[para(L('Kiểm tra không đạt:','Checks not satisfied:')),list(failed.map(r=>`${r.id} (${completeCheckLabel(locale,r.id)}), D/C = ${f(r.ratio,3)}${['NOT_TENSION_CONTROLLED_NG','STUD_NO_ROOM'].includes(r.reasonCode)?'. '+completeReason(locale,r.reasonCode):''}`))]:[]),
  ...(noted.length?[para(L('Mục đủ cường độ nhưng chưa đúng quy chuẩn, cần điều chỉnh:','Checks with sufficient strength that do not meet a code provision and need a change:')),list(noted.map(r=>`${r.id} (${completeCheckLabel(locale,r.id)}), D/C = ${f(r.ratio,3)}. ${completeReason(locale,r.reasonCode)}`))]:[]),
  blocked.length?para(L('Kiểm tra chưa đủ điều kiện kết luận:','Checks that cannot be concluded yet:')):null,blocked.length?list(blocked.map(r=>`${r.id}: ${completeReason(locale,r.reasonCode)}`)):null,
  assumed.length?para(L('Giả thiết tính toán:','Design assumptions:')):null,assumed.length?list(assumed):null,
  para(L('Kết luận chỉ áp dụng cho phạm vi ở mục 1.','The conclusion applies only to the scope in section 1.')))
 return {locale,title:L('Thuyết minh tính toán sàn deck liên hợp','Composite deck-slab calculation report'),
  meta:[[L('Dự án','Project'),meta.project],[L('Hạng mục','Item'),meta.item],[L('Người tính','Prepared by'),meta.designer],[L('Người kiểm tra','Checked by'),meta.checker],[L('Ngày','Date'),meta.date]].map(([k,x])=>[k,String(x??'').trim()||'—']),
  verdict:{status:o.status,text:completeStatusLabel(locale,o.status)+(o.decidedBy.length?` (${o.decidedBy.join(', ')})`:''),governing:o.governing?.id,ratio:f(o.maxRatio,3),value:finite(o.maxRatio)?o.maxRatio:null},sections}
}
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const CSS=`@page{size:A4;margin:18mm 16mm}*{box-sizing:border-box}body{font:11pt/1.5 "Times New Roman",Cambria,serif;color:#111;max-width:180mm;margin:0 auto;padding:8mm 0;background:#fff}
h1{font-size:18pt;line-height:1.25;margin:0 0 5mm;text-align:center}h2{font-size:13.5pt;margin:7mm 0 2.5mm;border-bottom:1px solid #333;padding-bottom:1mm;break-after:avoid}h3{font-size:11.5pt;margin:4mm 0 1mm;break-after:avoid}
p{margin:1.5mm 0}ul{margin:1mm 0 2mm;padding-left:6mm}table{width:100%;border-collapse:collapse;margin:2mm 0 3mm;font-size:10pt}th,td{border:1px solid #888;padding:1.2mm 2mm;text-align:left;vertical-align:top}th{background:#eef1f4}tr{break-inside:avoid}thead{display:table-header-group}
table.n td:not(:first-child){font-variant-numeric:tabular-nums}.meta td:first-child{width:32%;font-weight:bold}.verdict{border:1.5px solid #333;padding:2.5mm 4mm;margin:4mm 0;font-weight:bold}
.check{margin:0 0 4mm;break-inside:avoid}.clause{font-size:9.5pt;color:#444}.eq{margin:1.2mm 0 1.2mm 5mm;overflow-x:auto}.eq math{font-size:11pt;width:fit-content;margin:0}.note{display:block;font-size:9.5pt;color:#444}
.notes{border-left:3px solid #8a5a00;padding:1mm 0 1mm 4mm;margin:2mm 0;font-size:10pt}.result{font-weight:bold}.NG{color:#a31515}.OK{color:#1c5e2e}.PROVISION,.OK_LOW_FACTORS{color:#8a5a00}svg{display:block;width:100%;height:auto;margin:2mm 0;break-inside:avoid}svg text{font:12px Arial,sans-serif;fill:#222}.ratio{display:inline-flex;align-items:center;gap:.45em;white-space:nowrap;vertical-align:middle}.ratio svg{display:inline-block;flex:none;width:1.7em;height:1.7em;margin:0}.ratio.over{color:#b3261e}@media print{body{padding:0;max-width:none}.eq{overflow:visible}}
@media screen and (max-width:760px){body{padding:4mm}}`
/** renderMath(tex) must return trusted HTML/MathML (KaTeX in the app). */
const sub=s=>s.replace(/\b([A-Za-z])_([A-Za-z]+)/g,'$1<sub>$2</sub>')
/** The ring of RatioRing.vue as text. SVG strokes keep their colour in print. */
const ring=(ratio,text)=>{
 const {over,percent}=ringOf(ratio)
 return `<span class="ratio${over?' over':''}"><strong>${esc(text)}</strong><svg viewBox="0 0 36 36" aria-hidden="true" data-ring="${percent}"><circle cx="18" cy="18" r="15" fill="none" stroke="#dfe7ee" stroke-width="5.5"/>${percent?`<circle cx="18" cy="18" r="15" fill="none" stroke="${over?'#d62b3f':'#2a7ac0'}" stroke-width="5.5" pathLength="100"${percent<100?` stroke-dasharray="${percent} 100"`:''} transform="rotate(-90 18 18)"/>`:''}</svg></span>`
}
export function deckReportHtml(doc,renderMath){
 const block=b=>{
  if(b.type==='p')return `<p>${esc(b.text)}</p>`
  if(b.type==='h')return `<h3>${esc(b.text)}</h3>`
  if(b.type==='list')return `<ul>${b.items.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`
  if(b.type==='svg')return b.svg
  if(b.type==='table')return `<table class="${b.numeric?'n':''}"><thead><tr>${b.head.map(x=>`<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r=>`<tr>${r.map(x=>`<td>${x?.text?ring(x.ratio,x.text):esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
  return `<div class="check"><h3>${esc(b.title)}</h3><div class="clause">${esc(b.clause)}${b.where?' · '+esc(b.where):''}</div>`+
   b.equations.map(e=>`<div class="eq">${renderMath(e.tex)}${e.note?`<span class="note">${sub(esc(e.note))}</span>`:''}</div>`).join('')+
   (b.reason?`<p>${esc(b.reason)}</p>`:'')+`<p class="result ${esc(b.status)}">${esc(b.statusText)}${b.ratio===null?'':` · D/C = ${ring(b.ratio,f(b.ratio,3))}`}</p>`+
   (b.notes?.length?`<div class="notes"><strong>${doc.locale==='vi'?'Lưu ý về chiều dài tựa tại gối biên':'Notes on the bearing length at end supports'}</strong><ul>${b.notes.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:'')+'</div>'
 }
 return `<!DOCTYPE html><html lang="${doc.locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(doc.title)}</title><style>${CSS}</style></head><body><h1>${esc(doc.title)}</h1>`+
  `<table class="meta"><tbody>${doc.meta.map(([k,v])=>`<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table>`+
  `<div class="verdict ${esc(doc.verdict.status)}">${esc(doc.verdict.text)} · D/C max = ${doc.verdict.value===null?esc(doc.verdict.ratio):ring(doc.verdict.value,doc.verdict.ratio)}${doc.verdict.governing?` (${esc(doc.verdict.governing)})`:''}</div>`+
  doc.sections.map(s=>`<section><h2>${esc(s.title)}</h2>${s.blocks.map(block).join('')}</section>`).join('')+'</body></html>'
}
