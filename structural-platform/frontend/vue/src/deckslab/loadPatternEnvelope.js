import { solveDeckBeam, MAX_BEAM_SPANS } from './beamAnalysis.js'
import { beamForceExtrema } from './beamForceExtrema.js'
import { spanSegments, segmentMoment, segmentShear, segmentZeroShear } from './beamSpanSegments.js'

/** The point load is placed at every 1/20 of each span, including just inside both supports. */
export const POINT_POSITIONS=Array.from({length:21},(_,j)=>j/20)

/**
 * ON/OFF masks of the variable load. Up to six spans every combination is used.
 * Longer beams (shored deck) use the patterns that give the elastic extremes:
 * alternate spans for span moments, two adjacent spans plus alternate spans
 * beyond them for each support moment, shear and reaction, all spans and none.
 */
export function patternMasks(n){
  if(n<=6)return Array.from({length:1<<n},(_,i)=>i)
  const mask=on=>Array.from({length:n},(_,i)=>on(i)?1<<i:0).reduce((a,b)=>a|b,0)
  const near=j=>mask(i=>i<=j?(j-i)%2===0:(i-j-1)%2===0)
  return [...new Set([0,mask(()=>true),mask(i=>i%2===0),mask(i=>i%2===1),...Array.from({length:n-1},(_,j)=>near(j))])].sort((a,b)=>a-b)
}
/**
 * ON/OFF span patterning (see patternMasks) for one defined variable-load
 * family. Independent uniform loads per active span. All other permanent load
 * components are present on every span. When the design case carries a point
 * load, one load is moved along all spans and combined with every pattern.
 *
 * This does NOT simulate chronological wet-concrete placement and is NOT a
 * complete code combination envelope.
 */
