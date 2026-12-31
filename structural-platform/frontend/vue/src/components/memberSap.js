// Pure I/H station helpers. Parity locked against the standalone page in member-sap.test.js.
function acceptsPanelMessage(event,frame,nonce,opened,origin){
 return Boolean(opened&&nonce&&origin!=='null'&&event.origin===origin&&event.source===frame.contentWindow&&
  event.data?.nonce===nonce&&['gc-ih-v2-ready','gc-ih-v2-data'].includes(event.data.type))
}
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
function checkSapData({model,pid,snapshot,dataset,positions}){
 if(!model||!pid||snapshot?.pid!==pid||snapshot.model!==model||dataset?.model!==model||
   dataset.pid!=null&&dataset.pid!==pid||positions?.model!==model||!dataset.rows?.length||
   dataset.rows.some(r=>!snapshot.members?.some(m=>m.frame===r.frame)))throw Error('SAP2000 · Model / PID / Frame mismatch.')
}
function sapSeriesKey(r){
 return JSON.stringify([r.frame,r.case_kind,r.output_case,r.step_type,r.step_num])
}
function sapCanDesign(row){
 return row?.concurrency==='concurrent'&&!/^(max|min)$/i.test(String(row.step_type??'').trim())
}
function sapReviewDataset(data){
 const dataset=data.envelope?{...data.dataset,rows:data.envelope.sourceRows}:data.dataset
 checkSapData({...data,dataset})
 return dataset
}
export { acceptsPanelMessage, sapRowMethod, sapStationTag, sapSeriesKey, sapOrderedPair, sapStationChoices, sapCanDesign, sapEndData }
export const shapes = { shs_rhs: 'tube', chs: 'pipe', angle: 'angle', circle: 'circular' }
export const axes = { n:'P', mx:'M3', my:'M2', vy:'V2', vx:'V3', torque:'T' }
const positive = n => Number.isFinite(n) && n > 0
const required = n => positive(n) ? n : ''

export function memberReview(data, profile, prepareDesignJob) {
  const dataset = sapReviewDataset(data)
  const {snapshot, positions} = data
  const ids = new Set()
  for (const r of dataset.rows) {
    if (r.record_id == null || ids.has(r.record_id) || !Number.isFinite(r.station))
      throw Error('SAP2000 · Invalid station / duplicate record')
    ids.add(r.record_id)
  }
  // Consume only raw vectors. Reconstruct quarter points from audited adjacent pairs.
  const job = prepareDesignJob({snapshot,dataset,positions:{...positions,data:[]},referenceLengthConfirmed:true})
  const members = new Map()
  for (const m of job.members) {
    if (!shapes[profile] || m.section_type?.key !== shapes[profile]) continue
    const raw = snapshot.members.find(x=>x.frame===m.frame)
    m.ends = sapEndData(raw.data?.assignments,m.length.value)
    m.dimensions = snapshot.sections[m.section]?.dimensions_mm ?? {}
    members.set(m.frame,m)
  }
  job.cases = job.cases.filter(r=>members.has(r.frame))
  if (!job.cases.length) throw Error('SAP2000 · No matching Frame / Không có Frame phù hợp · '+shapes[profile])
  return {model:job.model,pid:job.pid,combinationMethods:data.combinationMethods,times:job.source_times,members,originals:new Map(dataset.rows.map(r=>[r.record_id,r])),
    rows:sapStationChoices(job,dataset),excluded:job.members.length-members.size}
}
export function canUse(r) {
  return sapCanDesign(r) && Object.values(axes).every(k=>Number.isFinite(r.forces[k]))
}
export function memberInput(review,profile,index,method) {
  const row=review.rows[index], m=review.members.get(row?.frame)
  if (!canUse(row) || m?.section_type?.key!==shapes[profile] || !['LRFD','ASD'].includes(method))
    throw Error('SAP2000 · Invalid record / section / method')
  const conflict=sapMethodConflict(review,row,method)
  if (conflict) throw Error('SAP2000 · Combination / design method mismatch · Tổ hợp không khớp phương pháp · '+conflict)
  const {t3_mm:h,t2_mm:b,tf_mm:tf,tw_mm:tw}=m.dimensions
  const equal=positive(tf)&&positive(tw)&&Math.abs(tf-tw)<1e-6
  if (['angle','shs_rhs'].includes(profile)&&positive(tf)&&positive(tw)&&!equal)
    throw Error('tf ≠ tw · Uniform thickness required / Yêu cầu chiều dày đều')
  const values={fy:required(m.material.value?.Fy_MPa),fu:required(m.material.value?.Fu_MPa),ae:''}
  const mm=v=>positive(v?.value)&&v.unit==='m'?v.value*1000:''
  const lengths=m.unbraced_lengths
  if(profile==='angle') Object.assign(values,{depth:required(h),width:required(b),thickness:equal?tf:'',lb:mm(lengths.ltb),length:mm(m.length)})
  else {
    Object.assign(values,{klx:mm(lengths.major),kly:mm(lengths.minor)})
    if(profile==='shs_rhs') Object.assign(values,{height:required(h),width:required(b),tn:equal?tf:''})
    else values.diameter=required(h)
    if(profile==='chs') Object.assign(values,{tn:required(tw),length:mm(m.length),lv:''})
  }
  for(const [key,local] of Object.entries(axes)) values[key]=row.forces[local]
  return {values,source:{model:review.model,pid:review.pid,times:review.times,section:m.section,material:m.material_name,
    frameLength:m.length,overwrites:lengths,method,axes,row}}
}
