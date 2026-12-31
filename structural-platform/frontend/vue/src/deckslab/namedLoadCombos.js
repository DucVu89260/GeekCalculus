import {solveDeckBeam,MAX_BEAM_SPANS} from './beamAnalysis.js'
import {beamForceExtrema} from './beamForceExtrema.js'
import {calculateFactoredStageLoad,defaultDesignFactors} from './designStageActions.js'
import {envelopeDeckStage} from './loadPatternEnvelope.js'

/** Distinguish characteristic load cases from factored LRFD combinations.
 * All returned actions are per 1-m design strip; component loads are unfactored.
 * D is calculated deck + wet/hardened concrete + mesh, not bare-deck alone.
 */
export function namedDeckLoadCases(stage,dead,loads,spansM) {
  validateInputs(stage,dead,loads,spansM)
  const D=dead.steel+dead.concrete+dead.reinforcement
  const definitions=stage==='construction'
    ? [
      ['D',D,'Deck + wet concrete + mesh (characteristic)'],
      ['L_CONST',loads.constructionLive,'Wet concrete placement live'],
      ['L_PREPOUR',loads.prePourLive,'Bare deck working-platform live; alternative to wet placement'],
      ['E_CONST',loads.equipment,'Actual equipment; review overlap with L_CONST'],
      ['D_CONST',loads.otherDead,'Additional construction dead'],
    ]
    : [
      ['D',D,'Deck + hardened concrete + mesh'],
      ['COL',loads.col,'Permanent suspended installations'],
      ['SDL',loads.otherDead,'Finishes and other superimposed dead'],
      ['MELL',loads.mell,'Floor occupancy live'],
    ]
  return definitions.map(([name,q,description])=>{
    const solution=solveDeckBeam({spansM,loadsKnM:spansM.map(()=>q)})
    return {name,qKnM2:q,description,solution,extrema:beamForceExtrema(solution),factored:false}
  })
}
function validateInputs(stage,dead,loads,spansM){
  if(!['construction','service'].includes(stage))throw Error('Invalid stage')
  if(!Array.isArray(spansM)||spansM.length<1||spansM.length>MAX_BEAM_SPANS||
     spansM.some(x=>!Number.isFinite(x)||x<=0))throw Error('Invalid 1–18 span geometry')
  const required=stage==='construction'
    ? ['constructionLive','prePourLive','equipment','otherDead']
    : ['col','otherDead','mell']
  if(!dead||!loads||['steel','concrete','reinforcement'].some(k=>!Number.isFinite(dead[k])||dead[k]<0)
    || required.some(k=>!Number.isFinite(loads[k])||loads[k]<0))
    throw Error('Invalid stage loads')
}
const comboDetails={
 construction:[
   {id:'C-WET',label:'C-WET · 1.6D_wet + 1.2D_deck + 1.4L_CONST (+ project extras)',mode:'wet',
     ref:'ANSI/SDI C-2017 §2.4.A.2.b, Eq. 2.4.4, LRFD wet-concrete uniform construction load'},
   {id:'C-BARE',label:'C-BARE · 1.2D_deck + 1.4L_PREPOUR (+ project extras)',mode:'bare',
     ref:'ANSI/SDI C-2017 §2.4.A.2.b, Eq. 2.4.6, LRFD bare steel deck working platform'},
   {id:'C-POINT',label:'C-POINT · 1.6D_wet + 1.2D_deck + 1.4P_CONST (+ project extras)',mode:'point',
     ref:'ANSI/SDI C-2017 §2.4.A.2.b, Eq. 2.4.5, LRFD wet concrete with the concentrated construction load instead of the uniform one'},
 ],
 service:[
   {id:'S-D',label:'S-D · 1.4(D + COL + SDL)',mode:'dead',
     ref:'ASCE 7-16 §2.3.1, basic 1.4D gravity strength combination'},
   {id:'S-DL',label:'S-DL · 1.2(D + COL + SDL) + 1.6MELL',mode:'serviceTotal',
     ref:'ASCE 7-16 §2.3.1, gravity strength combination'},
 ],
}
const best=(prior,newItem,mode)=>{
  if(!prior)return newItem
  return mode==='min'
    ?newItem.value<prior.value?newItem:prior
    :newItem.value>prior.value?newItem:prior
}
const annotation=(item,meta)=>({...item,
  caseId:meta.caseId,comboId:meta.comboId,comboName:meta.comboName,
  patternId:meta.patternId,patternName:meta.patternName,
  activeSpans:meta.activeSpans,pointLoad:meta.pointLoad})
