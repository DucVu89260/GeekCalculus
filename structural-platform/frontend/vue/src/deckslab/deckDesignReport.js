/**
 * UI/report adapter only. No change to beam stiffness, stage load patterns,
 * LRFD factors or section-resistance algorithms.
 * For each span use local x=0, L/2, L (left/right shear are independent sides).
 * Never combine unrelated M/V envelope maxima or use local-only capacity as PASS.
 */
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const positive=x=>finite(x)&&x>0;
export const DECK_CHECKS=Object.freeze({
 construction:[
  ['C01','FLEXURE_M_PLUS'],['C02','FLEXURE_M_MINUS'],['C03','SHEAR'],
  ['C04','WEB_END'],['C05','WEB_INTERIOR'],['C06','BENDING_SHEAR'],
  ['C07','BENDING_WEB'],['C08','LOCAL_GLOBAL_DISTORTIONAL'],
  ['C09','DEFLECTION'],['C10','PONDING'],['C11','SUPPORT_FASTENING']],
 service:[
  ['S01','FLEXURE_M_PLUS'],['S02','SHEAR_BOND'],['S03','FLEXURE_M_MINUS'],
  ['S04','ONE_WAY_SHEAR'],['S05','PUNCHING'],['S06','LIVE_DEFLECTION'],
  ['S07','TOTAL_DEFLECTION'],['S08','LONG_TERM_DEFLECTION'],
  ['S09','MIN_REBAR'],['S10','SPACING_COVER'],['S11','DEVELOPMENT'],
  ['S12','TOPPING'],['S13','PROFILE_QUALIFICATION']]
});
const blank=(stage,id,check)=>({stage,id,check,status:'REVIEW_REQUIRED',
 demand:null,resistance:null,ratio:null,location:'—',combo:'—',caseId:'—',
 reference:'AISI S100 / SDI / ACI 318',note:'Design condition or qualified capacity outstanding.'});
const screen=(row,{demand,resistance,ratio,status='SCREENING_ONLY',location='—',combo='—',caseId='—',reference,note}={})=>{
 const result={...row,demand:finite(demand)?demand:null,resistance:positive(resistance)?resistance:null,
  ratio:finite(ratio)?ratio:null,status,location,combo,caseId,reference:reference||row.reference,note:note||row.note};
 return result;
};
const bestValue=(items)=>items.filter(x=>finite(x?.ratio)).reduce((a,b)=>!a||b.ratio>a.ratio?b:a,null);
const meta=x=>({location:x?.span?'L'+x.span+' / x='+Number(x.globalXM??x.xM??0).toFixed(3)+' m':x?.support?'S'+x.support:'—',
 combo:x?.comboId||'—',caseId:x?.caseId||'—'});
