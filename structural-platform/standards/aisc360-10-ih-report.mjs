/**
 * GeekCalculus · AISC 360-10 Member Design technical report.
 * Pure renderer: NO resistance equations are recalculated here.
 * Source: the SAME calculateIH36010 output consumed by the web UI / SAP adapter.
 * HTML is self-contained; Chromium/Edge Print -> Save as PDF (A4).
 * Information architecture inspired by Bentley RAM individual Member Code Check
 * and Tekla Tedds worked calculation sheets; no vendor copyrighted template used.
 */
import { FORMULAS, REFERENCE } from './aisc360-10-verified-hi.mjs';

const numbers = x => typeof x==='number'&&Number.isFinite(x);
const h = x => String(x??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const f = (x,d=2) => numbers(x) ? new Intl.NumberFormat('en-US',{maximumFractionDigits:d,minimumFractionDigits:0}).format(x) : '—';
const pairs=(obj,keys)=>keys.map(([label,key,unit])=>({label,value:obj?.[key],unit}));
const labelMap={
 compression:'Axial compression',tension:'Axial tension',major_flexure:'Major-axis bending',
 minor_flexure:'Minor-axis bending',shear_web:'Web shear',shear_flange:'Weak-axis shear',
 interaction:'Axial–biaxial interaction',stiffeners:'Transverse stiffeners',
 tension_field_action:'Tension-field action',proportion_limits:'Web proportions',
 flange_hole_interaction:'Flange-hole interaction',net_section:'Net-section area',
 flange_holes:'Flange holes',analysis:'Analysis basis',load_basis:'Load basis',
};
const translations={
 en:{
 report:'STRUCTURAL STEEL MEMBER DESIGN',summary:'Calculation Summary',detail:'Detailed Calculations',
 project:'Project',job:'Job no.',member:'Member / mark',rev:'Revision',prepared:'Prepared by',
 checked:'Checked by',code:'Design standard',method:'Method',source:'Material origin',
 exported:'Generated',basis:'Basis and verification',scope:'Review scope',
 sections:'SECTION & MATERIAL',geometry:'GEOMETRY & CLASSIFICATION',
 actions:'DESIGN ACTIONS',checks:'LIMIT STATE SUMMARY',limit:'Limit state',
 demand:'Demand',nominal:'Nominal',available:'Available',ratio:'D/C',result:'Result',
 clause:'Clause',inputs:'Input parameters',formula:'Specification equations',
 trace:'Substitution / intermediate results',review:'ENGINEERING REVIEW REQUIRED',
 warnings:'OUTSTANDING REVIEW ITEMS',noIssues:'No declared review blockers',
 notApproval:'This is a member resistance calculation reference. It does NOT validate the full structural model, combinations, bracing, connections, fatigue, concentrated-force effects, or construction approval.',
 cert:'The report reflects the supplied analysis forces and current code output; engineer verification is required before design use.',
 footer:'GeekCalculus · Calculation reference · Not an engineering approval',
 print:'Print / Save as PDF',close:'Close',
 },
 vi:{
 report:'THUYẾT MINH KIỂM TRA CẤU KIỆN THÉP',summary:'Tổng hợp kết quả',detail:'Thuyết minh tính toán chi tiết',
 project:'Công trình',job:'Mã hồ sơ',member:'Cấu kiện / ký hiệu',rev:'Lần sửa',prepared:'Người tính',
 checked:'Người kiểm',code:'Tiêu chuẩn thiết kế',method:'Phương pháp',source:'Nguồn vật liệu',
 exported:'Ngày xuất',basis:'Cơ sở và tình trạng thẩm tra',scope:'Phạm vi kiểm tra',
 sections:'TIẾT DIỆN & VẬT LIỆU',geometry:'HÌNH HỌC & PHÂN LOẠI',
 actions:'NỘI LỰC TÍNH TOÁN',checks:'TỔNG HỢP TRẠNG THÁI GIỚI HẠN',limit:'Kiểm tra',
 demand:'Nội lực',nominal:'Sức kháng danh định',available:'Sức kháng thiết kế',ratio:'D/C',
 result:'Kết quả',clause:'Điều khoản',inputs:'Thông số đầu vào',
 formula:'Công thức tiêu chuẩn',trace:'Thông số trung gian / kết quả thay số',
 review:'CẦN THẨM TRA KỸ THUẬT',warnings:'NỘI DUNG CHƯA XÁC MINH',
 noIssues:'Không có cảnh báo khai báo',notApproval:'Báo cáo chỉ kiểm tra sức kháng cấu kiện theo nội lực được cung cấp. CHƯA xác minh mô hình tổng thể, tổ hợp tải, hệ giằng, liên kết, mỏi, tải tập trung và điều kiện nghiệm thu thiết kế.',
 cert:'Kết quả phụ thuộc vào dữ liệu đầu vào và phiên bản engine hiện tại. Kỹ sư chịu trách nhiệm thẩm tra trước khi sử dụng thiết kế.',
 footer:'GeekCalculus · Bản tính tham khảo · Chưa được phê duyệt thiết kế',
 print:'In / Lưu PDF',close:'Đóng',
 },
};
const demandMap=(key,forces)=>{
 const n=forces?.axial_kN,mx=forces?.moment_x_kNm,my=forces?.moment_y_kNm,
 vx=forces?.shear_x_kN,vy=forces?.shear_y_kN;
 switch(key){
 case 'compression':return numbers(n)?Math.max(0,-n):null;
 case 'tension':return numbers(n)?Math.max(0,n):null;
 case 'major_flexure':return numbers(mx)?Math.abs(mx):null;
 case 'minor_flexure':return numbers(my)?Math.abs(my):null;
 case 'shear_web':return numbers(vy)?Math.abs(vy):null;
 case 'shear_flange':return numbers(vx)?Math.abs(vx):null;
 case 'interaction':return null;
 default:return null;
 }
};
const numberWithUnit=(value,unit)=>numbers(value)?f(value,3)+(unit?' '+h(unit):''):'—';
const traceStr=(v)=>v===null?'—':typeof v==='boolean'?(v?'true':'false'):
 numbers(v)?f(v,4):typeof v==='string'?v:Array.isArray(v)?v.map(traceStr).slice(0,8).join(', '):
 typeof v==='object'?'[details]':String(v);
function traceItems(trace,depth=0,prefix=''){
 if(!trace||typeof trace!=='object')return [];
 const rows=[];
 for(const [k,v] of Object.entries(trace)){
  if(rows.length>=80)break;
  if(v&&typeof v==='object'&&!Array.isArray(v)&&depth<2)rows.push(...traceItems(v,depth+1,prefix+k+'.'));
  else rows.push({key:prefix+k,value:traceStr(v)});
 }
 return rows.slice(0,80);
}
function formulaList(entry){
 const source=String(entry?.clause??'');
 const keys=[...source.matchAll(/\b[A-H]\d+(?:[.-]\d+)?[a-z]?\b/g)].map(m=>m[0].replace('.','-'));
 return [...new Set(keys)].filter(id=>FORMULAS[id]).slice(0,9).map(id=>({id,
  equation:FORMULAS[id].expression,source:FORMULAS[id].source}));
}
function statusFor(key,row,forces){
 if(!row||row.status==='INPUT_REQUIRED'||row.status==='REVIEW_REQUIRED'||row.status==='FAIL')return row?.status??'INPUT_REQUIRED';
 if(row.status==='NOT_APPLICABLE')return 'N/A';
 if(row.status!=='CALCULATED')return row.status;
 const demand=demandMap(key,forces);
 if(numbers(demand)&&demand===0&&key!=='interaction')return 'N/A';
 const dc=key==='interaction'?row.nominal:
  row.unit==='ratio'?row.nominal:
  numbers(row.available)&&row.available>0&&numbers(demand)?demand/row.available:null;
 return numbers(dc)?dc>1?'FAIL':'PASS':'CALCULATED';
}
function utilization(key,row,forces){
 if(!row||row.status!=='CALCULATED')return null;
 const demand=demandMap(key,forces);
 if(key==='interaction')return numbers(row.nominal)?row.nominal:null;
 if(row.unit==='ratio')return numbers(row.nominal)?row.nominal:null;
 return numbers(demand)&&demand>0&&numbers(row.available)&&row.available>0?demand/row.available:null;
}
function table(rows,headers,cls=''){
 return '<table class="'+h(cls)+'"><thead><tr>'+headers.map(t=>'<th>'+h(t)+'</th>').join('')+
 '</tr></thead><tbody>'+rows.join('')+'</tbody></table>';
}
function tr(cells,style=''){
 return '<tr'+(style?' class="'+h(style)+'"':'')+'>'+cells.map(c=>'<td>'+h(c)+'</td>').join('')+'</tr>';
}
function labelRow(fields,cols=2){
 let html='<div class="kv-grid">';
 for(const r of fields)html+='<div class="kv"><span>'+h(r.label)+'</span><strong>'+h(
   numbers(r.value)?f(r.value,3):r.value)+(r.unit?' '+h(r.unit):'')+'</strong></div>';
 return html+'</div>';
}
function sectionDiagram(input){
 const s=input.section??{},d=f(s.h_mm),b=f(s.bf_mm),tw=f(s.tw_mm),tf=f(s.tf_mm);
 return '<svg class="section-diagram" viewBox="0 0 200 192" role="img" aria-label="Symmetric I section">'+
 '<path d="M48 30 H150 V43 H108 V149 H150 V162 H48 V149 H90 V43 H48 Z" fill="#d9e8ef" stroke="#285a77" stroke-width="1.6"/>'+
 '<path d="M99 21 V174" stroke="#9db3c2" stroke-dasharray="3 4"/>'+
 '<path d="M26 30 V162 M20 30 H32 M20 162 H32 M48 176 H150 M48 170 V182 M150 170 V182" stroke="#66839a" stroke-width="1.25" fill="none"/>'+
 '<text x="19" y="99" text-anchor="middle" transform="rotate(-90 19 99)" font-size="9">h='+h(d)+'</text>'+
 '<text x="99" y="188" text-anchor="middle" font-size="9">bf='+h(b)+'</text>'+
 '<text x="151" y="53" font-size="8">tf='+h(tf)+'</text>'+
 '<text x="111" y="93" font-size="8">tw='+h(tw)+'</text></svg>';
}
export function reportModel({input,result,canonical,meta={}}={}){
 if(!input||!result||result.edition!=='AISC360-10'||!result.limit_states||
   !result.member_compliance||!canonical)
  throw new TypeError('A current AISC360-10 calculation result and canonical Section Properties are required.');
 const statuses=Object.entries(result.limit_states)
  .filter(([key])=>!['load_basis','analysis'].includes(key))
  .map(([key,row])=>({key,row,label:labelMap[key]||key,
    demand:demandMap(key,input.forces),utilization:utilization(key,row,input.forces),
    status:statusFor(key,row,input.forces)}));
 const blockers=(result.member_compliance.blockers??[]).filter(x=>x?.reason).map(x=>({key:x.key,reason:x.reason}));
 const warnings=(result.warnings??[]).filter(x=>x&&typeof x==='object').map(x=>({code:x.code??'',message:x.message??x.reason??''}));
 const provenance=input.material_reference??{};
 const numericStatus=result.member_compliance.status||result.overall_status||'REVIEW_REQUIRED';
 const materialUnverified=provenance.source_kind==='GIT_REFERENCE'||provenance.review_required===true||
  !provenance.material_id||!provenance.checksum;
 const disposition=numericStatus==='FAIL'?'FAIL':materialUnverified?'REVIEW_REQUIRED':
  numericStatus==='PASS'?'REVIEW_REQUIRED':numericStatus;
 return {statuses,blockers,warnings,numericStatus,materialUnverified,
  overall:disposition,
  project:meta.project??'',member:meta.member??'',method:result.mode,
  source:input.material_reference?.source_kind??'MANUAL',
  governing:Number.isFinite(result.member_compliance.utilization)?result.member_compliance.utilization:null,
 };
}
function css(){
return `<style>
:root{font-family:Arial,'Segoe UI',sans-serif;color:#20354a;font-size:12px}
*{box-sizing:border-box}body{background:#edf1f4;margin:0;line-height:1.4}
.print-tools{position:sticky;top:0;z-index:5;padding:11px 20px;text-align:right;background:#172f48;display:flex;gap:8px;justify-content:flex-end}
.print-tools button{font:600 13px Arial;background:#fff;border:1px solid #dbe7ef;padding:9px 15px;border-radius:5px;cursor:pointer}
.report{width:210mm;min-height:297mm;margin:16px auto;background:#fff;padding:18mm 16mm 22mm;box-shadow:0 3px 28px #192d4226}
.r-head{display:flex;align-items:center;justify-content:space-between;padding-bottom:15px;border-bottom:3px solid #183e5e}
.logo{font-size:22px;font-weight:800;letter-spacing:-.6px;color:#173d5a}.logo b{color:#00838d}
.micro{font-size:9px;letter-spacing:1.9px;color:#678296;font-weight:700;text-transform:uppercase}
.title{font-size:21px;font-weight:800;margin:18px 0 4px;color:#143550;letter-spacing:-.3px}
.subtitle{font-size:11px;color:#647b8f;margin-bottom:17px}
.header-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;margin:14px 0}
.header-grid>div{border-top:1px solid #dbe4ea;padding-top:6px;min-width:0}
.header-grid span,.kv span{display:block;color:#7890a0;font-size:9px;letter-spacing:.2px}
.header-grid strong,.kv strong{display:block;font-weight:700;font-size:11px;overflow-wrap:anywhere;margin-top:3px}
.label{margin:19px 0 9px;padding-bottom:6px;border-bottom:1px solid #cad7e0;color:#173d5c;font-size:12px;letter-spacing:.7px;font-weight:800}
.label small{color:#6d8696;font-weight:500;letter-spacing:0}
.grid2{display:grid;grid-template-columns:1.4fr 1fr;gap:16px}
.kv-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.kv{border-bottom:1px solid #e7edf1;padding:4px 0 7px;min-width:0}
.illustration{border:1px solid #e1e8ee;background:#f8fbfd;text-align:center;padding:6px 3px}
.section-diagram{max-width:175px;width:100%;height:165px}
table{width:100%;border-collapse:collapse;font-size:10.6px;table-layout:fixed}
th{background:#eff4f7;color:#34536b;text-align:left;padding:7px 6px;font-size:9.5px;letter-spacing:.15px;border-bottom:1px solid #bfcfdc}
td{padding:7px 6px;border-bottom:1px solid #e3eaf0;vertical-align:top;overflow-wrap:anywhere}
tr:nth-child(even){background:#fbfcfd}
th.num,td.num{text-align:right;font-variant-numeric:tabular-nums}
.state{display:inline-block;font-weight:800;font-size:9px;letter-spacing:.3px}
.state.fail{color:#a42c2c}.state.pass{color:#14765e}.state.review{color:#9c6a10}.state.na{color:#6b8597}
.statusbar{display:flex;justify-content:space-between;align-items:center;border:1px solid #cbd9e3;padding:10px 12px;background:#f5f9fb;margin:8px 0 14px;gap:12px}
.big{font-size:22px;font-weight:800;color:#174f64;font-variant-numeric:tabular-nums}
.flag{font-size:11px;font-weight:800;color:#925a12;text-transform:uppercase}.flag.fail{color:#ad3333}
.notice{border-left:3px solid #bc8736;padding:8px 11px;background:#fffaf1;font-size:10px;color:#775b33;margin:10px 0}
.issues{padding:0 0 0 17px;margin:8px 0;font-size:10px;color:#694b24}
.issues li{margin:5px 0}.signoff{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-top:27px}
.signoff div{border-top:1px solid #abc1d0;padding-top:8px;font-size:10px;color:#647e90;min-height:36px}
.details-start{break-before:page;page-break-before:always}
.calc-card{border:1px solid #dce5ec;border-radius:4px;padding:11px 12px;margin:10px 0;break-inside:avoid-page}
.calc-head{display:flex;justify-content:space-between;align-items:start;gap:14px}
.calc-head strong{font-size:12px;color:#1e4561}.calc-head small{font-size:9px;color:#7890a1;display:block}
.formula{margin:7px 0;padding:7px 9px;background:#f2f6f8;border-left:2px solid #2c7e8b;font-family:Consolas,'Courier New',monospace;font-size:10px;overflow-wrap:anywhere}
.formula small{display:block;font-family:Arial,sans-serif;color:#57768a;font-size:9px;margin:0 0 3px}
.trace-table{margin-top:6px}.trace-table td:first-child{width:56%;color:#587287}.trace-table td{padding:4px 6px;font-size:9px}
.end-note{font-size:9px;color:#647c8f;border-top:1px solid #d5e0e6;margin-top:15px;padding-top:8px}
footer{font-size:9px;color:#7892a6;text-align:center;margin-top:25px}
@page{size:A4;margin:14mm 12mm}
@media print{
 body{background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
 .print-tools{display:none!important}
 .report{width:auto;min-height:0;margin:0;padding:0;box-shadow:none}
 .statusbar,.notice,.calc-card,.illustration{break-inside:avoid}
 thead{display:table-header-group}tr{break-inside:avoid}
 footer{position:fixed;bottom:-7mm;left:0;right:0}
}
</style>`;
}
export function renderIHMemberReport({input,result,canonical,meta={},mode='summary',locale='en',generatedAt=new Date().toISOString(),sapSource=null}={}){
 const model=reportModel({input,result,canonical,meta});
 if(!['summary','detailed'].includes(mode))throw new RangeError('Report mode must be summary or detailed');
 if(!['vi','en'].includes(locale))throw new RangeError('Report language must be vi or en');
 const t=translations[locale],section=input.section??{},mat=input.material??{},member=input.member??{},forces=input.forces??{};
 const material=input.material_reference??{};
 const geometryRows=pairs(section,[['h','h_mm','mm'],['bf','bf_mm','mm'],['tw','tw_mm','mm'],['tf','tf_mm','mm']]);
 const materialRows=pairs({...mat,g_mpa:member.g_mpa},[['Fy','fy_mpa','MPa'],['Fu','fu_mpa','MPa'],['E','e_mpa','MPa'],['G','g_mpa','MPa']]);
 const properties=pairs(canonical,[['A','area_mm2','mm²'],['Ix','ix_mm4','mm⁴'],['Iy','iy_mm4','mm⁴'],['Sx','sx_mm3','mm³'],['Sy','sy_mm3','mm³'],['Zx','zx_mm3','mm³'],['Zy','zy_mm3','mm³'],['rx','rx_mm','mm'],['ry','ry_mm','mm'],['J','torsion_constant_j_mm4','mm⁴'],['Cw','warping_constant_cw_mm6','mm⁶']]);
 const lengths=pairs(member,[['Kx','kx',''],['Ky','ky',''],['Kz','kz',''],['Lx','lx_mm','mm'],['Ly','ly_mm','mm'],['Lz','lz_mm','mm'],['Lb','lb_mm','mm']]);
 const classification=result.classification??{};
 const classificationRows=[
  {label:'B4.1a · Axial flange',value:classification.axialFlange??'—'},
  {label:'B4.1a · Axial web',value:classification.axialWeb??'—'},
  {label:'B4.1b · Flexural flange',value:classification.flexureFlange??'—'},
  {label:'B4.1b · Flexural web',value:classification.flexureWeb??'—'},
  {label:'Major-axis chapter',value:classification.flexureChapter??'—'},
  {label:'λf',value:classification.lf},{label:'λw',value:classification.lw},{label:'kc',value:classification.kc},
 ];
 const actionRows=pairs(forces,[['N (+tension)','axial_kN','kN'],['Mx','moment_x_kNm','kN·m'],['My','moment_y_kNm','kN·m'],['Vx','shear_x_kN','kN'],['Vy','shear_y_kN','kN'],['T','torsion_kNm','kN·m']]);
 const summaryKeys=['compression','tension','major_flexure','minor_flexure','shear_web','shear_flange','interaction','stiffeners','tension_field_action','proportion_limits','flange_hole_interaction'];
 const summary=model.statuses.filter(x=>summaryKeys.includes(x.key));
 const statusClass=x=>x==='FAIL'?'fail':x==='PASS'?'pass':x==='N/A'?'na':'review';
 const ratioValue=x=>numbers(x.utilization)?f(x.utilization,3):'—';
 const rowStatus=x=>'<span class="state '+statusClass(x.status)+'">'+h(x.status)+'</span>';
 const rows=summary.map(x=>'<tr><td><b>'+h(x.label)+'</b><br><small>'+h(x.row.clause??'')+'</small></td>'+
 '<td class="num">'+(numbers(x.demand)&&x.key!=='interaction'?f(x.demand,2):'—')+'</td>'+
 '<td class="num">'+f(x.row.nominal,2)+'</td><td class="num">'+f(x.row.available,2)+'</td>'+
 '<td class="num">'+ratioValue(x)+'</td><td>'+rowStatus(x)+'</td></tr>');
 const warnings=[...model.blockers.map(x=>(x.key??'Review')+': '+x.reason),...model.warnings.map(x=>(x.code??'Warning')+': '+x.message)];
 if(material.review_required===true||material.source_kind==='GIT_REFERENCE')
  warnings.push(locale==='vi'?'Mác thép tham chiếu Git/DB chưa được kiểm chứng bằng chứng chỉ vật liệu.':'Git/DB reference material has not been verified against a mill certificate.');
 const warningBlock='<div class="label">'+h(t.warnings)+'</div>'+
  (warnings.length?'<ul class="issues">'+warnings.map(x=>'<li>'+h(x)+'</li>').join('')+'</ul>':'<p>'+h(t.noIssues)+'</p>');
 const metaRows=[
 [t.project,meta.project||'—'],[t.job,meta.jobNo||'—'],[t.member,meta.member||'—'],[t.rev,meta.revision||'—'],
 [t.prepared,meta.preparedBy||'—'],[t.checked,meta.checkedBy||'—'],
 [t.method,model.method],[t.exported,generatedAt],
 ];
 const sourceRows=[{label:t.source,value:material.code?material.code+' ('+(material.source_kind??'')+')':'MANUAL / UNVERIFIED'},
  {label:'AISC edition',value:REFERENCE},{label:t.scope,value:result.member_compliance.scope??result.assessment_scope??'—'},
  {label:'Cb · F1-1',value:numbers(result.limit_states.major_flexure?.trace?.cb)
   ? f(result.limit_states.major_flexure.trace.cb,3)+' · '+(result.limit_states.major_flexure.trace.cb_source??'verified source')
   : input.moment_diagram?.mode==='CONSERVATIVE'?'1.0 · conservative':'NOT CONFIRMED'}];
 const main='<article class="report">'+
  '<div class="r-head"><div class="logo">Geek<b>Calculus</b><div class="micro">STRUCTURAL ENGINEERING</div></div><div class="micro">MEMBER CHECK · '+h(model.method)+'</div></div>'+
  '<div class="title">'+h(t.report)+'</div><div class="subtitle">'+h(t.code)+': '+h(REFERENCE)+' · '+h(t.member)+': '+h(meta.member||'I/H Doubly Symmetric')+'</div>'+
  '<div class="header-grid">'+metaRows.map(([label,val])=>'<div><span>'+h(label)+'</span><strong>'+h(val)+'</strong></div>').join('')+'</div>'+
  '<div class="label">01 · '+h(t.summary)+'</div>'+
  '<div class="statusbar"><div><div class="micro">'+h(t.result)+' · '+h(t.scope)+'</div><div class="flag '+(model.overall==='FAIL'?'fail':'')+'">'+h(model.overall)+'</div><div class="micro">Member strength (numerical): '+h(model.numericStatus)+'</div></div>'+
  '<div style="text-align:right"><div class="micro">Maximum reported D/C</div><div class="big">'+f(model.governing,3)+'</div></div></div>'+
  '<div class="notice"><b>'+h(t.review)+'</b><br>'+h(t.notApproval)+'</div>'+
  '<div class="grid2"><div><div class="label">02 · '+h(t.sections)+'</div>'+labelRow(materialRows)+
  '<div class="label">'+h(t.geometry)+'</div>'+labelRow(geometryRows)+
  '<div style="font-size:9px;color:#72889a;margin-top:5px">Section sketch is schematic, not to scale.</div>'+
  '</div><div class="illustration">'+sectionDiagram(input)+'</div></div>'+
  '<div class="label">03 · '+h(t.actions)+'</div>'+labelRow(actionRows)+
  '<div class="label">04 · '+h(t.checks)+'</div>'+
  table(rows,[t.limit,t.demand,t.nominal,t.available,t.ratio,t.result],'summary-table')+
  '<div class="label">05 · '+h(t.basis)+'</div>'+labelRow(sourceRows)+warningBlock+
  '<div class="signoff"><div>'+h(t.prepared)+'<br>'+h(meta.preparedBy||'—')+'</div><div>'+h(t.checked)+'<br>'+h(meta.checkedBy||'—')+'</div><div>'+h(t.rev)+'<br>'+h(meta.revision||'—')+'</div></div>';
 let appendix='';
 if(mode==='detailed'){
  const order=['compression','tension','major_flexure','minor_flexure','shear_web','shear_flange','stiffeners','tension_field_action','proportion_limits','interaction','net_section','flange_holes','flange_hole_interaction','analysis','load_basis'];
  const indexed=new Map(model.statuses.map(x=>[x.key,x]));
  const detail=model.statuses.filter(x=>!indexed.has(x.key)||!order.includes(x.key));
  const list=[...order.map(x=>indexed.get(x)).filter(Boolean),...detail];
  appendix='<section class="details-start"><div class="label">06 · '+h(t.detail)+'</div>'+
  '<div class="notice">'+h(t.cert)+'</div>'+
  '<div class="label">'+h(t.inputs)+'</div>'+labelRow(lengths)+
  '<div class="label">SECTION PROPERTIES · CANONICAL</div>'+labelRow(properties)+
  '<div class="label">B4.1 · SECTION SLENDERNESS / CLASSIFICATION</div>'+labelRow(classificationRows)+
  '<div class="label">CODE LIMIT STATES · '+h(REFERENCE)+'</div>'+
  list.map((x,i)=>{
   const expressions=formulaList(x.row);
   const trace=traceItems(x.row.trace);
   const sourced=x.row.source?.printed_pages??x.row.source?.physical_pages??[];
   return '<div class="calc-card"><div class="calc-head"><div><strong>'+h(String(i+1).padStart(2,'0'))+' · '+h(x.label)+
    '</strong><small>'+h(x.row.clause??'')+(sourced.length?' · '+h(sourced.join(', ')):'')+'</small></div>'+rowStatus(x)+'</div>'+
    '<div class="kv-grid" style="margin:9px 0">'+[
      {label:t.demand,value:numbers(x.demand)?f(x.demand,3):'—',unit:''},
      {label:t.nominal,value:f(x.row.nominal,3),unit:x.row.unit??''},
      {label:t.available,value:f(x.row.available,3),unit:x.row.unit??''},
      {label:t.ratio,value:ratioValue(x),unit:''},
    ].map(z=>'<div class="kv"><span>'+h(z.label)+'</span><strong>'+h(z.value)+' '+h(z.unit)+'</strong></div>').join('')+'</div>'+
    (expressions.length?'<div class="micro">'+h(t.formula)+'</div>'+expressions.map(e=>'<div class="formula"><small>'+h(e.id)+'</small>'+h(e.equation)+'</div>').join(''):'<div class="formula">No verified formula mapping for this state; see declared clause.</div>')+
    (trace.length?'<div class="micro">'+h(t.trace)+'</div>'+table(trace.map(z=>tr([z.key,z.value])),['Parameter','Value'],'trace-table'):'')+
    (x.row.reason?'<div class="notice">'+h(x.row.reason)+'</div>':'')+'</div>';
  }).join('')+'</section>';
 }
 const end='<div class="end-note">'+h(t.cert)+'<br>Inputs, code formula IDs and source-status metadata are snapshots of one calculation. No re-analysis was performed while generating this report.'+
  (sapSource?'<br>SAP source (unverified): '+h(JSON.stringify(sapSource).slice(0,500)):'')+'</div>'+
  '<footer>'+h(t.footer)+'</footer></article>';
 const controls='<div class="print-tools"><button type="button" onclick="window.print()">'+h(t.print)+'</button><button type="button" onclick="window.close()">'+h(t.close)+'</button></div>';
 return '<!doctype html><html lang="'+locale+'"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
 '<title>'+h(meta.project||'GeekCalculus')+' · '+h(meta.member||'I/H')+' · '+h(REFERENCE)+'</title>'+
 css()+'</head><body>'+controls+main+appendix+end+'</body></html>';
}