const caseMeta=(combo,c,names)=>{
  const p=c.pointLoad,spans=c.activeSpans.map((on,i)=>on?'Span '+names[i]:null).filter(Boolean).join(' + ')||'No variable spans'
  return {comboId:combo.id,comboName:combo.label,patternId:c.mask+1,activeSpans:c.activeSpans,pointLoad:p||null,
    caseId:combo.id+':P'+String(c.mask+1).padStart(2,'0')+(p?`@L${names[p.span-1]}:${p.fraction.toFixed(2)}`:''),
    patternName:spans+(p?`; P at ${p.fraction.toFixed(2)}L of span ${names[p.span-1]}`:'')}
}
/**
 * Governing M+/M−/V+/V− across implemented LRFD gravity combination families
 * and all per-span ON/OFF uniform loading patterns of each family.
 * Unlike old single-case envelopes, Construction includes wet, bare AND point-load cases;
 * Service includes 1.4D AND 1.2D+1.6L.
 */
export function designDeckComboEnvelope({stage,dead,loads,spansM,factors,spanNames,supportNames}){
  validateInputs(stage,dead,loads,spansM)
  const names=spanNames??spansM.map((_,i)=>String(i+1)),supports=supportNames??['S1',...spansM.map((_,i)=>'S'+(i+2))]
  if(stage==='construction' && loads.line>0 || stage==='service' && (loads.line>0||loads.point>0))
    return {status:'NOT_APPLICABLE',reason:'Concentrated/line load solver not implemented.'}
  const templates=comboDetails[stage].filter(t=>t.mode!=='point'||loads.point>0)
  // Point-load cases are numerous: lists show the uniform cases and every governing point case.
  const listed=new Set()
  const combinations=[]
  const cases=[]
  const governing={Mmax:null,Mmin:null,Vmax:null,Vmin:null,Vabs:null}
  const perSpan=spansM.map((_,i)=>({span:i+1,Mmax:null,Mmin:null,Vmax:null,Vmin:null,Vabs:null}))
  for(const combo of templates){
    const custom=combo.id==='S-D'
      ? {...defaultDesignFactors.service,dead:1.4,col:1.4,otherDead:1.4,live:0}
      :factors
    const design=calculateFactoredStageLoad(stage,combo.mode,dead,loads,custom)
    if(design.status!=='SUPPORTED')return design
    const envelope=envelopeDeckStage({spansM,stage,selected:combo.mode,design})
    const descriptor={...combo,designKnM2:design.designKnM2,parts:design.parts,pointLoad:design.pointLoad,
      factorBasis:combo.id==='S-D'?'ASCE 7-16 prescribed 1.4D': 'Editable stage factors',
      patternCount:envelope.caseCount}
    if(design.pointLoad)for(const x of [envelope.governing,...envelope.perSpan].flatMap(o=>[o.Mmax,o.Mmin,o.Vmax,o.Vmin]))
      listed.add(caseMeta(combo,x,names).caseId)
    combinations.push(descriptor)
    for(const c of envelope.cases){
      const meta=caseMeta(combo,c,names)
      if(!c.pointLoad)listed.add(meta.caseId)
      const entry={...c,...meta,
        extrema:Object.fromEntries(['Mmax','Mmin','Vmax','Vmin','Vabs']
          .map(k=>[k,annotation(c.extrema[k],meta)]))}
      cases.push(entry)
      for(const k of ['Mmax','Mmin','Vmax','Vmin']){
        governing[k]=best(governing[k],entry.extrema[k],k==='Mmin'||k==='Vmin'?'min':'max')
      }
      const vabs=entry.extrema.Vabs
      if(!governing.Vabs||Math.abs(vabs.value)>Math.abs(governing.Vabs.value))governing.Vabs=vabs
    }
    for(let i=0;i<spansM.length;i++){
      const p=envelope.perSpan[i]
      for(const k of ['Mmax','Mmin','Vmax','Vmin']){
        const candidate=annotation(p[k],caseMeta(combo,p[k],names))
        perSpan[i][k]=best(perSpan[i][k],candidate,k==='Mmin'||k==='Vmin'?'min':'max')
      }
    }
  }
  for(const p of perSpan){
    const source=Math.abs(p.Vmax.value)>=Math.abs(p.Vmin.value)?p.Vmax:p.Vmin
    p.Vabs={...source,value:Math.abs(source.value),signedValue:source.value}
  }
  return {status:'ENVELOPE_ANALYSIS',stage,spansM:[...spansM],spanNames:names,supportNames:supports,
    cases,listedCases:cases.filter(c=>listed.has(c.caseId)),caseCount:cases.length,combinations,governing,perSpan,
    warnings:[
      'Gravity LRFD subset only, not all ASCE 7/SDI combinations.',
      'ON/OFF span UDL approximation; not actual chronological wet-concrete pouring.',
      'Service concentrated loads, shore flexibility, ponding and other limit states remain excluded.',
    ]}
}
