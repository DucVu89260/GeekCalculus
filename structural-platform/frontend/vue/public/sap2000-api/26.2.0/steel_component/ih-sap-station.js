/**
 * SAP2000 station → input and check of the Symmetric I/H calculator (AISC 360-10): lengths, K, Cb, forces, section and material.
 * One copy for the two pages that use it: hi-doubly-symmetric-aisc360-10.html and SAP2000 Design (src/sap/ih-design.js).
 * Classic script, because the I/H page is one. Text and number display come from the page.
 */
var IhSapStation=(()=>{
function create({panelText,threeDecimals,displayInputNumber}){
function stationMetres(x){return Number.isFinite(x)?x.toFixed(3):'—'}
function sapEndData(raw,L){
 const field=(block,key)=>['ok','empty'].includes(block?.status)?Object.entries(block.data||{}).find(([k])=>k.toLowerCase()===key.toLowerCase())?.[1]:undefined
 const o=raw?.end_offsets,r=raw?.releases
 const i=field(o,'Length1'),j=field(o,'Length2'),auto=field(o,'AutoOffset')
 const valid=[L,i,j].every(Number.isFinite)&&i>=0&&j>=0&&L>i+j&&!(auto===true&&i===0&&j===0)
 const releases=['ii','jj'].map((key,k)=>{
  const flags=field(r,key),spring=field(r,k?'EndValue':'StartValue')
  return Array.from({length:6},(_,d)=>typeof flags?.[d]!=='boolean'?'?':!flags[d]?'connected':
   spring?.[d]===0?'released':Number.isFinite(spring?.[d])?'spring '+spring[d]:'release?')
 })
 return {releases,faces:valid?{i,j,end:L-j,clear:L-i-j,auto:!!auto,rz:field(o,'RZ')}:null}
}
function sapMarks(member){
 const L=member?.length?.value,f=member?.ends?.faces
 return [['End-I',0],['Offset-start',f?.i],['1/4L',L/4],['1/2L',L/2],['3/4L',3*L/4],['Offset-end',f?.end],['End-J',L]]
  .filter(([,x])=>Number.isFinite(x)&&L>0)
}
// Method the panel recognised or the user confirmed for this combination; undefined without that information.
function sapRowMethod(review,row){
 const methods=(review.originalReview||review).combinationMethods
 return row?.case_kind==='combination'&&methods&&Object.hasOwn(methods,row.output_case)?methods[row.output_case]??'UNCONFIRMED':undefined
}
function sapMethodConflict(review,row,method){
 const known=sapRowMethod(review,row)
 return known&&known!=='UNCONFIRMED'&&known!==method?row.output_case+' · '+known+' ≠ '+method:''
}
function sapStationTag(x,member){
 const tags=sapMarks(member).filter(([,v])=>Math.abs(v-x)<=1e-6).map(([name])=>name)
 return (tags.join(' / ')||'Station')+' ('+stationMetres(x)+' m)'
}
// Match the connector's element_station check even when quarter sampling
// returned unavailable. ObjSta is global along the object, ElmSta resets per element.
function sapOrderedPair(a,b){
 return !!a&&!!b&&!!a.element&&a.element===b.element&&a.station<b.station&&
  Number.isFinite(a.element_station)&&Number.isFinite(b.element_station)&&
  a.element_station>=0&&b.element_station>a.element_station
}
// Interpolate a complete concurrent vector only between adjacent original stations
// on one uniquely identified SAP element. Never interpolate a step or an envelope.
function sapStationChoices(job,dataset,marks=null){
 const originals=new Map(dataset.rows.map(r=>[r.record_id,r]))
 const groups=new Map(),members=new Map(job.members.map(m=>[m.frame,m]))
 for(const r of job.cases){
  const key=sapSeriesKey(r)
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(r)
 }
 const choices=[]
 for(const rows of groups.values()){
  const member=members.get(rows[0].frame)
  const raw=rows.filter(r=>sapCanDesign(r)&&originals.has(r.record_id)).sort((a,b)=>a.station_m-b.station_m)
  const pending=new Set(rows)
  for(const [name,x] of marks??sapMarks(member)){
   const hits=rows.filter(r=>Math.abs(r.station_m-x)<=1e-6)
   if(hits.length){for(const r of hits)if(pending.delete(r))choices.push(r);continue}
   if(!raw.length||choices.at(-1)?.station_m===x&&sapSeriesKey(choices.at(-1))===sapSeriesKey(rows[0]))continue
   const lo=raw.filter(r=>r.station_m<x).at(-1),hi=raw.find(r=>r.station_m>x)
   const pairs=lo&&hi?raw.filter(r=>r.station_m===lo.station_m&&r.element!=null).flatMap(a=>raw.filter(b=>b.station_m===hi.station_m&&a.element===b.element).map(b=>[a,b])):[]
   const fields=['P','V2','V3','T','M2','M3']
   if(pairs.length===1&&sapOrderedPair(...pairs[0].map(r=>originals.get(r.record_id)))&&pairs[0].every(r=>fields.every(k=>Number.isFinite(r.forces[k])))){
    const [a,b]=pairs[0],weight=(x-a.station_m)/(b.station_m-a.station_m)
    const forces=Object.fromEntries(fields.map(k=>[k,a.forces[k]+weight*(b.forces[k]-a.forces[k])]))
    choices.push({...a,station_m:x,forces,record_id:'approx-'+a.record_id+'-'+b.record_id+'-'+name,
     provenance:{...(marks?a.provenance:null),method:'linear',source_record_ids:[a.record_id,b.record_id],weight}})
   }else choices.push({...rows[0],station_m:x,concurrency:'missing',element:null,record_id:null,forces:{}})
  }
  choices.push(...[...pending].sort((a,b)=>a.station_m-b.station_m))
 }
 return choices
}
function sapTrace(rows,member){
 const f=member.ends?.faces,L=member.length.value,start=f?.i??0,end=f?.end??L
 const relevant=rows.filter(r=>r.station>=start-1e-6&&r.station<=end+1e-6)
 const contiguous=relevant.every((r,i)=>!i||sapOrderedPair(relevant[i-1],r)||Math.abs(r.station-relevant[i-1].station)<1e-8)
 const complete=contiguous&&relevant.length>1&&Math.abs(relevant[0].station-start)<=1e-6&&Math.abs(relevant.at(-1).station-end)<=1e-6
 const profile=key=>{
  if(!complete)return ''
  const points=[]
  for(const r of relevant){
   if(!Number.isFinite(r[key])||key==='P'&&r.P>0)return ''
   const x=Math.abs(r.station-start)<=1e-6?0:Math.abs(r.station-end)<=1e-6?(end-start)*1000:(r.station-start)*1000
   const value=key==='P'?-r.P:r.M3
   if(points.length&&Math.abs(points.at(-1)[0]-x)<1e-6){
    if(Math.abs(points.at(-1)[1]-value)>1e-6)return ''
    continue
   }
   points.push([x,value])
  }
  return points.length>=2&&points.some(p=>p[1]!==0)?points.map(p=>p.join(':')).join('; '):''
 }
 const pure=complete&&relevant.every(r=>[r.P,r.M2,r.T,r.V3].every(v=>Number.isFinite(v)&&Math.abs(v)<1e-8))
 return {axial:profile('P'),moment:profile('M3'),pure,complete,start,end}
}
// Keep the V2 snapshot intact. Reconcile the SAP names only for the I/H handoff.
function sapSteelName(value){
 return typeof value==='string'&&!/^(none|null)$/i.test(value.trim())?value.trim():''
}
function sapSteelField(block,names){
 for(const k of names){
  const entry=Object.entries(block?.data??{}).find(([key])=>key.toLowerCase()===k)
  if(entry&&sapSteelName(entry[1]))return sapSteelName(entry[1])
 }
 return ''
}
function sapSteelEvidence(m,raw,snapshot){
 const meta=raw?.data?.materials
 const fields=['matprop','matpropname','materialname']
 const endpoints=m.component_sections.map(c=>{
  const child=snapshot.sections?.[c.name]
  const names=[c.material_name,sapSteelField(child?.geometry,fields),sapSteelField(child?.material_file,fields)].map(sapSteelName).filter(Boolean)
  return {name:c.name,names:[...new Set(names)]}
 })
 const library=(meta?.library_materials??[]).map(sapSteelName).filter(Boolean)
 const relevant=new Set([...library,...endpoints.flatMap(c=>c.names),sapSteelName(m.material_name),sapSteelField(m.material_overwrite,['propname','matprop','matpropname','materialname'])].filter(Boolean))
 const catalog=Object.entries(snapshot.materials??{}).filter(([name])=>relevant.has(sapSteelName(name))).map(([name,data])=>({name:sapSteelName(name),values:data?.normalized}))
 return {basis:meta?.effective_material_basis,library,endpoints,catalog}
}
function sapSteelPlan(m){
 const ow=m.material_overwrite,meta=m.steelEvidence
 const ok=['ok','empty'].includes(ow?.status)
 const assigned=ok?sapSteelField(ow,['propname','matprop','matpropname','materialname']):''
 const effective=sapSteelName(m.material_name)
 const endpoints=meta?.endpoints??m.component_sections.map(c=>({name:c.name,names:[sapSteelName(c.material_name)].filter(Boolean)}))
 const names=[...new Set(endpoints.flatMap(c=>c.names))]
 const library=[...new Set(meta?.library??[])]
 const explicit=assigned||(ok&&meta?.basis==='explicit member overwrite'?effective:'')
 const conflict=explicit?!!effective&&effective!==explicit:new Set([...names,...library,effective].filter(Boolean)).size>1
 const name=explicit||effective||names[0]||(library.length===1?library[0]:'')
 const values=(effective===name&&m.material?.unit==='MPa'?m.material.value:null)??meta?.catalog?.find(c=>c.name===name)?.values
 const missing=endpoints.filter(c=>!c.names.length).map(c=>c.name)
 const noOverride=ok&&(Object.entries(ow.data??{}).some(([k,v])=>k.toLowerCase()==='propname'&&typeof v==='string'&&['','none'].includes(v.trim().toLowerCase()))||
  meta?.basis==='section material(s); no overwrite'&&!!effective)
 const verify=!conflict&&(!explicit&&(!noOverride||missing.length>0||!effective)||!name)
 const strength=Number.isFinite(values?.Fy_MPa)&&values.Fy_MPa>0&&Number.isFinite(values?.Fu_MPa)&&values.Fu_MPa>=values.Fy_MPa
 const detail=[m.section,'SAP '+(effective||'—'),'Overwrite '+(explicit||(noOverride?'None':'?')),...endpoints.map(c=>c.name+' = '+(c.names.join(' / ')||'?'))].join(' · ')
 return {name,values,explicit,conflict,verify,strength,missing,detail}
}
function sapSteelMember(m,confirmed=false){
 if(m.section_type?.key!=='nonprismatic')return m
 const plan=sapSteelPlan(m)
 const {name,values,detail,explicit}=plan
 if(plan.conflict)throw Error(panelText('Vật liệu SAP không thống nhất. Kiểm tra tiết diện đầu–cuối và Material Overwrite.','Conflicting SAP materials. Check endpoints and material overwrite.')+' '+detail)
 if(!name||!plan.strength)throw Error(panelText('Thiếu tên thép hoặc Fy, Fu từ SAP. Kiểm tra vật liệu thép trong SAP và lấy lại dữ liệu.','Missing SAP steel name or Fy/Fu. Check SAP steel data and import again.')+' '+detail)
 if(plan.verify&&!confirmed)throw Error('SAP material · '+panelText('Cần xác nhận vật liệu chung của các đoạn trong SAP.','Confirm the common SAP material.')+' '+detail)
 const trace={name,source:plan.verify?'user_confirmed':explicit?'SAP_overwrite':'SAP_sections',raw_overwrite:m.material_overwrite??null,raw_effective:m.material_name??null,detail}
 return {...m,material_name:name,steelTrace:trace,
  material:{...m.material,value:values,unit:'MPa',status:'provided',source:trace.source},
  material_overwrite:{status:'ok',data:{PropName:explicit||'None'}},
  component_sections:m.component_sections.map(c=>({...c,material_name:sapSteelName(c.material_name)||name}))}
}
function sapAssignment(m){
 const block=m?.nonprismatic_assignment
 const field=k=>Object.entries(block?.data||{}).find(([name])=>name.toLowerCase()===k.toLowerCase())?.[1]
 const total=field('sVarTotalLength'),relative=field('sVarRelStartLoc')
 const missing=block?.status!=='ok'||total==null||relative==null
 return {total,relative,missing,manual:missing&&[total,relative].every(v=>v==null||v===0)}
}
function sapAbsoluteGap(m){
 const defs=m?.nonprismatic_segments
 if(m?.section_type?.key!=='nonprismatic'||!defs?.length||!defs.every(d=>d.length_type===2&&Number.isFinite(d.length)&&d.length>0))return null
 const clear=m.ends?.faces?.clear??m.length?.value,a=sapAssignment(m)
 const total=a.total||clear,sum=defs.reduce((n,d)=>n+d.length,0)
 if(!(sum<total-1e-4))return null
 return {clear,total,sum,defs,complete:Math.abs(sum-clear)<=1e-6,canConfirm:!a.missing&&a.relative===0&&clear>0&&total>=clear-1e-6}
}
function resolveSapProfile(member,row,resolve,fullConfirmed=false,side=null,manualLengths=null){
 const gap=sapAbsoluteGap(member)
 const useSegments=manualLengths===true&&gap?.canConfirm&&gap.complete
 const corrected=useSegments||(gap?.canConfirm&&!gap.complete&&typeof manualLengths==='string')
 const original=member
 if(corrected){
  const lengths=useSegments?gap.defs.map(d=>d.length):manualLengths.split(';').map(displayInputNumber)
  if(lengths.length!==gap.defs.length||lengths.some(v=>!Number.isFinite(v)||v<=0)||Math.abs(lengths.reduce((x,y)=>x+y,0)-gap.clear)>0.0005)
   throw Error(panelText('Kiểm tra số đoạn và tổng chiều dài phải bằng Lclear.','Check segment count and total length against Lclear.'))
  member={...member,nonprismatic_segments:gap.defs.map((d,i)=>({...d,length:lengths[i]})),
   nonprismatic_assignment:{status:'ok',data:{sVarTotalLength:0,sVarRelStartLoc:0}}}
 }
 const variable=member.section_type?.key==='nonprismatic'
 const L=member.length?.value,f=member.ends?.faces,clear=f?.clear??L
 const a=sapAssignment(member)
 let mapped=f?{...member,length:{...member.length,value:clear}}:member
 let origin=0,propertyLength=clear
 if(variable&&(a.missing||a.total!==0||a.relative!==0)){
  if(a.missing){
   if(!a.manual||!fullConfirmed)throw Error(panelText('Thiếu ánh xạ tiết diện SAP. Kiểm tra thông số Nonprismatic trước khi xác nhận.','Missing SAP nonprismatic assignment. Verify before confirming.'))
  }else{
   propertyLength=a.total
   origin=propertyLength*a.relative
   if(!Number.isFinite(propertyLength)||propertyLength<=0||!Number.isFinite(a.relative)||a.relative<0||origin+clear>propertyLength+1e-6)
    throw Error(panelText('Nonprismatic · partial mapping: kiểm tra tổng chiều dài và vị trí bắt đầu trong SAP.','Nonprismatic: partial assignment outside property length.'))
  }
  // Resolve in the full property coordinate system. Retain the original object assignment.
  mapped={...member,length:{...member.length,value:propertyLength},nonprismatic_assignment:{status:'ok',data:{sVarTotalLength:0,sVarRelStartLoc:0}}}
 }
 const x=row.station_m,offset=f?.i??0,eps=1e-6
 if(member.length?.unit!=='m'||!Number.isFinite(L)||L<=0||!Number.isFinite(x)||x< -eps||x>L+eps||!(clear>0))throw Error('Check I–J length / station (m).')
 const defs=variable?mapped.nonprismatic_segments:[{length_type:2,length:clear,start_section:member.section,end_section:member.section}]
 if(!Array.isArray(defs)||!defs.length||defs.some(d=>![1,2].includes(d.length_type)||!Number.isFinite(d.length)||d.length<=0))throw Error('SAP · Invalid segment lengths')
 const sum=t=>defs.reduce((n,d)=>n+(d.length_type===t?d.length:0),0)
 const abs=sum(2),weights=sum(1)
 if(gap?.complete&&gap.canConfirm&&!corrected)throw Error(panelText('Cần xác nhận phạm vi tiết diện bên dưới.','Confirm the section extent below.'))
 if(!weights&&!corrected&&abs<propertyLength-1e-4)throw Error(panelText('Thiếu chiều dài tiết diện. ','Absolute segments do not cover the property. ')+
  'Σ Absolute = '+defs.map(d=>sapNum(d.length)).join(' + ')+' = '+sapNum(abs)+' m · Lproperty = '+sapNum(propertyLength)+' m · Δ = '+(propertyLength-abs).toFixed(6)+' m · Lclear = '+sapNum(clear)+' m')
 const scale=abs>propertyLength||!weights?propertyLength/abs:1
 const remaining=Math.max(0,propertyLength-abs)
 let cursor=0
 const layout=defs.map((d,i)=>{
  const start_m=cursor
  cursor+=d.length_type===2?d.length*scale:remaining*d.length/weights
  const end_m=i===defs.length-1?propertyLength:cursor
  return {...d,index:i+1,start_m,end_m,span_m:end_m-start_m,absolute_length_scale:scale}
 })
 const parts=[],keys=['h','bf_top','bf_bottom','tf_top','tf_bottom','tw']
 const check=d=>{
  if(keys.some(k=>!Number.isFinite(d?.[k])||d[k]<=0)||d.h<=d.tf_top+d.tf_bottom||
    Math.abs(d.bf_top-d.bf_bottom)>eps||Math.abs(d.tf_top-d.tf_bottom)>eps)throw Error('I/H · Check symmetry, flange and web dimensions along I–J.')
  return d
 }
 // Validate endpoint materials and plate geometry using the existing station resolver.
 // Each segment is resolved in its own coordinates so a plate step retains both faces.
 const sample=(seg,u)=>{
  if(!variable)return {member,reference:null}
  const local={...mapped,length:{...mapped.length,value:seg.span_m},nonprismatic_segments:[{...seg,length_type:1,length:1}]}
  return resolve(local,{station_m:Math.max(0,Math.min(seg.span_m,u-seg.start_m))})
 }
 for(const seg of layout){
  const a=Math.max(origin,seg.start_m),b=Math.min(origin+clear,seg.end_m)
  if(b-a<=1e-9)continue
  const left=check(sample(seg,a).member.geometry?.value),right=check(sample(seg,b).member.geometry?.value)
  parts.push({seg,from:offset+a-origin,to:offset+b-origin,left,right})
 }
 if(!parts.length)throw Error('SAP · No active segments')
 const differs=(a,b)=>keys.some(k=>Math.abs(a[k]-b[k])>eps)
 const stepped=parts.some((p,i)=>i&&differs(parts[i-1].right,p.left))
 const at=Math.max(offset,Math.min(offset+clear,x))
 const hits=parts.filter(p=>at>=p.from-eps&&at<=p.to+eps)
 let part=hits[0],ambiguous=false
 if(!part||hits.length>2)throw Error('SAP · Ambiguous segment layout')
 if(hits.length===2&&differs(hits[0].right,hits[1].left)){
  if(side==='J')part=hits[1]
  else if(side!=='I')ambiguous=true
 }
 const selected=sample(part.seg,origin+at-offset)
 const dims=check(selected.member.geometry?.value)
 if(variable)selected.member={...selected.member,length:member.length,nonprismatic_assignment:member.nonprismatic_assignment,nonprismatic_segments:member.nonprismatic_segments}
 const stations=[{x_mm:0,h_mm:parts[0].left.h},...parts.map(p=>({x_mm:1000*(p.to-offset),h_mm:p.right.h}))]
 if(selected.reference)Object.assign(selected.reference,{property_start_m:origin,property_length_m:propertyLength,
  object_station_m:x,station_m:at-offset,effective_station_m:origin+at-offset,frame_fraction:(at-offset)/clear,
  assignment_source:a.missing?'manual_full_clear':'SAP',clear_start_m:offset,clear_end_m:offset+clear,
  segment_layout:layout,segment_index:part.seg.index,segment_start_m:part.seg.start_m,segment_end_m:part.seg.end_m,
  boundary_segment_indices:hits.map(p=>p.seg.index),side,absolute_length_scale:scale,
  basis:'SAP segments · linear h within each segment · object station from I · absolute scale '+scale})
 const profile={stations,frameLengthMm:L*1000,hI:stations[0].h_mm,hJ:stations.at(-1).h_mm,h:dims.h,
  variable:stepped||stations.some(p=>Math.abs(p.h_mm-stations[0].h_mm)>eps),type:member.section_type.key,reference:selected.reference,
  parts,stepped,ambiguous,side,scale,offset,clear,station:x,dimensions:dims,segment:part.seg.index,section:member.section}
 if(corrected){
  profile.manual_absolute={confirmed_sap_segments:!!useSegments,original_segments:original.nonprismatic_segments,original_assignment:original.nonprismatic_assignment,confirmed_m:defs.map(d=>d.length)}
  if(selected.reference)selected.reference.assignment_source=useSegments?'confirmed_sap_segments_full_clear':'manual_absolute_full_clear'
 }
 return {member:selected.member,profile}
}
// The I side ends at this station. The J side starts here. Do not infer a side from row order.
function sapSegmentSide(review,row){
 if(!row.element)return null
 let before=false,after=false
 for(const r of sapSeriesRows(review.dataset,row)){
  if(r.element!==row.element)continue
  if(r.station<row.station_m-1e-6)before=true
  if(r.station>row.station_m+1e-6)after=true
 }
 return before===after?null:before?'I':'J'
}
function restrictStationResult(result,profile){
 if(!profile?.variable)return
 const card=result.member_compliance
 const reason='SAP · hI = '+sapNum(profile.hI)+' mm · hJ = '+sapNum(profile.hJ)+' mm · Station reference only. Tapered member strength not verified.'
 if(card.status!=='FAIL')card.status='REVIEW_REQUIRED'
 result.overall_status=card.status
 card.scope='PRISMATIC_REFERENCE_AT_STATION';card.summary=reason
 card.blockers=[...(card.blockers||[]),{key:'NONPRISMATIC',reason}]
 result.sap_profile=profile
}
function checkSapData({model,pid,snapshot,dataset,positions}){
 if(!model||!pid||snapshot?.pid!==pid||snapshot.model!==model||dataset?.model!==model||
   dataset.pid!=null&&dataset.pid!==pid||positions?.model!==model||!dataset.rows?.length||
   dataset.rows.some(r=>!snapshot.members?.some(m=>m.frame===r.frame)))throw Error('SAP2000 · Model / PID / Frame mismatch.')
}
// Both readers measure the I–J distance from global joint coordinates in kN–m.
// Recover only missing geometry, never an effective length or a ProgDet ratio.
function sapLengthSnapshot(snapshot,dataset){
 if(snapshot.model!==dataset.model||dataset.units!=='kN_m_C'||snapshot.units?.system!=='kN_m_C')return snapshot
 const lengths=new Map((dataset.members||[]).map(m=>[m.frame,m]))
 return {...snapshot,members:snapshot.members.map(m=>{
  const other=lengths.get(m.frame),geometry=m.data?.geometry
  if(geometry?.length_m>0||!m.data||other?.units_code!==6||!(other.length>0)||!Number.isFinite(other.length))return m
  return {...m,data:{...m.data,geometry:{...geometry,length_m:other.length}}}
 })}
}
// The reducer indexes governing records. Its shortlist must never define the
// selectable stations. Validate the complete source before preparing the job.
function sapReviewDataset(data){
 const dataset=data.envelope?{...data.dataset,rows:data.envelope.sourceRows}:data.dataset
 checkSapData({...data,dataset})
 return dataset
}
// Envelope extrema can be inspected individually, never as simultaneous design demands.
function sapCanDesign(row){
 return row?.concurrency==='concurrent'&&!/^(max|min)$/i.test(String(row.step_type??'').trim())
}
function sapSeriesKey(r){
 return JSON.stringify([r.frame,r.case_kind,r.output_case,r.step_type,r.step_num])
}
// A spacing alone does not specify a brace grid. Show the assumed origin and require review.
function sapInterval(L,lb,x,pattern,side,custom){
 const eps=1e-6
 if(![L,lb,x].every(Number.isFinite)||L<=0||lb<=eps||lb>L+eps||x< -eps||x>L+eps)return null
 if(pattern==='CUSTOM'){
  if(!Number.isFinite(custom)||custom<0||custom+lb>L+eps||x<custom-eps||x>custom+lb+eps)return null
  return {start:custom,origin:'x₀',boundary:false}
 }
 if(Math.abs(lb-L)<=eps)return {start:0,origin:'I–J',boundary:false}
 const last=L-lb
 const inRemainder=Math.floor((x+eps)/lb)*lb>last+eps&&Math.abs(x-Math.round(x/lb)*lb)>eps
 const fromJ=pattern==='J'||(pattern==='AUTO'&&(x>=L-eps||inRemainder))
 const origin=fromJ?'J':'I',d=fromJ?L-x:x
 const n=Math.round(d/lb),onGrid=Math.abs(d-n*lb)<=eps
 const boundary=onGrid&&n>0&&(n+1)*lb<=L+eps
 const before=onGrid&&n>0&&(!boundary||(fromJ?side==='RIGHT':side==='LEFT'))
 const k=before?n-1:onGrid?n:Math.floor(d/lb)
 const start=fromJ?L-(k+1)*lb:k*lb
 if(start< -eps||start>last+eps)return null
 return {start:Math.max(0,start),origin,boundary}
}
function sapSeriesRows(dataset,row){
 const key=sapSeriesKey(row)
 return dataset.rows.filter(r=>sapSeriesKey(r)===key&&r.concurrency===row.concurrency)
  .sort((a,b)=>a.station-b.station)
}
// Resolve the one-sided value from the element continuing into the LTB interval.
// The nearest interior station can itself have records on both sides of a joint.
function sapInwardRows(source,x,direction,tol=1e-6){
 const at=source.filter(r=>Math.abs(r.station-x)<=tol)
 const beyond=source.filter(r=>direction*(r.station-x)>tol)
 const next=direction>0?beyond[0]:beyond.at(-1)
 if(!next)return []
 const neighbors=beyond.filter(r=>Math.abs(r.station-next.station)<=tol)
 return at.filter(r=>neighbors.some(n=>direction>0?sapOrderedPair(r,n):sapOrderedPair(n,r)))
}
function sapSegmentDiagram(review,row,member,lb,start,pattern){
 if(!sapCanDesign(row))throw Error('Cb requires a concurrent SAP diagram.')
 const source=sapSeriesRows(review.dataset,row)
 if(!source.length||source.some(r=>!Number.isFinite(r.station)||!Number.isFinite(r.M3)))throw Error(panelText('Thiếu dữ liệu M33 đồng thời.','Missing concurrent M33 data.'))
 const end=start+lb
 const f=member.ends?.faces
 if(f&&(start<f.i-1e-6||end>f.end+1e-6))throw Error(panelText('Đoạn LTB vượt mặt liên kết. Kiểm tra vị trí giằng hoặc dùng Cb = 1.','LTB interval exceeds support faces. Verify bracing or choose Cb = 1.'))
 if(source.some(r=>r.station< -1e-6||r.station>member.length.value+1e-6))throw Error('SAP station outside I–J.')
 // A physical jump between samples has two valid moments for Mmax.
 // At an interval endpoint use only the element inside the interval.
 const tol=Math.max(1e-6,lb*1e-8),jumps=[],excluded=new Set()
 const boundaries=[]
 for(const [x,direction] of [[start,1],[end,-1]]){
  const at=source.filter(r=>Math.abs(r.station-x)<=tol)
  if(at.length<2)continue
  const inward=sapInwardRows(source,x,direction,tol)
  const same=rows=>rows.every(r=>Math.abs(r.M3-rows[0].M3)<=1e-6)
  let chosen=inward[0]
  const outer=direction>0?(f?.i??0):(f?.end??member.length.value)
  const selected=at.find(r=>r.record_id===row.record_id&&Math.abs(row.station_m-x)<=tol)
  if(selected&&inward.includes(selected))chosen=selected
  if(!chosen||!same(inward)){
   // Never silently take the largest absolute M3 across a connection.
   if(Math.abs(x-outer)<=tol&&selected&&inward.includes(selected))chosen=selected
   else if(!chosen&&same(at))chosen=selected??at[0]
   else throw Error('M33 · '+stationMetres(x)+' m · '+panelText('Không xác định được bản ghi nối vào đoạn LTB. Kiểm tra phần tử và ElmSta.','Cannot identify the element entering this LTB interval. Check ElmSta.'))
  }
  for(const r of at)if(r!==chosen)excluded.add(r)
  boundaries.push({station:x,side:direction>0?'J':'I',element:chosen.element,record_id:chosen.record_id,value:chosen.M3,ids:at.map(r=>r.record_id)})
 }
 for(let i=1;i<source.length;i++){
  const a=source[i-1],b=source[i],x=a.station
  if(Math.abs(x-b.station)>1e-8||x<=start+tol||x>=end-tol||Math.abs(a.M3-b.M3)<=1e-6)continue
  const near=source.filter(r=>Math.abs(r.station-x)<1e-8)
  const left=source.filter(r=>r.station<x-tol).at(-1),right=source.find(r=>r.station>x+tol)
  const hit=[1,2,3].find(k=>Math.abs(x-start-k*lb/4)<=tol)
  if(near.length!==2||!a.element||!b.element||a.element===b.element||hit||
     !left||!right||left.element===right.element||![left,right].every(p=>near.some(r=>r.element===p.element)))
   throw Error('M33 · '+(hit?'M'+hit+'/4 · ':'')+stationMetres(x)+' m · '+panelText('Có nhiều giá trị M33 bên trong đoạn. Kiểm tra hai phía hoặc dùng Cb = 1.','Ambiguous interior M33. Review sides or use Cb = 1.'))
  jumps.push({station:x,values:near.map(r=>r.M3),ids:near.map(r=>r.record_id)})
 }
 const local={...member,unbraced_lengths:{...member.unbraced_lengths,ltb:{value:lb}}}
 const d=review.comboMomentDiagram(review.dataset,row,local,{segmentStart:start,segmentEnd:end,endsBraced:true},source.filter(r=>!excluded.has(r)))
 const records=new Map(source.map(r=>[r.record_id,r]))
 for(const sample of d.source.samples){
  if(sample.method==='linear'&&!sapOrderedPair(...sample.ids.map(id=>records.get(id))))
   throw Error('M33 · '+stationMetres(sample.station)+' m · '+panelText('Kiểm tra ElmSta của hai station nguồn.','Check ElmSta at the two source stations.'))
 }
 d.source.boundaries=boundaries
 d.source.jumps=jumps
 d.md=d.source.samples[4].value
 d.source.brace_pattern=pattern
 d.source.end_moment=d.md
 return d
}
function sapBoundaryChoice(review,row,diagram){
 const edge=diagram.source.boundaries.find(b=>b.ids.includes(row.record_id)&&b.record_id!==row.record_id&&Math.abs(b.station-row.station_m)<=1e-6)
 if(!edge)return null
 const index=review.job.cases.findIndex(r=>r.record_id===edge.record_id&&sapSeriesKey(r)===sapSeriesKey(row)&&sapCanDesign(r))
 return {edge,index}
}
function sapNum(v){return Number.isFinite(v)?threeDecimals(v):'—'}
function sapSideWarning(){
 return panelText('Tiết diện thay đổi đột ngột. Chọn bản ghi SAP đúng phần tử phía I hoặc J tại nút.','Plate step: select a SAP record on the I or J element at this joint.')
}
function stationPacket(review,index,values){
 const {job,prepareSymmetricComponent}=review
 const row=job.cases[index],member=structuredClone(job.members.find(m=>m.frame===row?.frame))
 if(!member||!Number.isFinite(row.station_m)||!sapCanDesign(row))throw Error('Select a concurrent SAP station.')
 for(const key of ['major','minor','ltb']){
  const length=member.unbraced_lengths[key]
  if(length.value!==values[key])Object.assign(length,{value:values[key],source:'manual',manual_fallback:true,status:'provided'})
 }
 const {member:local,profile}=resolveSapProfile(sapSteelMember(member,values.steelConfirmed===true),row,review.stationReferenceMember,values.fullConfirmed===true,sapSegmentSide(review,row),values.absoluteLengths)
 if(profile.ambiguous)throw Error(sapSideWarning())
 if(!(values.minor>0))throw Error('E4 · L22 / Ly required.')
 const options={lz_m:values.minor,lz_source:'declared_Lz_equals_Ly',mappingConfirmed:true,builtUpConfirmed:true,damConfirmed:true,unstiffenedConfirmed:true,cbOneConfirmed:values.basis==='CONSERVATIVE'}
 if(values.pattern==='FACES'&&!options.cbOneConfirmed){
  const f=member.ends?.faces
  if(!f||Math.abs(values.start-f.i)>1e-6||Math.abs(values.ltb-f.clear)>1e-6)throw Error('Face I/J interval mismatch.')
  member.unbraced_lengths.ltb.source='confirmed braced support faces'
 }
 if(!options.cbOneConfirmed)options.momentDiagram=sapSegmentDiagram(review,row,member,values.ltb,values.start,values.pattern)
 if(options.momentDiagram&&sapBoundaryChoice(review,row,options.momentDiagram))
  throw Error(panelText('Chọn bộ nội lực phía trong đoạn LTB.','Select the inward LTB record.'))
 const packet=prepareSymmetricComponent({...job,method:values.method,members:[local]},index,options)
 if(row.provenance?.branch)packet.source.branch=row.provenance.branch
 if(local.steelTrace)packet.source.steel=local.steelTrace
 packet.source.profile=profile
 packet.source.ends=member.ends
 packet.source.trace=sapTrace(sapSeriesRows(review.dataset,row),member)
 return packet
}
/** Length offsets and steel evidence of every member, read from the V2 snapshot. */
function sapPrepareMembers(job,snapshot){
 const members=new Map(snapshot.members.map(m=>[m.frame,m]))
 for(const m of job.members){
  const raw=members.get(m.frame)
  m.ends=sapEndData(raw?.data?.assignments,m.length.value)
  if(m.section_type?.key==='nonprismatic')m.steelEvidence=sapSteelEvidence(m,raw,snapshot)
 }
 return job
}
// Lb = L reaches past the forces between the end offsets: Cb = 1. Otherwise F1-1 from the M33 diagram.
function sapFullOffset(member,lb){
 const f=member?.ends?.faces,L=member?.length?.value
 return !!f&&f.clear<L-1e-6&&Math.abs(lb-L)<=1e-6
}
function sapDefaultBasis(member,lb=member?.unbraced_lengths.ltb.value){
 return sapFullOffset(member,lb)?'CONSERVATIVE':'F11'
}
// Brace interval holding station x, measured from joint I and laid out between the end offsets.
function sapStationSpan(member,x,lb,pattern,side,custom){
 const f=member?.ends?.faces,offset=f?.i??0
 const local=sapInterval(f?.clear??member?.length?.value,lb,x-offset,pattern,side,custom-offset)
 return local?{...local,start:local.start+offset}:null
}
/** The page's calculation of one station: smallest design actions, AISC 360-10 engine, limit of a tapered member. */
function calculateSapStation(module,designActions,input,canonical,method,factors,profile){
 const actions=designActions(input.forces)
 const result=module.calculateIH36010({...input,forces:actions.forces,method,geometry_hash:canonical.geometry_hash},canonical.canonical,factors)
 restrictStationResult(result,profile)
 result.design_actions=actions
 return result
}
return {stationMetres, sapEndData, sapMarks, sapRowMethod, sapMethodConflict, sapStationTag, sapOrderedPair,
sapStationChoices, sapTrace, sapSteelName, sapSteelField, sapSteelEvidence, sapSteelPlan, sapSteelMember,
sapAssignment, sapAbsoluteGap, resolveSapProfile, sapSegmentSide, restrictStationResult, checkSapData,
sapLengthSnapshot, sapReviewDataset, sapCanDesign, sapSeriesKey, sapInterval, sapSeriesRows, sapInwardRows,
sapSegmentDiagram, sapBoundaryChoice, sapNum, sapSideWarning, stationPacket, sapPrepareMembers, sapFullOffset,
sapDefaultBasis, sapStationSpan, calculateSapStation}
}
return {create}
})()