const governingStatuses=rows=>{
 const used=rows.filter(x=>x.status!=='NOT_APPLICABLE');
 const worst=bestValue(used);
 const missing=used.some(x=>['REVIEW_REQUIRED','QUALIFICATION_REQUIRED','SCREENING_ONLY','PRELIMINARY_EWM'].includes(x.status));
 return {governing:worst,maxDC:worst?.ratio??null,
  status:used.some(x=>finite(x.ratio)&&x.ratio>1)?'FAIL':missing?'REVIEW_REQUIRED':used.length&&used.every(x=>x.status==='PASS')?'PASS':'REVIEW_REQUIRED',
  complete:!missing&&used.length>0};
};
export function buildDeckStageSummary(stage,envelope,resistance={}){
 const definitions=DECK_CHECKS[stage];
 if(!definitions)throw Error('Unknown deck stage');
 const rows=definitions.map(([id,key])=>blank(stage,id,key));
 if(envelope?.status!=='ENVELOPE_ANALYSIS'||envelope.stage!==stage)
  return {stage,rows,...governingStatuses(rows),reason:'Unavailable LRFD envelope'};
 const g=envelope.governing||{};
 const set=(id,update)=>{const index=rows.findIndex(x=>x.id===id);rows[index]=screen(rows[index],update)};
 const cap=resistance;
 // Populate LRFD DEMAND and governing location even when resistance qualification
 // is absent. A demand alone must never become a numerical D/C or PASS.
 const demandRow=(id,action,value,reference)=>{
  if(action&&finite(value))set(id,{demand:value,...meta(action),
   reference,note:'Factored action calculated. Resistance and D/C require qualification.',
   status:'REVIEW_REQUIRED'});
 };
 if(stage==='construction'){
  demandRow('C01',g.Mmax,Math.max(0,g.Mmax?.value??NaN),'AISI S100 Chapter F');
  demandRow('C02',g.Mmin,Math.max(0,-(g.Mmin?.value??NaN)),'AISI S100 Chapter F');
  demandRow('C03',g.Vabs,Math.abs(g.Vabs?.value??NaN),'AISI S100 G2/B4');
  const ready=cap.flexureQualified===true;
  for(const [id,action,available] of [['C01',g.Mmax,cap.phiMplus],['C02',g.Mmin,cap.phiMminus]]){
   const demand=action?Math.max(0,id==='C02'?-action.value:action.value):null;
   if(ready&&positive(available)&&finite(demand))set(id,{demand,resistance:available,ratio:demand/available,
    ...meta(action),reference:'AISI S100 Chapter F',note:'Qualified full-member flexural strength; LRFD envelope demand'});
  }
  const controlling=bestValue(rows.slice(0,2))
  if(controlling)set('C08',{...controlling,reference:'AISI S100 F2/F3/F4',
   note:'Governing sign · '+controlling.id+' · '+(cap.member?.[controlling.id==='C01'?'plus':'minus']?.mode||'verified manual strength')})
  if(cap.shearQualified===true&&positive(cap.phiV)&&g.Vabs){
   const demand=Math.abs(g.Vabs.value);
   set('C03',{demand,resistance:cap.phiV,ratio:demand/cap.phiV,
    ...meta(g.Vabs),reference:'AISI S100 G2/B4'});
  }
  const supports=cap.crippling?.supports||[];
  for(const [id,kind] of [['C04','END'],['C05','INTERIOR']]){
   const availableReactions=supports.filter(x=>x.type===kind&&finite(x.reactionKn));
   const governingReaction=availableReactions.reduce((a,b)=>!a||b.reactionKn>a.reactionKn?b:a,null);
   if(governingReaction)set(id,{demand:governingReaction.reactionKn,location:'S'+governingReaction.support,
     reference:'AISI S100 G5',status:'REVIEW_REQUIRED',note:'Reaction known; requires qualified bearing geometry/connection.'});
   const candidates=supports.filter(x=>x.type===kind&&positive(x.result?.availableKnPerM)&&finite(x.ratio));
   const x=candidates.reduce((a,b)=>!a||b.ratio>a.ratio?b:a,null);
   if(x)set(id,{demand:x.reactionKn,resistance:x.result.availableKnPerM,ratio:x.ratio,
    location:'S'+x.support,combo:x.comboId||'—',reference:'AISI S100 G5, Table G5-5',
    status:'SCREENING_ONLY',note:'Bearing/contact and connection verification remain required.'});
  }
  if(cap.h2?.status==='SCREENING_ONLY'&&finite(cap.h2.governing?.ratio))
   set('C06',{demand:cap.h2.governing.ratio,resistance:1,ratio:cap.h2.governing.ratio,
    ...meta(cap.h2.governing),reference:'AISI S100 H2',note:'Concurrent moment and shear interaction; design screen, not final approval'});
  if(cap.h3?.status==='SCREENING_ONLY'&&finite(cap.h3.governing?.ratio))
   set('C07',{demand:cap.h3.governing.ratio,resistance:1,ratio:cap.h3.governing.ratio,
    location:'S'+cap.h3.governing.support,combo:cap.h3.governing.comboId,reference:'AISI S100 H3'});
 }else{
  demandRow('S01',g.Mmax,Math.max(0,g.Mmax?.value??NaN),'SDI C-2017 Appendix 2/3');
  demandRow('S02',g.Vabs,Math.abs(g.Vabs?.value??NaN),'SDI C-2017 Appendix 3 (when applicable)');
  demandRow('S03',g.Mmin,Math.max(0,-(g.Mmin?.value??NaN)),'ACI 318 / SDI negative moment');
  demandRow('S04',g.Vabs,Math.abs(g.Vabs?.value??NaN),'ACI 318 §22.5');
  const comp=cap.composite?.comparisons||[];
  const pos=comp.find(x=>x.id==='POSITIVE_FLEXURE');
  if(pos&&finite(pos.ratio))set('S01',{...pos,resistance:pos.available,location:meta(g.Mmax).location,
   combo:g.Mmax?.comboId,caseId:g.Mmax?.caseId,reference:'SDI C-2017 Appendix 2/3',
   status:'SCREENING_ONLY'});
  const bond=comp.find(x=>x.id==='SHEAR_BOND');
  if(bond?.status==='NOT_APPLICABLE_ALTERNATE_PREQUALIFIED')set('S02',{status:'NOT_APPLICABLE',
   note:'Alternative prequalified K design route selected; Appendix 3 tested bond check not active.'});
  else if(bond&&finite(bond.ratio))set('S02',{...bond,resistance:bond.available,caseId:g.Vabs?.caseId,
   location:meta(g.Vabs).location,combo:g.Vabs?.comboId,reference:'SDI C-2017 Appendix 3',
   status:'SCREENING_ONLY'});
  const negatives=comp.filter(x=>x.id?.startsWith('NEGATIVE_S')&&finite(x.ratio));
  const negative=bestValue(negatives);
  if(negative)set('S03',{...negative,resistance:negative.available,combo:negative.comboId,caseId:negative.caseId,location:'S'+negative.id.split('S').at(-1),
   reference:'ACI 318 / SDI negative moment',
   status:cap.composite.negatives?.allSupportsChecked?'SCREENING_ONLY':'REVIEW_REQUIRED',
   note:cap.composite.negatives?.allSupportsChecked?'Governing support':'Partial coverage. Check remaining supports.'});
  if(cap.oneWay?.status==='GEOMETRY_VERIFIED_SCREEN'&&finite(cap.oneWay.ratio))
   set('S04',{demand:Math.abs(g.Vabs?.value??NaN),
    resistance:cap.oneWay.availableKnPerM,ratio:cap.oneWay.ratio,
    ...meta(g.Vabs),reference:'ACI 318 §22.5',status:'SCREENING_ONLY'});
  if(cap.punching?.status==='GEOMETRY_VERIFIED_SCREEN'&&finite(cap.punching.ratio))
   set('S05',{demand:cap.punching.demandKn,resistance:cap.punching.availableKn,
    ratio:cap.punching.ratio,reference:'ACI 318 §22.6',status:'SCREENING_ONLY'});
  if(cap.punching?.status==='NOT_APPLICABLE')
   set('S05',{status:'NOT_APPLICABLE',note:'No applicable localized punching action, explicitly confirmed.'});
  if(cap.deflection?.status==='ELASTIC_ONLY'&&finite(cap.deflection.governing?.ratio))
   set('S07',{demand:cap.deflection.governing.peakMm,resistance:cap.deflection.governing.allowableMm,
    ratio:cap.deflection.governing.ratio,location:'L'+cap.deflection.governing.span,
    reference:'SDI/ACI serviceability',status:'SCREENING_ONLY',
    note:'Immediate linear elastic total nominal uniform load; not a full long-term deflection check.'});
  if(envelope.spansM?.length===1)set('S03',{status:'NOT_APPLICABLE',note:'No interior support.'})
  if(cap.positiveQualified)set('S13',{status:'SCREENING_ONLY',note:cap.composite?.positiveStrength?.sourceReference})
  if(positive(cap.toppingMm))set('S12',{demand:50,
   resistance:cap.toppingMm,ratio:50/cap.toppingMm,
   reference:'SDI C-2017 topping thickness',status:'SCREENING_ONLY',
   note:'Geometric thickness screen; not complete structural or fire-rating verification.'});
 }
 const labels={C09:'Wet concrete',C10:'Level pour + ponding',S06:'Live',S07:'Immediate total',S08:'Total incl. sustained increment'}
 for(const [id,result] of Object.entries(cap.sag||{})){
  const x=result?.governing
  if(!labels[id]||!rows.some(r=>r.id===id))continue
  if(!x){set(id,{status:'REVIEW_REQUIRED',note:result?.reason});continue}
  set(id,{demand:x.peakMm,resistance:x.allowableMm,ratio:x.ratio,
   location:'L'+x.span+' / x='+x.xM.toFixed(3)+' m (local)',combo:labels[id],caseId:x.caseId,
   reference:stage==='construction'?'SDI C-2017 form deflection':'Project SLS limits / ACI 318 §24.2',
   note:'mm · nominal load screen · '+(cap.sagNote||'verify stiffness and load history')})
 }
 return {stage,rows,...governingStatuses(rows),envelopeStatus:envelope.status};
}
export function buildDeckOverallSummary(construction,service){
 const stages=[construction,service].filter(Boolean),governing=bestValue(stages.map(x=>x.governing).filter(Boolean));
 return {construction,service,governing,maxDC:governing?.ratio??null,
  status:stages.some(x=>x.status==='FAIL')?'FAIL':'REVIEW_REQUIRED',
  note:'Overall PASS is blocked until every applicable strength, serviceability, detailing and test-qualified check is complete.'};
}
/** At every L/R/mid sample use the SAME LRFD case's M/V, with no interpolation
 * of independent extrema. Support-side shear may jump at a support node.
 * Capacity must be qualified for the exact stage. */
