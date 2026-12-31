/**
 * UI/report adapter only. No change to beam stiffness, stage load patterns,
 * LRFD factors or section-resistance algorithms.
 * For each span use local x=0, L/2, L (left/right shear are independent sides).
 * Never combine unrelated M/V envelope maxima or use local-only capacity as PASS.
 */
import {spanMoment,spanShear} from './beamSpanSegments.js'
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const positive=x=>finite(x)&&x>0;
/**
 * Strengths of the complete D/C table for the map. The top bars run
 * continuously, so the S3 strength holds at every section of the slab.
 */
export function deckPositionCapacity(calculation,stage){
 const d=calculation?.[stage]
 if(!d)return {}
 if(stage==='construction')return {phiMplus:d.data?.phiMp,phiMminus:d.data?.phiMn,phiV:d.data?.phiV}
 // A D/C for information only (outside the formula limits) is not shown as a pass on the map.
 const strength=id=>{const r=d.rows.find(x=>x.id===id);return ['INPUT_REQUIRED','REVIEW_REQUIRED'].includes(r?.status)?null:r?.capacity}
 return {phiMplus:strength('S1'),phiMminus:strength('S3'),phiV:strength('S4')}
}
/** At every L/R/mid sample use the SAME LRFD case's M/V, with no interpolation
 * of independent extrema. Support-side shear may jump at a support node.
 * Capacity comes from deckPositionCapacity() of the same stage. */
export function deckPositionDcMap(envelope,capacity={}){
 if(envelope?.status!=='ENVELOPE_ANALYSIS')return {status:'NOT_AVAILABLE',spans:[],reason:'No envelope'};
 const points=envelope.spansM.map((L,i)=>{
  const sample=[{key:'LEFT',x:0},{key:'MID',x:L/2},{key:'RIGHT',x:L}];
  return {span:i+1,name:envelope.spanNames?.[i]??String(i+1),L,points:sample.map(({key,x})=>{
    const records=envelope.cases.map(c=>{
     const s=c.solution.spans[i],m=spanMoment(s,x);
     // Under a point load the larger shear of the two sides counts.
     const v=['left','right'].map(side=>spanShear(s,x,side)).reduce((a,b)=>Math.abs(b)>Math.abs(a)?b:a);
     return {span:i+1,at:key,xM:x,globalXM:envelope.spansM.slice(0,i).reduce((a,b)=>a+b,0)+x,
      comboId:c.comboId,caseId:c.caseId,m,v};
    });
    const toCell=(type,capacityValue)=>{
     const vals=records.map(r=>({...r,demand:type==='M_PLUS'?Math.max(0,r.m):
      type==='M_MINUS'?Math.max(0,-r.m):Math.abs(r.v)}));
     const worst=vals.reduce((a,b)=>!a||b.demand>a.demand?b:a,null);
     const available=positive(capacityValue),ratio=available?worst.demand/capacityValue:null;
     return {type,location:'L'+(i+1)+' '+key,span:i+1,at:key,
      demand:worst?.demand??null,resistance:available?capacityValue:null,ratio,
      status:!available?'NOT_AVAILABLE':ratio>1?'FAIL':'PASS',
      comboId:worst?.comboId||'—',caseId:worst?.caseId||'—',globalXM:worst?.globalXM,
      forceMoment:worst?.m,forceShear:worst?.v};
    };
    return {key,xM:x,
     plus:toCell('M_PLUS',capacity.phiMplus),
     minus:toCell('M_MINUS',capacity.phiMminus),
     shear:toCell('SHEAR',capacity.phiV)};
   })};
 });
 return {status:'CALCULATED',spans:points,supportNames:envelope.supportNames??null,
  caution:'Values are at the left end, midspan and right end of each span. The governing value within a span is in the D/C tables above.'};
}
