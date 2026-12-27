import { solveDeckBeam } from './beamAnalysis.js'
import { beamForceExtrema } from './beamForceExtrema.js'

/**
 * Exhaustive ON/OFF span patterning on 1..6 spans for one defined variable-load
 * family. Independent uniform loads per active span. All other permanent load
 * components are present on every span.
 *
 * This does NOT simulate chronological wet-concrete placement and is NOT a
 * complete code combination envelope.
 */
export function envelopeDeckStage({spansM,stage,selected,design}){
  if(!Array.isArray(spansM)||spansM.length<1||spansM.length>6 ||
     spansM.some(x=>!Number.isFinite(x)||x<=0))
    throw Error('Provide between one and six positive spans.')
  if(design?.status!=='SUPPORTED'||!Array.isArray(design.parts))
    throw Error('A supported factored stage case is required.')
  const variableKeys=stage==='service'&&selected==='serviceTotal'?['MELL']
    :stage==='service'&&selected==='live'?['MELL']
    :stage==='construction'&&selected==='wet'?['D_CONCRETE','D_MESH','L_CONST','E_CONST']
    :stage==='construction'&&selected==='bare'?['L_PREPOUR','E_CONST']
    :[]
  const constant=design.parts.filter(p=>!variableKeys.includes(p.key))
    .reduce((a,p)=>a+p.designKnM2,0)
  const variable=design.parts.filter(p=>variableKeys.includes(p.key))
    .reduce((a,p)=>a+p.designKnM2,0)
  const n=spansM.length
  const totalMasks=(variable>0?1<<n:1)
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
  for(let mask=0;mask<totalMasks;mask++){
    const activeSpans=Array.from({length:n},(_,i)=>Boolean(mask&(1<<i)))
    const loadsKnM=activeSpans.map(on=>constant+(on?variable:0))
    const result=solveDeckBeam({spansM,loadsKnM})
    const ex=beamForceExtrema(result)
    const caseId=mask+1
    cases.push({caseId,mask,activeSpans,loadsKnM,solution:result,extrema:ex})
    for(const key of ['Mmax','Mmin','Vmax','Vmin']){
      const val={...ex[key],caseId,activeSpans}
      governing[key]=add(governing[key],val,key==='Mmax'||key==='Vmax')
      if(key==='Vmax'||key==='Vmin'){
        const abs={...val,value:Math.abs(val.value)}
        governing.Vabs=add(governing.Vabs,abs,true)
      }
    }
    let offset=0
    for(let i=0;i<n;i++){
      const sp=result.spans[i],L=sp.lengthM,w=sp.uniformLoadKnM
      const m=x=>sp.MstartKnM+sp.VstartKn*x-w*x*x/2
      const v=x=>sp.VstartKn-w*x
      const ext=[0,L]
      if(w>0){const x=sp.VstartKn/w;if(x>0&&x<L)ext.push(x)}
      for(const x of ext){
        const data={span:i+1,localXM:x,globalXM:offset+x,caseId,activeSpans,value:m(x)}
        perSpan[i].Mmax=add(perSpan[i].Mmax,data,true)
        perSpan[i].Mmin=add(perSpan[i].Mmin,data,false)
      }
      for(const [x,side] of [[0,'right'],[L,'left']]){
        const data={span:i+1,localXM:x,globalXM:offset+x,side,caseId,activeSpans,value:v(x)}
        perSpan[i].Vmax=add(perSpan[i].Vmax,data,true)
        perSpan[i].Vmin=add(perSpan[i].Vmin,data,false)
        // Absolute extreme is selected after comparing the signed Vmax/Vmin on both support sides.
      }
      offset+=L
    }
  }
  // A possible negative maximum shear still has a well-defined absolute maximum.
  governing.Vabs=cases.reduce((best,c)=>{
    const x=c.extrema.Vabs
    return !best||Math.abs(x.value)>Math.abs(best.value)
      ?{...x,caseId:c.caseId,activeSpans:c.activeSpans}:best
  },null)
  for(const s of perSpan){
    const hi=Math.abs(s.Vmax.value),lo=Math.abs(s.Vmin.value)
    s.Vabs={...(hi>=lo?s.Vmax:s.Vmin),value:Math.max(hi,lo),signedValue:hi>=lo?s.Vmax.value:s.Vmin.value}
  }
  return {status:'ENVELOPE_ANALYSIS',stage,selected,spansM:[...spansM],
    permanentKnM:constant,patternVariableKnM:variable,
    variableKeys,caseCount:cases.length,cases,governing,perSpan,
    warnings:[
      'Span ON/OFF envelope of one variable-load family only; all spans use constant EI.',
      'Construction wet-concrete patterns are not a verified sequential pouring chronology or SDI loading diagram.',
      'No concentrated loads, shoring, support width, complete ASCE 7 combination set, or SDI capacity are included.',
    ]}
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
  const values=envelope.cases.map(c=>{
    const s=c.solution.spans[idx]
    const M=s.MstartKnM+s.VstartKn*x-s.uniformLoadKnM*x*x/2
    const V=s.VstartKn-s.uniformLoadKnM*x
    return {caseId:c.caseId,comboId:c.comboId||null,comboName:c.comboName||null,patternName:c.patternName||null,activeSpans:c.activeSpans,M,V}
  })
  const extremum=(key,isMax)=>values.reduce((a,b)=>!a||(isMax?b[key]>a[key]:b[key]<a[key])?b:a,null)
  return {globalXM:xM,localXM:x,span:idx+1,side,
    Mmax:extremum('M',true),Mmin:extremum('M',false),
    Vmax:extremum('V',true),Vmin:extremum('V',false)}
}