export function deckPositionDcMap(envelope,capacity={}){
 if(envelope?.status!=='ENVELOPE_ANALYSIS')return {status:'REVIEW_REQUIRED',spans:[],reason:'No envelope'};
 const limit=capacity;
 const points=envelope.spansM.map((L,i)=>{
  const sample=[{key:'LEFT',x:0},{key:'MID',x:L/2},{key:'RIGHT',x:L}];
  const stations=sample.map(({key,x})=>{
    const records=envelope.cases.map(c=>{
     const s=c.solution.spans[i],m=s.MstartKnM+s.VstartKn*x-s.uniformLoadKnM*x*x/2;
     const v=s.VstartKn-s.uniformLoadKnM*x;
     return {span:i+1,at:key,xM:x,globalXM:envelope.spansM.slice(0,i).reduce((a,b)=>a+b,0)+x,
      comboId:c.comboId,caseId:c.caseId,m,v};
    });
    const toCell=(type,capacityValue,qualified)=>{
     const vals=records.map(r=>({...r,demand:type==='M_PLUS'?Math.max(0,r.m):
      type==='M_MINUS'?Math.max(0,-r.m):Math.abs(r.v)}));
     const worst=vals.reduce((a,b)=>!a||b.demand>a.demand?b:a,null);
     const support=(key==='LEFT'?i+1:key==='RIGHT'?i+2:null);
     // Service negative moment is resisted by individually verified top steel
     // at each interior support, not a universal midspan/bottom-steel capacity.
     const supportCapacity=type==='M_MINUS'&&support!==null?limit.negativeBySupport?.[String(support)]:null;
     const actualCap=positive(supportCapacity)?supportCapacity:capacityValue;
     const available=positive(actualCap)&&qualified===true;
     return {type,location:'L'+(i+1)+' '+key,span:i+1,at:key,
      demand:worst?.demand??null,resistance:available?actualCap:null,
      ratio:available?worst.demand/actualCap:null,
      status:available?'SCREENING_ONLY':'REVIEW_REQUIRED',
      comboId:worst?.comboId||'—',caseId:worst?.caseId||'—',globalXM:worst?.globalXM,
      forceMoment:worst?.m,forceShear:worst?.v};
    };
    return {key,xM:x,
     plus:toCell('M_PLUS',limit.phiMplus,limit.flexureQualified===true||limit.positiveQualified===true),
     minus:toCell('M_MINUS',key==='MID'&&envelope.stage==='service'?null:limit.phiMminus,
       key==='MID'&&envelope.stage==='service'?false:limit.flexureQualified===true||limit.negativeQualified===true),
     shear:toCell('SHEAR',limit.phiV,limit.shearQualified)};
   })
  // A UDL has one possible internal moment extremum, at V=0.
  // For support-specific steel select the largest ratio, not just largest Mu.
  const peak={}
  for(const kind of ['plus','minus','shear']){
   const cells=[stations[0][kind],stations[2][kind]]
   if(kind==='plus'){
    for(const c of envelope.cases){
     const s=c.solution.spans[i],x=s.VstartKn/s.uniformLoadKnM
     if(!(x>0&&x<L))continue
     const m=s.MstartKnM+s.VstartKn*x/2,demand=Math.max(0,m)
     const base=stations[1].plus
     cells.push({...base,demand,ratio:base.resistance?demand/base.resistance:null,
      forceMoment:m,forceShear:0,caseId:c.caseId,comboId:c.comboId,
      globalXM:base.globalXM-L/2+x})
    }
   }
   const missing=cells.filter(c=>c.demand>1e-9&&!finite(c.ratio))
   const maxDemand=list=>list.reduce((a,b)=>a.demand>b.demand?a:b)
   const selected=missing.length?maxDemand(missing):bestValue(cells)||maxDemand(cells)
   peak[kind]={...selected,at:'PEAK',location:'L'+(i+1)+' peak'}
  }
  return {span:i+1,L,points:stations,peak}
 });
 return {status:'SCREENING_ONLY',spans:points,
  caution:'Left/Mid/Right are samples. PEAK checks all patterns, ends and internal V=0 for M+. Missing support resistance blocks peak D/C.'};
}