export function envelopeDeckStage({spansM,stage,selected,design}){
  if(!Array.isArray(spansM)||spansM.length<1||spansM.length>MAX_BEAM_SPANS ||
     spansM.some(x=>!Number.isFinite(x)||x<=0))
    throw Error('Provide between one and eighteen positive spans.')
  if(design?.status!=='SUPPORTED'||!Array.isArray(design.parts))
    throw Error('A supported factored stage case is required.')
  const variableKeys=stage==='service'&&selected==='serviceTotal'?['MELL']
    :stage==='service'&&selected==='live'?['MELL']
    :stage==='construction'&&selected==='wet'?['D_CONCRETE','D_MESH','L_CONST','E_CONST']
    :stage==='construction'&&selected==='point'?['D_CONCRETE','D_MESH','E_CONST']
    :stage==='construction'&&selected==='bare'?['L_PREPOUR','E_CONST']
    :[]
  const constant=design.parts.filter(p=>!variableKeys.includes(p.key))
    .reduce((a,p)=>a+p.designKnM2,0)
  const variable=design.parts.filter(p=>variableKeys.includes(p.key))
    .reduce((a,p)=>a+p.designKnM2,0)
  const n=spansM.length
  const masks=variable>0?patternMasks(n):[0]
  const placements=design.pointLoad?.designKn>0
    ?spansM.flatMap((L,i)=>POINT_POSITIONS.map(fraction=>({span:i+1,PKn:design.pointLoad.designKn,aM:L*fraction,fraction})))
    :[null]
  const cases=[]
  const governing={Mmax:null,Mmin:null,Vmax:null,Vmin:null,Vabs:null}
  const perSpan=Array.from({length:n},(_,i)=>({
    span:i+1,Mmax:null,Mmin:null,Vmax:null,Vmin:null,Vabs:null
  }))
  function add(best,candidate,maximise){
    if(!best || (maximise?candidate.value>best.value:candidate.value<best.value))
      return candidate
    return best
  }
  for(const mask of masks){
    const activeSpans=Array.from({length:n},(_,i)=>Boolean(mask&(1<<i)))
    const loadsKnM=activeSpans.map(on=>constant+(on?variable:0))
   for(const pointLoad of placements){
    const result=solveDeckBeam({spansM,loadsKnM,pointLoad})
    const ex=beamForceExtrema(result)
    const caseId=pointLoad?`${mask+1}@L${pointLoad.span}:${pointLoad.fraction.toFixed(2)}`:mask+1
    cases.push({caseId,mask,activeSpans,loadsKnM,pointLoad,solution:result,extrema:ex})
    for(const key of ['Mmax','Mmin','Vmax','Vmin']){
      const val={...ex[key],caseId,activeSpans,mask,pointLoad}
      governing[key]=add(governing[key],val,key==='Mmax'||key==='Vmax')
      if(key==='Vmax'||key==='Vmin'){
        const abs={...val,value:Math.abs(val.value)}
        governing.Vabs=add(governing.Vabs,abs,true)
      }
    }
    let offset=0
    for(let i=0;i<n;i++){
      const sp=result.spans[i]
      const at=(x,value)=>({span:i+1,localXM:x,globalXM:offset+x,caseId,activeSpans,mask,pointLoad,value})
      for(const part of spanSegments(sp)){
        const zero=segmentZeroShear(part)
        for(const x of zero===null?[part.from,part.to]:[part.from,part.to,zero]){
          const data=at(x,segmentMoment(part,x))
          perSpan[i].Mmax=add(perSpan[i].Mmax,data,true)
          perSpan[i].Mmin=add(perSpan[i].Mmin,data,false)
        }
        for(const [x,side] of [[part.from,'right'],[part.to,'left']]){
          const data={...at(x,segmentShear(part,x)),side}
          perSpan[i].Vmax=add(perSpan[i].Vmax,data,true)
          perSpan[i].Vmin=add(perSpan[i].Vmin,data,false)
          // Absolute extreme is selected after comparing the signed Vmax/Vmin on both support sides.
        }
      }
      offset+=sp.lengthM
    }
   }
  }
  // A possible negative maximum shear still has a well-defined absolute maximum.
  governing.Vabs=cases.reduce((best,c)=>{
    const x=c.extrema.Vabs
    return !best||Math.abs(x.value)>Math.abs(best.value)
      ?{...x,caseId:c.caseId,activeSpans:c.activeSpans,mask:c.mask,pointLoad:c.pointLoad}:best
  },null)
  for(const s of perSpan){
    const hi=Math.abs(s.Vmax.value),lo=Math.abs(s.Vmin.value)
    s.Vabs={...(hi>=lo?s.Vmax:s.Vmin),value:Math.max(hi,lo),signedValue:hi>=lo?s.Vmax.value:s.Vmin.value}
  }
  return {status:'ENVELOPE_ANALYSIS',stage,selected,spansM:[...spansM],
    permanentKnM:constant,patternVariableKnM:variable,
    patternCount:masks.length,variableKeys,caseCount:cases.length,cases,governing,perSpan,
    warnings:[
      'Span ON/OFF envelope of one variable-load family only; all spans use constant EI.',
      'Construction wet-concrete patterns are not a verified sequential pouring chronology or SDI loading diagram.',
      'No service concentrated loads, shore flexibility, support width, complete ASCE 7 combination set, or SDI capacity are included.',
    ]}
}
// Span states of all cases as flat numbers, one array per span. Diagrams read thousands of cases per station.
const packs=new WeakMap()
function packSpans(envelope){
  let pack=packs.get(envelope)
  if(!pack){
    pack=envelope.spansM.map((_,i)=>{
      const a=new Float64Array(envelope.cases.length*5)
      envelope.cases.forEach((c,k)=>{
        const s=c.solution.spans[i],p=s.pointLoad
        a.set([s.MstartKnM,s.VstartKn,s.uniformLoadKnM,p?.PKn??0,p?.aM??Infinity],k*5)
      })
      return a
    })
    packs.set(envelope,pack)
  }
  return pack
}
export function inspectEnvelopeAtX(envelope,xM,side='left'){
  if(envelope?.status!=='ENVELOPE_ANALYSIS')throw Error('Valid envelope required')
  const total=envelope.spansM.reduce((a,b)=>a+b,0)
  if(!Number.isFinite(xM)||xM<0||xM>total)throw Error('Station out of range')
  let start=0,idx=envelope.spansM.length-1
  for(let i=0;i<envelope.spansM.length;i++){
    const end=start+envelope.spansM[i]
    if(xM<end-1e-10 || (Math.abs(xM-end)<1e-10&&side!=='right')||i===envelope.spansM.length-1){idx=i;break}
    start=end
  }
  const L=envelope.spansM[idx],x=Math.min(L,Math.max(0,xM-start))
  const found={Mmax:null,Mmin:null,Vmax:null,Vmin:null}
  const pack=packSpans(envelope)[idx]
  for(let k=0;k<envelope.cases.length;k++){
    const V0=pack[k*5+1],w=pack[k*5+2],P=pack[k*5+3],a=pack[k*5+4]
    const M=pack[k*5]+V0*x-w*x*x/2-(x>a?P*(x-a):0)
    // Under a point load the shear has two values; the side of the load is kept for each extreme.
    const Vhigh=V0-w*x-(x>a?P:0),Vlow=V0-w*x-(x>=a?P:0)
    if(!found.Mmax||M>found.Mmax.M)found.Mmax={k,M,V:Vhigh}
    if(!found.Mmin||M<found.Mmin.M)found.Mmin={k,M,V:Vhigh}
    if(!found.Vmax||Vhigh>found.Vmax.V)found.Vmax={k,M,V:Vhigh}
    if(!found.Vmin||Vlow<found.Vmin.V)found.Vmin={k,M,V:Vlow}
  }
  const describe=({k,M,V,c=envelope.cases[k]})=>({caseId:c.caseId,comboId:c.comboId||null,comboName:c.comboName||null,
    patternName:c.patternName||null,activeSpans:c.activeSpans,pointLoad:c.pointLoad||null,M,V})
  return {globalXM:xM,localXM:x,span:idx+1,side,
    ...Object.fromEntries(Object.entries(found).map(([k,v])=>[k,describe(v)]))}
}
