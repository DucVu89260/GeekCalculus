<script setup>
import { computed, reactive, ref } from 'vue'
import { solveDeckBeam } from '../deckslab/beamAnalysis.js'
import {beamForceExtrema} from '../deckslab/beamForceExtrema.js'
import {assembleStageUniformLoad,constructionDefaultLoads,serviceDefaultLoads} from '../deckslab/stageLoadCases.js'
import {calculateFactoredStageLoad,defaultDesignFactors} from '../deckslab/designStageActions.js'
import DeckBeamDiagrams from './DeckBeamDiagrams.vue'
import DeckLoadEnvelopeDiagrams from './DeckLoadEnvelopeDiagrams.vue'
import DeckStageStrengthChecks from './DeckStageStrengthChecks.vue'
import DeckAutomaticResistancePanel from './DeckAutomaticResistancePanel.vue'
import DeckFinalDesignSummary from './DeckFinalDesignSummary.vue'
import {deckStatus,deckMessage} from '../deckslab/deckMessages.js'
import {deckCompleteChecks} from '../deckslab/deckCompleteChecks.js'
import {envelopeDeckStage} from '../deckslab/loadPatternEnvelope.js'
import {screenDeckResistance} from '../deckslab/deckResistanceScreen.js'
import {namedDeckLoadCases,designDeckComboEnvelope} from '../deckslab/namedLoadCombos.js'
const props = defineProps({
  locale: { type: String, default: 'vi' },
  dead: { type: Object, required: true },
  validDead: { type: Boolean, default: true },
  profile: { type: Object, required: true },
  geometry: { type: Object, default: null },
})
const analysisCases = reactive({construction:'wet',service:'serviceTotal'})
const analysisEnabled = ref(true)
const criticalSelect=reactive({construction:'Mmax',service:'Mmax'})
const selectedPatternId=reactive({construction:null,service:null})
const selectedNamedCase=reactive({construction:'D',service:'D'})
// Explicitly choose the stage shown immediately below the buttons.
// Do not navigate (hash routing) or rely on scrollIntoView.
const diagramPreviewStage=ref(null)
const designStage=ref('construction')
const resistanceReports=reactive({construction:null,service:null})
function captureResistance(stage,data){resistanceReports[stage]=data}
function selectDesignStage(stage){if(['construction','service'].includes(stage))designStage.value=stage}
defineExpose({selectDesignStage})
const showQualifiedManual=ref(false)
function showStageDiagram(stageKey) {
  if(stageKey!=='construction' && stageKey!=='service') return
  analysisEnabled.value=true
  diagramPreviewStage.value=stageKey
}
const patternLabel=c=>`${c.comboId} · P${String(c.patternId).padStart(2,'0')} · ${deckMessage(props.locale,c.patternName)} (q: ${c.loadsKnM.map(q=>q.toFixed(3)).join(' / ')} kN/m${c.pointLoad?`, P = ${c.pointLoad.PKn.toFixed(3)} kN`:''})`
const comboName=e=>deckMessage(props.locale,e?.comboName)||'—'
const stageStrengthInputs=reactive({
 construction:{
   confirmed:false,sourceReference:'',FyMPa:275.000,
   effectiveSPositiveMm3PerM:null,effectiveSNegativeMm3PerM:null,phiB:0.900,
   shearAvailableKnPerM:null,shearResistanceQualified:false
 },
 service:{
   confirmed:false,sourceReference:'',
   positiveMomentKnMPerM:null,negativeMomentKnMPerM:null,shearKnPerM:null,
   negativeMomentRebarVerified:false
 }
})
const capacities=reactive({
 construction:{momentPositiveKnMPerM:null,momentNegativeKnMPerM:null,shearKnPerM:null,sourceReference:'',confirmed:false},
 service:{momentPositiveKnMPerM:null,momentNegativeKnMPerM:null,shearKnPerM:null,sourceReference:'',confirmed:false},
})
function updateCapacity(stage,key,raw){capacities[stage][key]=raw===''?null:Number(raw)}
const criteria=computed(()=>[{key:'Mmax',label:L('M dương lớn nhất','Maximum positive M')},{key:'Mmin',label:L('M âm lớn nhất','Maximum negative M')},{key:'Vabs',label:L('|V| lớn nhất','Maximum |V|')}])
const designFactors=reactive({construction:{...defaultDesignFactors.construction},service:{...defaultDesignFactors.service}})
const count = ref(6)
const spans = reactive([2.25, 2.25, 2.25, 2.25, 2.25, 2.25])
const supportWidth = ref(150)
const constructionShored = ref(false)
const stages = reactive({
  construction: {...constructionDefaultLoads},
  service: {...serviceDefaultLoads,col:0.5,mell:18},
})
const labels = {
 vi: {
   title: '03 · Sơ đồ nhịp', loadTitle: '04 · Tải trọng theo giai đoạn',
   count: 'Số nhịp', width: 'Bề rộng gối (mm)', shores: 'Chống tạm khi thi công',
   construction: 'Thi công', service: 'Sử dụng',
   dead: 'D — Tĩnh tải tự tính (chỉ đọc)', steel: 'Tôn',
   concrete: 'Bê tông', reinforcement: 'Lưới thép / phụ tải theo %',
   col: 'COL — Tải treo sàn', mell: 'MELL — Hoạt tải sàn',
   constructionLive: 'L_CONST — Khi đổ BT (20 psf tối thiểu)', constructionPoint: 'P_CONST — Tải tập trung thi công trên 1 m bề rộng (150 lb/ft tối thiểu)', prePourLive: 'L_PREPOUR — Chưa đổ BT (50 psf tối thiểu)', equipment: 'E_CONST — Tải thiết bị thi công',
   otherDead: 'D_EXTRA — Tĩnh tải bổ sung', point: 'CONCEN — Tải tập trung điểm',
   line: 'CONCEN — Tải đường', loading: 'Tải trọng phân bố đều',
   deferred: 'Tải tập trung khi sử dụng và tải đường chưa được tính.',
   noSolver: 'Nội lực đàn hồi cho 1–6 nhịp, tải phân bố đều và tải tập trung khi thi công. Nhịp và gối dùng cho cả hai giai đoạn.',
   invalid: 'Kiểm tra chiều dài các nhịp (> 0) và bề rộng gối.',
   notes: 'Lưu ý: tải trọng hai giai đoạn độc lập. Không tự cộng hoạt tải thi công vào hoạt tải sử dụng.',
   copy: 'Sao chép JSON đầu vào', copied: 'Đã sao chép JSON', copyFail: 'Không thể sao chép — kiểm tra trình duyệt.',
   analysis: '05 · Nội lực đàn hồi M, N, V', solver: 'Phương pháp độ cứng',
   run: 'Hiển thị nội lực sơ bộ', active: 'Phân tích đang bật', unsupported: 'Không phù hợp chế độ công thức nhanh',
   warningAnalysis: 'Hệ số tải trọng có thể sửa. Tải thay đổi được đặt bất lợi trên 1–6 nhịp. Chưa xét trình tự đổ bê tông thực tế và gối đàn hồi.',
   noAxial: 'N = 0 kN vì mô hình dầm 1D chỉ có tải trọng đứng; nếu có tải dọc thì phải dùng mô hình khác.',
   selectedCase: 'Trường hợp tải', stageAll: 'Toàn bộ tải phân bố của giai đoạn', onlyDead: 'D tự tính', onlyLive: 'MELL / Hoạt tải',
   forceNote: 'Quy ước: M dương võng xuống (sagging), V lấy dấu tại đầu trái nhịp, R hướng lên. Đơn vị nội lực tính cho dải sàn rộng 1 m.',
   notComputed: 'Chưa có kết quả nội lực; cần bật phân tích và cung cấp dữ liệu hợp lệ.',
   standardDefaults: 'Mặc định SDI: bê tông ướt + 20 psf (0.960 kN/m²), tôn trần + 50 psf (2.400 kN/m²), hoặc 150 lb/ft (2.190 kN trên dải 1 m). Ba trường hợp là phương án thay thế, không cộng đồng thời.',
   prePour: 'Tôn chưa đổ bê tông + 50 psf (dùng riêng)', pointCase: 'Bê tông ướt + tải tập trung 150 lb/ft (dùng riêng)',
   noPoint: 'Tải tập trung P_CONST thay cho hoạt tải phân bố khi đổ bê tông (tổ hợp C-POINT), không cộng.',
 },
 en: {
   title: '03 · Structural span model', loadTitle: '04 · Stage-specific loads',
   count: 'Span count', width: 'Support bearing width (mm)', shores: 'Temporary construction shoring',
   construction: 'Construction', service: 'Service',
   dead: 'D — Calculated dead load (read only)', steel: 'Steel deck',
   concrete: 'Concrete', reinforcement: 'Mesh / percentage allowance',
   col: 'COL — Suspended dead load', mell: 'MELL — Floor live load',
   constructionLive: 'L_CONST — With wet concrete (20 psf minimum)', constructionPoint: 'P_CONST — Concentrated construction load per 1 m width (150 lb/ft minimum)', prePourLive: 'L_PREPOUR — Bare deck (50 psf minimum)', equipment: 'E_CONST — Construction equipment load',
   otherDead: 'D_EXTRA — Additional dead load', point: 'CONCEN — Point load',
   line: 'CONCEN — Line load', loading: 'Uniform loading',
   deferred: 'Service point loads and line loads are recorded only and not analyzed.',
   noSolver: 'Elastic analysis of 1–6 spans under uniform load and the concentrated construction load. Spans and supports apply to both stages.',
   invalid: 'Provide positive span lengths and nonnegative support width.',
   notes: 'Construction and service loads remain separate; do not carry construction live loads into service automatically.',
   copy: 'Copy input JSON', copied: 'Input JSON copied', copyFail: 'Clipboard unavailable.',
   analysis: '05 · Elastic internal actions M, N, V', solver: 'Solver · Stiffness method',
   run: 'Show preliminary analysis', active: 'Analysis enabled', unsupported: 'Quick reference not applicable',
   warningAnalysis: 'Editable LRFD factors with 1–6 span ON/OFF variable-load envelope. Construction patterns approximate staged wet concrete; true sequential pouring, support flexibility and other load combinations remain unverified.',
   noAxial: 'N = 0 kN because the 1D model has vertical loads only.',
   selectedCase: 'Load case', stageAll: 'All uniform stage loads', onlyDead: 'Calculated D', onlyLive: 'MELL / Live',
   forceNote: 'Positive M is sagging; V uses left-end span sign; reactions are upward. Values are for a 1 m slab strip.',
   notComputed: 'No internal actions until analysis is enabled with valid inputs.',
   standardDefaults: 'SDI defaults: wet concrete + 20 psf (0.960 kN/m²), bare deck + 50 psf (2.400 kN/m²), OR 150 lb/ft (2.190 kN on a 1 m strip). Alternative cases; never sum all three.',
   prePour: 'Bare deck + 50 psf (separate case)', pointCase: 'Wet concrete + 150 lb/ft point load (separate case)',
   noPoint: 'P_CONST replaces the uniform placement live load (combination C-POINT); the two are not added.',
 },
}
const vi=computed(()=>props.locale==='vi')
const L=(viText,enText)=>vi.value?viText:enText
const reasonOf=r=>r.reason?deckMessage(props.locale,r.reason):deckStatus(props.locale,r.status)
const loadedSpans=c=>c.activeSpans.map((on,i)=>on?'L'+(i+1):null).filter(Boolean).join(', ')||L('không nhịp nào','none')
const t = key => labels[props.locale]?.[key] || labels.en[key] || key
// Each phase has its own data schema; no duplicated service loads in construction.
// Construction point load is active (C-POINT). Service point and line fields stay hidden.
const fieldGroups = {
 construction:[
  {key:'constructionLive',unit:'kN/m²',source:'ANSI/SDI C-2017 §2.4; FDDM2 §2.1; Appendix 1 Figure 1 · w_lc ≥ 20 psf (0.960 kN/m²), wet concrete'},
  {key:'prePourLive',unit:'kN/m²',source:'ANSI/SDI C-2017 §2.4; FDDM2 §2.1 · w_cdl ≥ 50 psf (2.400 kN/m²), bare deck'},
  {key:'equipment',unit:'kN/m²',source:'Project-specific equipment loading; not included in the SDI 20 psf minimum'},
  {key:'otherDead',unit:'kN/m²',source:'Construction-only additional dead load; must not duplicate deck, concrete, or mesh in D'},
  {key:'point',unit:'kN',source:'ANSI/SDI C-2017 §2.4; Appendix 1 Figure 1 · P_lc = 150 lb/ft width ≈ 2.190 kN / 1 m strip, replaces w_lc'},
  {key:'line',unit:'kN/m',source:'Project-specific line load; location/distribution solver pending'},
 ],
 service:[
  {key:'col',unit:'kN/m²',source:'Project-specific suspended permanent load; ASCE 7 dead load classification'},
  {key:'otherDead',unit:'kN/m²',source:'Finishes / screed / waterproofing / miscellaneous permanent load, excluding COL'},
  {key:'mell',unit:'kN/m²',source:'Occupancy-dependent floor live load; select from applicable ASCE 7 / building code'},
  {key:'point',unit:'kN',source:'Project-specific service point load; solver pending'},
  {key:'line',unit:'kN/m',source:'Project-specific service line load; solver pending'},
 ],
}
const factorRows=computed(()=>vi.value?{
  construction:[['deck','γD,deck · Tôn'],['concrete','γD,wet · Bê tông ướt'],['mesh','γD,mesh · Lưới thép, phụ kiện'],['constructionLive','γL,const · Hoạt tải khi đổ bê tông'],['point','γP,const · Tải tập trung thi công'],['prePourLive','γL,prepour · Hoạt tải trên tôn trần'],['equipment','γL,equip · Thiết bị'],['otherDead','γD,const · Tĩnh tải thi công khác']].map(([key,label])=>({key,label})),
  service:[['dead','γD · Tôn + bê tông + lưới thép'],['col','γCOL · Tải treo'],['otherDead','γSDL · Tĩnh tải hoàn thiện'],['live','γL · Hoạt tải sử dụng']].map(([key,label])=>({key,label})),
}:{
  construction:[
    {key:'deck',label:'γD,deck · Steel deck'},
    {key:'concrete',label:'γD,wet · Wet concrete'},
    {key:'mesh',label:'γD,mesh · Mesh / allowance'},
    {key:'constructionLive',label:'γL,const · Wet placement live'},
    {key:'point',label:'γP,const · Concentrated construction load'},
    {key:'prePourLive',label:'γL,prepour · Bare-deck live'},
    {key:'equipment',label:'γL,equip · Equipment (provisional)'},
    {key:'otherDead',label:'γD,const · Additional construction dead'},
  ],
  service:[
    {key:'dead',label:'γD · Deck + concrete + mesh'},
    {key:'col',label:'γCOL · Suspended dead'},
    {key:'otherDead',label:'γSDL · Superimposed dead'},
    {key:'live',label:'γL · Occupancy live'},
  ],
})
const factorReference=computed(()=>vi.value?{
 construction:'ANSI/SDI C-2017 §2.4.A: 1.6 bê tông ướt + 1.2 tôn + 1.4 hoạt tải thi công (phân bố hoặc tập trung P); 1.2 tôn + 1.4 hoạt tải trên tôn trần.',
 service:'ASCE 7-16 §2.3.1: 1.4D và 1.2D + 1.6L. Tải treo và hoàn thiện thuộc D.',
}:{
 construction:'ANSI/SDI C-2017 §2.4: 1.6 wet concrete + 1.2 steel deck + 1.4 construction live (uniform, or concentrated P); 1.2 deck + 1.4 bare-deck live. Additional dead/mesh/equipment require project review.',
 service:'ASCE 7-16 §2.3.1 gravity template: 1.2D + 1.6L. COL and SDL are classified as D. This is not the full load-combination envelope.',
})
function setFactor(stageKey,key,raw) {
  designFactors[stageKey][key]=raw===''?NaN:Number(raw)
}
const caseOptions = computed(()=>vi.value?{
 construction:[{value:'wet',label:'Bê tông ướt + hoạt tải phân bố'},{value:'bare',label:'Tôn trần + hoạt tải phân bố'},{value:'dead',label:'Chỉ tĩnh tải tự tính'}],
 service:[{value:'serviceTotal',label:'D + COL + SDL + MELL (không hệ số)'},{value:'dead',label:'Chỉ D + COL + SDL'},{value:'live',label:'Chỉ MELL'}],
}:{
 construction:[
   {value:'wet',label:'Wet concrete + construction uniform live load'},
   {value:'bare',label:'Bare steel deck + pre-pour uniform live load'},
   {value:'dead',label:'Calculated D only'},
 ],
 service:[
   {value:'serviceTotal',label:'D + COL + SDL + MELL (unfactored)'},
   {value:'dead',label:'D + COL + SDL only'},
   {value:'live',label:'MELL only'},
 ],
})
const stageSourceUrl='https://sdi.org/wp-content/uploads/2024/03/FDDM2-072623.pdf'
const visibleSpans = computed(() => spans.slice(0, Number(count.value)))
const validSpans = computed(() => visibleSpans.value.every(v => Number.isFinite(v) && v > 0) && Number.isFinite(supportWidth.value) && supportWidth.value >= 0)
const spanTotal = computed(() => visibleSpans.value.reduce((sum,v) => sum + (Number(v) || 0),0))
const xPositions = computed(() => {
  if (!validSpans.value || spanTotal.value <= 0) return []
  const points = [32]
  for (const L of visibleSpans.value) points.push(points.at(-1) + Number(L)/spanTotal.value * 636)
  return points
})
const pointBetween = i => (xPositions.value[i] + xPositions.value[i+1]) / 2
const dTotal = computed(() => Number(props.dead.steel || 0) + Number(props.dead.concrete || 0) + Number(props.dead.reinforcement || 0))
function setSpan(index, raw) { spans[index] = raw === '' ? NaN : Number(raw) }
function setLoad(stageKey, key, raw) { stages[stageKey][key] = raw === '' ? 0 : Number(raw) }
const visibleFields = key => fieldGroups[key].filter(row => row.key !== 'line' && !(key === 'service' && row.key === 'point'))
const loadLabel = (stageKey,fieldKey) => {
 if(fieldKey==='otherDead') return stageKey==='construction'
   ? L('D_CONST — Tĩnh tải thi công bổ sung','D_CONST — Additional construction dead load')
   : L('SDL — Tĩnh tải hoàn thiện','SDL — Superimposed dead load (finishes / miscellaneous)')
 if(fieldKey==='point') return t('constructionPoint')
 return t(fieldKey)
}
const loadsValid = computed(() => Object.values(stages).every(data => Object.values(data).every(v => Number.isFinite(v) && v >= 0)))
const f = v => Number.isFinite(v) ? v.toFixed(3) : '—'
// All stage results are computed independently. Input stage tab does not control the displayed results.
const analysisFor = stageKey => {
  if (!analysisEnabled.value) return {status:'NOT_ENABLED'}
  if (!props.validDead || !validSpans.value || !loadsValid.value)
    return {status:'INVALID_INPUT',reason:'Check deck geometry, spans and load inputs.'}
  if (stageKey==='construction' && constructionShored.value)
    return {status:'NOT_APPLICABLE',reason:'Shored construction load path and support model not yet implemented.'}
  try {
    const characteristic=assembleStageUniformLoad(stageKey,analysisCases[stageKey],props.dead,stages[stageKey])
    if(characteristic.status!=='SUPPORTED')return characteristic
    const design=calculateFactoredStageLoad(stageKey,analysisCases[stageKey],
      props.dead,stages[stageKey],designFactors[stageKey])
    if(design.status!=='SUPPORTED')return design
    const spansM=visibleSpans.value
    const nominal=solveDeckBeam({spansM,loadsKnM:spansM.map(()=>characteristic.uniformLoadKnM2)})
    const factored=solveDeckBeam({spansM,loadsKnM:spansM.map(()=>design.designKnM2)})
    const envelope=designDeckComboEnvelope({spansM,stage:stageKey,dead:props.dead,loads:stages[stageKey],factors:designFactors[stageKey]})
    if(envelope.status!=='ENVELOPE_ANALYSIS')return envelope
    const namedCases=namedDeckLoadCases(stageKey,props.dead,stages[stageKey],spansM)
    const namedCase=namedCases.find(c=>c.name===selectedNamedCase[stageKey])||namedCases[0]
    const governing=envelope.governing[criticalSelect[stageKey]]
    const selected=envelope.cases.find(c=>c.caseId===governing.caseId)||envelope.cases[0]
    const screening=screenDeckResistance(envelope,capacities[stageKey])
    const selectedPattern=envelope.listedCases.find(c=>c.caseId===selectedPatternId[stageKey])||selected
    return {...factored,extrema:envelope.governing,envelope,screening,namedCases,namedCase,
      criticalPattern:selected,selectedPattern,criticalCriterion:criticalSelect[stageKey],
      design,characteristic:{...nominal,extrema:beamForceExtrema(nominal)},
      loadCase:analysisCases[stageKey],
      uniformLoadKnM2:design.designKnM2,
      nominalLoadKnM2:characteristic.uniformLoadKnM2,
      loadTerms:Object.fromEntries(design.parts.map(p=>[p.key,p.designKnM2]))}
  } catch(err){return {status:'INVALID_INPUT',reason:err.message}}
}
const stageResults=computed(()=>({
  construction:analysisFor('construction'),
  service:analysisFor('service'),
}))
const fExt=(item)=>item? f(item.value)+' · L'+item.span+' @ X='+f(item.globalXM)+' m · '+comboName(item)+' / '+(deckMessage(props.locale,item.patternName)||'—'):'—'
const calculationInput=computed(()=>({
  profile:props.profile,geometry:props.geometry,spansM:[...visibleSpans.value],supportWidthMm:Number(supportWidth.value),shored:constructionShored.value,
  dead:props.dead,loads:{construction:{...stages.construction},service:{...stages.service}},factors:designFactors,
  envelopes:{construction:stageResults.value.construction.envelope,service:stageResults.value.service.envelope},
  forms:{construction:resistanceReports.construction?.form,service:resistanceReports.service?.form},
}))
const calculation=computed(()=>{try{return deckCompleteChecks(calculationInput.value)}catch{return null}})
const copyStatus = ref('')
async function copyInput() {
  const snapshot = {
    version: 'deckslab-input-v1',
    spansM: visibleSpans.value,
    supportWidthMm: supportWidth.value,
    shoredDuringConstruction: constructionShored.value,
    deadAutoKnM2: props.validDead ? { ...props.dead, total: dTotal.value } : null,
    loads: JSON.parse(JSON.stringify(stages)),
    solverMode: 'solver',
    analysisCase: {...analysisCases},
    designFactors:JSON.parse(JSON.stringify(designFactors)),
    criticalCriterion: {...criticalSelect},
    selectedPatternId: {...selectedPatternId},
    selectedNamedCase: {...selectedNamedCase},
    resistanceInputs:JSON.parse(JSON.stringify(capacities)),
    qualifiedStrengthInputs:JSON.parse(JSON.stringify(stageStrengthInputs)),
    factorBasis:'LRFD SDI C-2017 §2.4 / ASCE 7-16 §2.3.1 simplified gravity',
    concentratedLoadStatus: {construction:'ACTIVE_C_POINT',service:'RESERVED_NOT_ACTIVE'},
    analysisStatus: {construction:stageResults.value.construction.status,service:stageResults.value.service.status},
    // Point-load placements are numerous: export the listed cases, not every placement.
    analysisResult: Object.fromEntries(['construction','service'].map(k=>{
      const r=stageResults.value[k]
      return [k,r.status==='PRELIMINARY_ANALYSIS'?{...r,envelope:{...r.envelope,cases:r.envelope.listedCases,listedCases:undefined}}:null]
    })),
  }
  if (!validSpans.value || !loadsValid.value || !props.validDead) { copyStatus.value = t('invalid'); return }
  try {
    await navigator.clipboard.writeText(JSON.stringify(snapshot,null,2))
    copyStatus.value = t('copied')
  } catch { copyStatus.value = t('copyFail') }
}
</script>
<template>
  <section class="deck-stage-setup">
    <section id="deckslab-spans" class="stage-panel">
      <div class="header-line"><h3>{{ t('title') }}</h3><span class="muted"><template v-if="vi">1–6 NHỊP · ĐÀN HỒI</template><template v-else>1–6 SPANS · ELASTIC PREVIEW</template></span></div>
      <div class="span-fields">
        <label>{{ t('count') }}
          <select v-model.number="count"><option v-for="n in 6" :key="n" :value="n">{{ n }}</option></select>
        </label>
        <label>{{ t('width') }} <input v-model.number="supportWidth" type="number" min="0" step="1" /></label>
        <label class="shores"><input v-model="constructionShored" type="checkbox" /> {{ t('shores') }}</label>
        <label v-for="n in count" :key="n">L{{ n }} (m)
          <input :value="spans[n-1]" type="number" min="0.01" step="any" @input="setSpan(n-1,$event.target.value)" />
        </label>
      </div>
      <div class="diagram">
        <svg v-if="validSpans" viewBox="0 0 700 140" role="img" :aria-label="String(count)+L(' nhịp',' spans')">
          <line x1="32" y1="58" x2="668" y2="58" stroke="#234e76" stroke-width="5" stroke-linecap="round" />
          <template v-for="(x,i) in xPositions" :key="'support-'+i">
            <path :d="`M${x} 65 l-11 17 h22 Z`" fill="#adc0d1" stroke="#285778" stroke-width="1.4" />
            <line :x1="x-13" y1="86" :x2="x+13" y2="86" stroke="#637f98" stroke-width="2"/>
            <text :x="x" y="109" font-size="11" fill="#53728a" text-anchor="middle">S{{i+1}}</text>
          </template>
          <text v-for="(L,i) in visibleSpans" :key="'span-'+i" :x="pointBetween(i)" y="38" fill="#21435f" font-size="13" text-anchor="middle">L{{i+1}} = {{L}} m</text>
          <text x="350" y="132" font-size="12" text-anchor="middle" fill="#697f95">ΣL = {{spanTotal.toFixed(3)}} m</text>
        </svg>
        <p v-else role="alert" class="danger">{{t('invalid')}}</p>
      </div>
      <p class="notice">{{t('noSolver')}}</p>
    </section>
    <section id="deckslab-loads" class="stage-panel">
      <div class="header-line"><h3>{{t('loadTitle')}}</h3><span class="muted">kN/m² · kN · kN/m</span></div>

      <h4>{{t('dead')}}</h4>
      <div class="dead-grid">
        <div><small>{{t('steel')}}</small><strong>{{validDead ? Number(dead.steel || 0).toFixed(3) : '—'}}</strong></div>
        <div><small>{{t('concrete')}}</small><strong>{{validDead ? Number(dead.concrete || 0).toFixed(3) : '—'}}</strong></div>
        <div><small>{{t('reinforcement')}}</small><strong>{{validDead ? Number(dead.reinforcement || 0).toFixed(3) : '—'}}</strong></div>
        <div><small>Σ D (kN/m²)</small><strong>{{validDead ? dTotal.toFixed(3) : '—'}}</strong></div>
      </div>
      <div class="stage-load-columns">
        <section v-for="stageKey in ['construction','service']" :key="stageKey" class="load-stage-column"
          :aria-label="t(stageKey)">
          <div class="load-column-heading">
            <h4>{{stageKey==='construction'?L('Giai đoạn thi công','Construction Stage'):L('Giai đoạn sử dụng','Service Stage')}}</h4>
            <span>{{stageKey==='construction'?L('Tôn làm cốp pha','Steel deck as formwork'):L('Sàn liên hợp','Composite deck–slab')}}</span>
          </div>
          <div class="load-stage-fields">
            <label v-for="row in visibleFields(stageKey)" :key="stageKey+'-'+row.key">
              <span class="field-caption">{{loadLabel(stageKey,row.key)}}</span>
              <span class="unit">{{row.unit}}</span>
              <input :value="stages[stageKey][row.key]" type="number" min="0" step="0.001"
                :aria-label="loadLabel(stageKey,row.key)"
                @input="setLoad(stageKey,row.key,$event.target.value)" />
              <small v-if="stageKey==='construction' && ['constructionLive','prePourLive','point'].includes(row.key)"
                class="load-reference">{{row.source}}
                <a :href="stageSourceUrl" target="_blank" rel="noopener noreferrer"><template v-if="vi">Tài liệu SDI FDDM2</template><template v-else>SDI FDDM2 reference</template></a>
              </small>
            </label>
          </div>
          <p class="stage-hint" v-if="stageKey==='construction'">
            <template v-if="vi">20 psf khi đổ bê tông, 50 psf trên tôn trần và tải tập trung 150 lb/ft là ba trường hợp riêng, không cộng. Giá trị 150 lb/ft lấy từ nguồn gián tiếp, cần đối chiếu với SDI C-2017.</template><template v-else>Wet-concrete 20 psf, pre-pour 50 psf and the 150 lb/ft concentrated load are alternative cases, not additive loads. The 150 lb/ft value comes from an indirect source; check it against SDI C-2017.</template>
          </p>
          <p class="stage-hint" v-else>
            <template v-if="vi">COL là tải treo cố định, SDL là hoàn thiện và tĩnh tải khác. Không tính trùng.</template><template v-else>COL applies to permanent suspended systems; SDL covers floor finishes and other permanent loads. Do not double-count.</template>
          </p>
          <div class="factors">
            <div class="factor-heading"><strong><template v-if="vi">LRFD · Hệ số tải trọng (có thể sửa)</template><template v-else>LRFD · Load factors (editable)</template></strong><small>{{factorReference[stageKey]}}</small></div>
            <div class="factor-input-grid">
              <label v-for="item in factorRows[stageKey]" :key="stageKey+'-'+item.key">
                <span>{{item.label}}</span>
                <input type="number" min="0" step="0.001" :value="designFactors[stageKey][item.key]"
                  :aria-label="item.label" @input="setFactor(stageKey,item.key,$event.target.value)"/>
              </label>
            </div>
          </div>
        </section>
      </div>
      <p class="pending-concen"><template v-if="vi"><strong>Tải tập trung khi sử dụng và tải đường:</strong> chưa tính trong phiên bản này.</template><template v-else><strong>Service point loads and line loads:</strong> not analyzed in this version.</template></p>
      <p v-if="!validDead" class="danger" role="alert"><template v-if="vi">Hình học tôn không hợp lệ, chưa tính được tĩnh tải.</template><template v-else>Invalid deck profile — calculated dead load unavailable.</template></p>
      <p v-if="!loadsValid" class="danger" role="alert"><template v-if="vi">Tải trọng phải là số không âm.</template><template v-else>Load inputs must be nonnegative finite numbers.</template></p>
      <details class="load-explanations">
        <summary><template v-if="vi">Giải thích tải trọng <span class="closed-note">Bấm để mở</span></template><template v-else>Load Explanations — Construction &amp; Service <span class="closed-note">Click to expand</span></template></summary>
        <div class="load-explanation-grid">
          <section>
            <template v-if="vi"><h4>Giai đoạn thi công</h4></template><template v-else><h4>Construction Stage</h4></template>
            <p><template v-if="vi"><strong>D — Tĩnh tải tự tính:</strong> tôn, bê tông ướt và cốt thép. Trước khi đổ chỉ có tôn.</template><template v-else><strong>D — Calculated dead load:</strong> Steel deck, wet concrete and reinforcement/allowance. Steel deck alone applies before concrete placement; wet-concrete D applies during pouring.</template></p>
            <p><template v-if="vi"><strong>L_CONST — Hoạt tải khi đổ bê tông:</strong> tối thiểu 20 psf (0.960 kN/m²).</template><template v-else><strong>L_CONST — Wet-concrete construction live load:</strong> Minimum 20 psf (approximately 0.960 kN/m²), representing ordinary personnel and activities while placing wet concrete.</template> <a :href="stageSourceUrl" target="_blank" rel="noopener noreferrer">SDI FDDM2 §2.1</a>; ANSI/SDI C-2017 §2.4.</p>
            <p><template v-if="vi"><strong>L_PREPOUR — Hoạt tải trên tôn trần:</strong> tối thiểu 50 psf (2.400 kN/m²), trường hợp riêng, không cộng với lúc đổ bê tông.</template><template v-else><strong>L_PREPOUR — Bare deck construction live load:</strong> Minimum 50 psf (approximately 2.400 kN/m²), for construction use before concrete is placed. This is an alternative to the wet-concrete scenario, not an additional simultaneous load.</template></p>
            <p><template v-if="vi"><strong>E_CONST — Thiết bị:</strong> tải thực tế theo biện pháp thi công, tránh tính trùng với hoạt tải thi công.</template><template v-else><strong>E_CONST — Construction equipment:</strong> Actual equipment action from the construction method; verify footprint, distribution and whether it already replaces or overlaps the standard construction live load.</template></p>
            <p><template v-if="vi"><strong>D_CONST — Tĩnh tải thi công bổ sung:</strong> phần chưa có trong D.</template><template v-else><strong>D_CONST — Additional construction dead:</strong> Fixed temporary construction items not included in the calculated D. Do not count the same steel, concrete or reinforcement twice.</template></p>
            <p><template v-if="vi"><strong>P_CONST — Tải tập trung thi công:</strong> 150 lb/ft bề rộng tôn, tương đương 2.190 kN trên dải 1 m. Thay cho 20 psf, không cộng. P được đặt tại mỗi 1/20 chiều dài nhịp để tìm vị trí bất lợi. Giá trị lấy từ nguồn gián tiếp.</template><template v-else><strong>P_CONST — Concentrated construction load:</strong> 150 lb per foot of deck width, or 2.190 kN on a 1 m strip. It replaces the 20 psf load and is not added to it. P is placed at every 1/20 of each span to find the adverse position. The value comes from an indirect source.</template></p>
          </section>
          <section>
            <template v-if="vi"><h4>Giai đoạn sử dụng</h4></template><template v-else><h4>Service Stage</h4></template>
            <p><template v-if="vi"><strong>D — Tĩnh tải tự tính:</strong> tôn, bê tông đã đông cứng và cốt thép.</template><template v-else><strong>D — Calculated dead load:</strong> Permanent steel deck, hardened concrete and reinforcing allowance, with the same gravitational magnitude as the construction D but a different structural resisting system after curing.</template></p>
            <p><template v-if="vi"><strong>COL — Tải treo:</strong> cơ điện, ống, máng cáp và trần treo cố định, thuộc tĩnh tải.</template><template v-else><strong>COL — Suspended dead load:</strong> Permanently suspended MEP, pipes, cable trays and ceilings. This is a dead-load classification, not a separate ASCE 7 load category.</template></p>
            <p><template v-if="vi"><strong>SDL — Tĩnh tải hoàn thiện:</strong> lớp láng, hoàn thiện, chống thấm và tải cố định khác.</template><template v-else><strong>SDL — Superimposed dead load:</strong> Screed, floor finishing, waterproofing and other permanent non-suspended items. SDL and COL are both dead loads but kept separate for input transparency; neither should duplicate the other.</template></p>
            <p><template v-if="vi"><strong>MELL — Hoạt tải sàn:</strong> chọn theo công năng và tiêu chuẩn dự án, giá trị mặc định chỉ là ví dụ.</template><template v-else><strong>MELL — Floor live load:</strong> Occupancy/use-dependent floor live load to be selected from the adopted ASCE 7 edition and project requirements; the example value is not a universal requirement.</template></p>
            <p><template v-if="vi"><strong>Tải tập trung (chưa tính):</strong> cần vị trí, diện truyền tải và bề rộng phân bố.</template><template v-else><strong>CONCEN (future):</strong> Point/line loads from equipment, partitions or other concentrated actions require position along span, footprint, line orientation and effective transverse load distribution. No default midspan or line orientation is assumed.</template></p>
          </section>
        </div>
        <p class="explanation-disclaimer"><template v-if="vi">Mục 05 dùng các giá trị này với hệ số tải trọng LRFD hiển thị tại đó.</template><template v-else>The current 05.1 / 05.2 results are preliminary unfactored elastic analyses of uniform loads, not SDI/ASCE 7 strength combinations or complete deck-slab design checks.</template></p>
      </details>
      <div class="footer-actions"><button type="button" :disabled="!validDead || !validSpans || !loadsValid" @click="copyInput">{{t('copy')}}</button><span role="status">{{copyStatus}}</span></div>
    </section>
    <section id="deckslab-actions" class="stage-panel" :aria-label="L('Nội lực sàn','Deck internal forces')">
      <div class="header-line"><h3>{{t('analysis')}}</h3><span class="muted"><template v-if="vi">DẢI 1 m</template><template v-else>1 m STRIP · PRELIMINARY</template></span></div>
      <div class="analysis-controls">
        <span class="solver-name">{{t('solver')}}</span>
        <label class="analysis-toggle"><input v-model="analysisEnabled" type="checkbox" /> {{t('run')}}</label>
      </div>
      <div class="diagram-shortcuts" role="group" :aria-label="L('Xem biểu đồ mô men và lực cắt','Show DeckSlab moment and shear diagrams')">
        <button type="button" :class="{active:diagramPreviewStage==='construction'}"
          :aria-pressed="diagramPreviewStage==='construction'"
          @click="showStageDiagram('construction')"><template v-if="vi">05.1 · Xem M/V khi thi công</template><template v-else>05.1 · Show Construction M/V</template></button>
        <button type="button" :class="{active:diagramPreviewStage==='service'}"
          :aria-pressed="diagramPreviewStage==='service'"
          @click="showStageDiagram('service')"><template v-if="vi">05.2 · Xem M/V khi sử dụng</template><template v-else>05.2 · Show Service M/V</template></button>
      </div>
      <section v-if="diagramPreviewStage" class="inline-diagram-preview" aria-live="polite"
        :aria-label="L('Biểu đồ nội lực đã chọn','Selected DeckSlab force diagrams')">
        <div class="inline-preview-head">
          <h4>{{diagramPreviewStage==='construction'?'05.1':'05.2'}} · {{t(diagramPreviewStage)}} · M, V</h4>
          <button type="button" @click="diagramPreviewStage=null" :aria-label="L('Đóng biểu đồ','Close diagram preview')"><template v-if="vi">Đóng</template><template v-else>Close</template></button>
        </div>
        <template v-if="stageResults[diagramPreviewStage].status==='PRELIMINARY_ANALYSIS'">
          <h5 class="diagram-subheading"><template v-if="vi">A · Trường hợp tải tiêu chuẩn</template><template v-else>A · Unfactored named Load Cases</template></h5>
          <label class="pattern-picker"><template v-if="vi">Trường hợp tải
</template><template v-else>Load Case
</template>            <select v-model="selectedNamedCase[diagramPreviewStage]">
              <option v-for="c in stageResults[diagramPreviewStage].namedCases" :key="c.name" :value="c.name">
                {{c.name}} — {{f(c.qKnM2)}} kN/m²
              </option>
            </select>
          </label>
          <p class="pattern-meta">{{deckMessage(locale,stageResults[diagramPreviewStage].namedCase.description)}} · q = {{f(stageResults[diagramPreviewStage].namedCase.qKnM2)}} kN/m² <template v-if="vi">(không hệ số, mọi nhịp)</template><template v-else>(unfactored, all spans)</template></p>
          <DeckBeamDiagrams :analysis="stageResults[diagramPreviewStage].namedCase.solution" :locale="locale" />
          <h5 class="diagram-subheading"><template v-if="vi">B · Biểu đồ bao tổ hợp LRFD</template><template v-else>B · Factored LRFD Combination Envelope</template></h5>
          <p class="pattern-meta"><template v-if="vi">Thi công: bê tông ướt, tôn trần và tải tập trung P. Sử dụng: 1.4D và 1.2D + 1.6L. Chưa tính tải tập trung khi sử dụng.</template><template v-else>Construction: wet concrete, bare deck and concentrated load P. Service: 1.4D and 1.2D + 1.6L. Service concentrated loads and other combinations are not calculated.</template></p>
          <div class="table-scroll"><table class="combo-summary"><thead><tr><template v-if="vi"><th>Tổ hợp</th></template><template v-else><th>Combination</th></template><th><template v-if="vi">q trên nhịp (kN/m²)</template><template v-else>Full-span q (kN/m²)</template></th><template v-if="vi"><th>Số cách đặt tải</th></template><template v-else><th>Patterns</th></template></tr></thead>
            <tbody><tr v-for="combo in stageResults[diagramPreviewStage].envelope.combinations" :key="combo.id">
              <td>{{deckMessage(locale,combo.label)}}</td><td>{{f(combo.designKnM2)}}<template v-if="combo.pointLoad"> + P = {{f(combo.pointLoad.designKn)}} kN</template></td><td>{{combo.patternCount}}</td>
            </tr></tbody></table></div>
          <DeckLoadEnvelopeDiagrams :envelope="stageResults[diagramPreviewStage].envelope" :locale="locale" />
          <h5 class="diagram-subheading"><template v-if="vi">Giá trị khống chế và tổ hợp</template><template v-else>Governing extrema and LRFD combinations</template></h5>
          <div class="table-scroll"><table class="combo-extrema-table">
            <thead><tr><template v-if="vi"><th>Nội lực</th><th>Giá trị</th><th>Nhịp / X</th><th>Tổ hợp khống chế</th><th>Nhịp có hoạt tải</th></template><template v-else><th>Action</th><th>Extreme</th><th>Span / X</th><th>Governing combination</th><th>Loaded spans</th></template></tr></thead>
            <tbody><tr v-for="item in [{id:'Mmax',unit:'kN·m/m'},{id:'Mmin',unit:'kN·m/m'},{id:'Vmax',unit:'kN/m'},{id:'Vmin',unit:'kN/m'}]" :key="item.id">
              <td>{{item.id}}</td><td>{{f(stageResults[diagramPreviewStage].envelope.governing[item.id].value)}} {{item.unit}}</td>
              <td>L{{stageResults[diagramPreviewStage].envelope.governing[item.id].span}} / {{f(stageResults[diagramPreviewStage].envelope.governing[item.id].globalXM)}} m</td>
              <td>{{comboName(stageResults[diagramPreviewStage].envelope.governing[item.id])}}</td>
              <td>{{deckMessage(locale,stageResults[diagramPreviewStage].envelope.governing[item.id].patternName)}}</td>
            </tr></tbody></table></div>
          <label class="pattern-picker"><template v-if="vi">Xem một tổ hợp và cách đặt tải</template><template v-else>View a particular LRFD combination / loaded-span pattern</template>
            <select :value="stageResults[diagramPreviewStage].selectedPattern.caseId"
              @change="selectedPatternId[diagramPreviewStage]=$event.target.value">
              <option v-for="c in stageResults[diagramPreviewStage].envelope.listedCases" :key="c.caseId" :value="c.caseId">
                {{patternLabel(c)}}
              </option>
            </select>
          </label>
          <DeckBeamDiagrams :analysis="stageResults[diagramPreviewStage].selectedPattern.solution" :locale="locale" />
        </template>
        <div v-else class="pattern-error" role="status">
          <template v-if="vi">Chưa có biểu đồ:</template><template v-else>Diagram unavailable:</template> {{reasonOf(stageResults[diagramPreviewStage])}}.
          <template v-if="vi">Kiểm tra nhịp, hình học tôn và tải trọng.</template><template v-else>Check the span model, profile geometry and stage load inputs.</template>
        </div>
      </section>
      <details class="analysis-info">
        <summary><template v-if="vi">Giả thiết và giới hạn tính toán</template><template v-else>Analysis assumptions, SDI/ASCE notes &amp; limitations</template></summary>
        <p class="notice">{{t('warningAnalysis')}}</p>
        <p class="notice"><template v-if="vi">Nội lực có hệ số và biểu đồ bao đã được tính. D/C xem ở mục 07.</template><template v-else>Factored actions and span-pattern envelopes are calculated. Capacity screening stays REVIEW_REQUIRED until qualified LRFD resistances are supplied.</template></p>
        <p class="notice">{{t('forceNote')}}</p>
        <p class="notice"><template v-if="vi">Chưa tính tải đường và tải tập trung khi sử dụng.</template><template v-else>Line loads and service point loads are not analyzed.</template></p>
      </details>
      <template>
        <section v-for="key in ['construction','service']" :key="key" :id="'deckslab-stage-'+key" class="stage-analysis" :aria-label="t(key)">
          <h4 class="stage-heading">{{key==='construction'?'05.1':'05.2'}} · {{t(key)}} — M, N, V</h4>
          <div class="analysis-controls">
            <label><template v-if="vi">Trường hợp tải
</template><template v-else>Load case
</template>              <select v-model="analysisCases[key]">
                <option v-for="opt in caseOptions[key]" :key="opt.value" :value="opt.value">{{opt.label}}</option>
              </select>
            </label>
          </div>
          <div v-if="stageResults[key].status==='PRELIMINARY_ANALYSIS'" class="pattern-dashboard">
            <div class="pattern-header">
              <strong><template v-if="vi">Biểu đồ nội lực · Cách đặt tải</template><template v-else>Design-action diagrams · Load Patterns</template></strong>
              <span>{{stageResults[key].envelope.caseCount}} {{L('trường hợp trong','variants in')}} {{stageResults[key].envelope.combinations.length}} {{L('tổ hợp LRFD','LRFD combinations')}}</span>
            </div>
            <label class="pattern-picker"><template v-if="vi">Chọn tổ hợp và cách đặt tải</template><template v-else>Select LRFD combination / loaded-span pattern</template>
              <select :value="stageResults[key].selectedPattern.caseId"
                @change="selectedPatternId[key]=$event.target.value">
                <option v-for="c in stageResults[key].envelope.listedCases" :key="c.caseId" :value="c.caseId">
                  {{patternLabel(c)}}
                </option>
              </select>
            </label>
            <p class="pattern-meta">{{L('Tổ hợp đang chọn','Selected combination/pattern')}} {{stageResults[key].selectedPattern.caseId}}:
              <strong>{{loadedSpans(stageResults[key].selectedPattern)}}</strong>.
              <template v-if="vi">Tĩnh tải đặt trên mọi nhịp.</template><template v-else>Permanent loads remain on all spans.</template>
            </p>
            <div class="pattern-loads">
              <span v-for="(q,i) in stageResults[key].selectedPattern.loadsKnM" :key="i">
                L{{i+1}} · q = {{f(q)}} kN/m
              </span>
              <span v-if="stageResults[key].selectedPattern.pointLoad">P = {{f(stageResults[key].selectedPattern.pointLoad.PKn)}} kN · L{{stageResults[key].selectedPattern.pointLoad.span}} · x = {{f(stageResults[key].selectedPattern.pointLoad.aM)}} m</span>
            </div>
            <DeckBeamDiagrams :analysis="stageResults[key].selectedPattern.solution" :locale="locale"/>
            <details class="all-patterns">
              <summary><template v-if="vi">Xem các cách đặt tải (với P chỉ liệt kê vị trí khống chế)</template><template v-else>View calculated patterns (for P, governing positions only)</template> ({{stageResults[key].envelope.listedCases.length}})</summary>
              <div class="table-scroll">
                <table>
                  <thead><tr><template v-if="vi"><th>Tổ hợp</th><th>Nhịp có hoạt tải</th><th>q từng nhịp (kN/m)</th><th>M+ max</th><th>M− min</th><th>|V| max</th></template><template v-else><th>Pattern</th><th>Loaded spans</th><th>q per span (kN/m)</th><th>M+ max</th><th>M− min</th><th>|V| max</th></template></tr></thead>
                  <tbody>
                    <tr v-for="c in stageResults[key].envelope.listedCases" :key="c.caseId">
                      <td><button class="pattern-row-button" type="button" @click="selectedPatternId[key]=c.caseId">#{{c.caseId}}</button></td>
                      <td>{{loadedSpans(c)}}</td>
                      <td>{{c.loadsKnM.map(q=>f(q)).join(' / ')}}<template v-if="c.pointLoad"> + P = {{f(c.pointLoad.PKn)}} kN @ {{c.pointLoad.fraction.toFixed(2)}}·L{{c.pointLoad.span}}</template></td>
                      <td>{{f(c.extrema.Mmax.value)}}</td><td>{{f(c.extrema.Mmin.value)}}</td><td>{{f(c.extrema.Vabs.value)}}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </details>
            <details class="all-patterns">
              <summary><template v-if="vi">Xem biểu đồ bao M/V</template><template v-else>View complete M/V load-pattern envelope</template></summary>
              <DeckLoadEnvelopeDiagrams :envelope="stageResults[key].envelope" :locale="locale" />
            </details>
          </div>
          <div v-else class="pattern-error" role="status">
            {{analysisEnabled ? reasonOf(stageResults[key]) : t('notComputed')}}
          </div>
          <template v-if="stageResults[key].status==='PRELIMINARY_ANALYSIS'">
            <p class="case-summary">{{L('Đang chọn','Selected')}}: {{caseOptions[key].find(x=>x.value===analysisCases[key])?.label}} · q<sub>nom</sub> = {{f(stageResults[key].nominalLoadKnM2)}} kN/m² · <strong>q<sub>u</sub> = {{f(stageResults[key].uniformLoadKnM2)}} kN/m²</strong> <template v-if="vi">(dải 1 m)</template><template v-else>(1 m strip)</template></p>
            <div class="action-comparison">
              <div><small><template v-if="vi">Tải tiêu chuẩn</template><template v-else>Nominal gravity action</template></small><strong>{{f(stageResults[key].nominalLoadKnM2)}} kN/m²</strong></div>
              <div><small><template v-if="vi">Tải tính toán q</template><template v-else>Factored design action q</template><sub>u</sub></small><strong>{{f(stageResults[key].design.designKnM2)}} kN/m²</strong></div>
            </div>
            <div class="table-scroll"><table class="factor-table"><thead><tr><template v-if="vi"><th>Tải</th><th>Tiêu chuẩn (kN/m²)</th><th>γ</th><th>Tính toán (kN/m²)</th></template><template v-else><th>Load</th><th>Nominal (kN/m²)</th><th>γ</th><th>Factored (kN/m²)</th></template></tr></thead>
              <tbody><tr v-for="part in stageResults[key].design.parts" :key="part.key">
                <td>{{part.key}}</td><td>{{f(part.nominalKnM2)}}</td><td>{{f(part.factor)}}</td><td>{{f(part.designKnM2)}}</td></tr></tbody></table></div>
            <div class="load-breakdown" :aria-label="L('Thành phần tải trọng','Stage load decomposition')">
              <div v-for="[term,value] in Object.entries(stageResults[key].loadTerms || {})" :key="term" class="load-term">
                <span>{{term}}</span><strong>{{f(value)}} <small>kN/m²</small></strong>
              </div>
            </div>
            <h4 class="demand-title"><template v-if="vi">Giá trị bao khống chế —</template><template v-else>Governing envelope —</template> M<sub>u</sub>, V<sub>u</sub>, N<sub>u</sub></h4>
            <p class="case-summary">{{stageResults[key].envelope.combinations.length}} {{L('tổ hợp tải đứng LRFD','gravity LRFD combinations')}} · {{stageResults[key].envelope.caseCount}} {{L('cách đặt tải','loaded-span variants')}}</p>
            <div class="result-summary">
              <div><small>M max (kN·m/m)</small><strong>{{f(stageResults[key].extrema.Mmax.value)}}</strong></div>
              <div><small>M min (kN·m/m)</small><strong>{{f(stageResults[key].extrema.Mmin.value)}}</strong></div>
              <div><small>V max (kN/m)</small><strong>{{f(stageResults[key].extrema.Vmax.value)}}</strong></div>
              <div><small>V min (kN/m)</small><strong>{{f(stageResults[key].extrema.Vmin.value)}}</strong></div>
            </div>
            <div class="extrema-detail">
              <span>Mmax: {{fExt(stageResults[key].extrema.Mmax)}}</span>
              <span>Mmin: {{fExt(stageResults[key].extrema.Mmin)}}</span>
              <span>Vmax: {{fExt(stageResults[key].extrema.Vmax)}}</span>
              <span>Vmin: {{fExt(stageResults[key].extrema.Vmin)}}</span>
              <span>|V|max: {{fExt(stageResults[key].extrema.Vabs)}}</span>
            </div>
            <div class="table-scroll"><table><thead><tr><template v-if="vi"><th>Nhịp</th><th>Bao M+ (kN·m/m)</th><th>Bao M− (kN·m/m)</th><th>Bao V+ (kN/m)</th><th>Bao V− (kN/m)</th><th>|V|max (kN/m)</th></template><template v-else><th>Span</th><th>M+ envelope (kN·m/m)</th><th>M− envelope (kN·m/m)</th><th>V+ envelope (kN/m)</th><th>V− envelope (kN/m)</th><th>|V|max (kN/m)</th></template></tr></thead>
              <tbody><tr v-for="r in stageResults[key].envelope.perSpan" :key="r.span">
                <td>{{r.span}}</td><td>{{f(r.Mmax.value)}}</td><td>{{f(r.Mmin.value)}}</td>
                <td>{{f(r.Vmax.value)}}</td><td>{{f(r.Vmin.value)}}</td><td>{{f(r.Vabs.value)}}</td>
              </tr></tbody></table></div>
            <div class="critical-selection">
              <label><template v-if="vi">Xem cách đặt tải khống chế cho</template><template v-else>Show governing load pattern for</template>
                <select v-model="criticalSelect[key]">
                  <option v-for="criterion in criteria" :key="criterion.key" :value="criterion.key">{{criterion.label}}</option>
                </select>
              </label>
              <span>{{L('Tổ hợp','Combination')}} {{stageResults[key].criticalPattern.caseId}} · {{L('Nhịp có hoạt tải','Loaded spans')}}: {{loadedSpans(stageResults[key].criticalPattern)}}</span>
            </div>
            <details class="all-patterns"><summary><template v-if="vi">Xem biểu đồ M/V của trường hợp khống chế</template><template v-else>View governing critical-case M/V diagram</template></summary>
              <DeckBeamDiagrams :analysis="stageResults[key].criticalPattern.solution" :locale="locale"/>
            </details>
            <details class="nominal-details"><summary><template v-if="vi">M / V tiêu chuẩn (không hệ số) để so sánh</template><template v-else>Nominal (unfactored) M / V — comparison</template></summary>
              <div class="nominal-summary">
                <span>M<sub>max</sub> = {{f(stageResults[key].characteristic.extrema.Mmax.value)}} kN·m/m</span>
                <span>M<sub>min</sub> = {{f(stageResults[key].characteristic.extrema.Mmin.value)}} kN·m/m</span>
                <span>|V|<sub>max</sub> = {{f(stageResults[key].characteristic.extrema.Vabs.value)}} kN/m</span>
              </div>
              <DeckBeamDiagrams :analysis="stageResults[key].characteristic" :locale="locale" />
            </details>
            <p class="notice"><template v-if="vi">Cân bằng khi chất tải mọi nhịp:</template><template v-else>All-loaded case equilibrium:</template> ΣR = {{f(stageResults[key].equilibrium.reactionKn)}} kN · ΣqL = {{f(stageResults[key].equilibrium.appliedKn)}} kN <template v-if="vi">· sai số =</template><template v-else>· residual =</template> {{f(stageResults[key].equilibrium.residualKn)}} kN</p>
          </template>
          <p v-else class="notice" role="status">{{analysisEnabled ? reasonOf(stageResults[key]) : t('notComputed')}}</p>
        </section>
        <p class="notice">{{t('noAxial')}}</p>
      </template>
    </section>
    <section id="deckslab-design" class="stage-panel design-verification" :aria-label="L('Kiểm tra độ bền và biến dạng','DeckSlab strength and serviceability design checks')">
      <div class="header-line">
        <h3><template v-if="vi">06 · Số liệu và kiểm tra độ bền, biến dạng</template><template v-else>06 · Strength &amp; Serviceability Checks</template></h3>
        <span class="design-review-tag"><template v-if="vi">CẦN KỸ SƯ XEM XÉT</template><template v-else>DESIGN REVIEW REQUIRED</template></span>
      </div>
      <p class="design-intro"><template v-if="vi">Độ bền dùng nội lực LRFD ở mục 05, độ võng dùng tải tiêu chuẩn. Nhập số liệu và xác nhận tại đây, kết quả D/C đầy đủ ở mục 07.</template><template v-else>Design checks use the factored LRFD envelopes from 05 for strength and nominal service-stage actions for deflection. Results marked preliminary or screening-only are not a final SDI/AISI/ACI compliance approval.</template></p>
      <div class="design-stage-tabs" role="group" :aria-label="L('Chọn giai đoạn kiểm tra','Choose design verification stage')">
        <button type="button" :class="{active:designStage==='construction'}"
          :aria-pressed="designStage==='construction'" @click="designStage='construction'">
          <template v-if="vi">06.1 · Giai đoạn thi công</template><template v-else>06.1 · Construction Design</template>
        </button>
        <button type="button" :class="{active:designStage==='service'}"
          :aria-pressed="designStage==='service'" @click="designStage='service'">
          <template v-if="vi">06.2 · Giai đoạn sử dụng</template><template v-else>06.2 · Service Design</template>
        </button>
      </div>
      <div v-for="key in ['construction','service']" :key="'design-'+key"
        v-show="designStage===key" class="design-stage-content">
        <template v-if="stageResults[key].status==='PRELIMINARY_ANALYSIS'">
          <div class="design-demand-summary">
            <div><small>M<sub>u,max</sub> (kN·m/m)</small><strong>{{f(stageResults[key].envelope.governing.Mmax.value)}}</strong></div>
            <div><small>M<sub>u,min</sub> (kN·m/m)</small><strong>{{f(stageResults[key].envelope.governing.Mmin.value)}}</strong></div>
            <div><small>|V<sub>u</sub>|<sub>max</sub> (kN/m)</small><strong>{{f(Math.abs(stageResults[key].envelope.governing.Vabs.value))}}</strong></div>
            <div><template v-if="vi"><small>Số tổ hợp LRFD</small></template><template v-else><small>LRFD combinations</small></template><strong>{{stageResults[key].envelope.combinations.length}}</strong></div>
          </div>
          <p class="design-demand-source">{{L('Nội lực lấy từ mục','Envelope from')}} 05.{{key==='construction'?'1':'2'}} · {{stageResults[key].envelope.caseCount}} {{L('trường hợp tải có hệ số.','factored loading cases.')}}</p>
          <div class="design-check-overview">
            <h4>{{key==='construction'?L('Nội dung kiểm tra khi thi công · AISI S100','Construction verification scope · AISI S100'):L('Nội dung kiểm tra khi sử dụng · SDI, ACI 318','Service verification scope · SDI / ACI 318')}}</h4>
            <div class="design-check-grid" v-if="key==='construction'">
              <span><template v-if="vi">Tiết diện hữu hiệu S<sub>eff</sub>⁺ / S<sub>eff</sub>⁻</template><template v-else>Effective section S<sub>eff</sub>⁺ / S<sub>eff</sub>⁻</template></span>
              <span><template v-if="vi">Ổn định khi uốn (F2 / F3 / F4)</template><template v-else>Flexural stability (F2 / F3 / F4)</template></span>
              <span><template v-if="vi">Sức kháng cắt (G2)</template><template v-else>Shear strength (G2)</template></span>
              <span><template v-if="vi">Ép bụng và phản lực gối (G5)</template><template v-else>Web crippling &amp; support reactions (G5)</template></span>
              <span><template v-if="vi">Tương tác uốn–cắt, uốn–ép bụng (H2 / H3)</template><template v-else>Bending–shear / bearing interactions (H2 / H3)</template></span>
              <span><template v-if="vi">Độ võng khi đổ bê tông (SDI)</template><template v-else>Deflection under wet concrete (SDI)</template></span>
            </div>
            <div class="design-check-grid" v-else>
              <span><template v-if="vi">Uốn dương liên hợp · SDI</template><template v-else>Composite positive bending · SDI</template></span>
              <span><template v-if="vi">Uốn âm, thép lớp trên · ACI</template><template v-else>Top-rebar negative bending · ACI</template></span>
              <span><template v-if="vi">Liên kết trượt dọc · số liệu thí nghiệm</template><template v-else>Longitudinal shear bond · qualified strength</template></span>
              <span><template v-if="vi">Cắt một phương · SDI</template><template v-else>One-way shear · SDI</template></span>
              <span><template v-if="vi">Độ võng do hoạt tải và dài hạn</template><template v-else>Live-load and long-term deflection</template></span>
              <span><template v-if="vi">Cốt thép tối thiểu, bước thép, lớp bảo vệ</template><template v-else>Reinforcement input: D10A200 format</template></span>
            </div>
          </div>
          <DeckAutomaticResistancePanel :stage="key" :envelope="stageResults[key].envelope"
            :locale="locale" @report-update="captureResistance"
            :profile="profile" :geometry="geometry" :bearing-width-mm="Number(supportWidth)"
            :spans-m="visibleSpans"
            :nominal-service-load-kn-m2="dead.steel+dead.concrete+dead.reinforcement+stages.service.col+stages.service.otherDead+stages.service.mell" />
          <details class="qualified-screen-details" :open="showQualifiedManual" @toggle="showQualifiedManual=$event.target.open">
            <summary><template v-if="vi">Nhập sức kháng đã chứng nhận và kiểm tra D/C thủ công</template><template v-else>Additional qualified-resistance input and manual D/C screening</template></summary>
            <p class="design-intro"><template v-if="vi">Tùy chọn, dùng số liệu của nhà sản xuất để đối chiếu. Không đưa vào thuyết minh.</template><template v-else>Optional manufacturer-qualified strengths. This is an alternative screening workflow, not an additional load case and not a substitute for all required limit-state checks.</template></p>
            <DeckStageStrengthChecks :locale="locale" :stage="key" :envelope="stageResults[key].envelope"
              v-model="stageStrengthInputs[key]"/>
          </details>
        </template>
        <div v-else class="design-unavailable" role="status">
          <strong>{{L('Chưa có kết quả kiểm tra cho giai đoạn','Design checks unavailable for')}} {{t(key).toLowerCase()}}.</strong>
          <p>{{reasonOf(stageResults[key])}}</p>
          <p><template v-if="vi">Kiểm tra hình học tôn, gối, tải trọng và mục 05.</template><template v-else>Review profile geometry, support conditions, stage loads and section 05 solver inputs.</template></p>
        </div>
      </div>
    </section>
    <DeckFinalDesignSummary :locale="locale" :results="stageResults" :reports="resistanceReports"
      :calculation="calculation" :calculation-input="calculationInput" />
  </section>
</template>
<style scoped>
.deck-stage-setup{grid-template-columns:minmax(0,1fr);display:grid;gap:16px;color:#26425c}.stage-panel{padding:18px;border:1px solid #c8d4df;border-radius:11px;background:white}.header-line{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.header-line h3{font-size:18px;margin:0 0 12px}.muted{font-size:11px;letter-spacing:.06em;color:#7991a4}.span-fields{display:flex;gap:12px;flex-wrap:wrap;align-items:end}.span-fields label{display:flex;flex-direction:column;gap:6px;font-size:12px;color:#57738a;min-width:106px}.span-fields label.shores{flex-direction:row;align-items:center;min-height:38px}.span-fields input:not([type=checkbox]),.span-fields select{width:115px;max-width:100%;box-sizing:border-box;border:1px solid #b4c5d4;padding:9px;border-radius:6px;color:#23445e;background:#f9fbfd}.span-fields input[type=checkbox]{accent-color:#234e76}.diagram{margin-top:17px;background:#f6f9fc;border:1px solid #dee6ed;border-radius:8px;padding:9px}.diagram svg{display:block;width:100%;max-height:180px}.notice{margin:12px 0 0;font-size:12px;line-height:1.6;color:#7b6334}.danger{color:#a72d2d;font-size:13px}.tabs{display:inline-flex;gap:5px;padding:4px;border-radius:8px;background:#e8eef3;margin:6px 0 16px}.tabs button{cursor:pointer;padding:9px 15px;border:0;border-radius:6px;background:transparent;color:#466684}.tabs button.active{background:#23395d;color:white}.stage-panel h4{margin:10px 0;font-size:15px}.dead-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px}.dead-grid div{background:#eff4f8;padding:12px;border-radius:7px}.dead-grid small,.dead-grid strong{display:block}.dead-grid small{font-size:11px;color:#54718a;min-height:28px}.dead-grid strong{font-size:18px;margin-top:6px}.load-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.load-grid label{display:grid;grid-template-columns:1fr auto;gap:5px;align-items:center;font-size:13px;color:#4b6780}.load-grid label input{grid-column:1/3;width:100%;box-sizing:border-box;padding:10px;border-radius:6px;border:1px solid #b7c9d8;color:#223f5a;background:#fbfdff}.unit{font-size:11px;color:#8295a7}.footer-actions{display:flex;align-items:center;gap:15px;margin-top:17px;flex-wrap:wrap;font-size:12px;color:#55748d}.footer-actions button{border:none;border-radius:7px;padding:10px 15px;background:#244769;color:white;cursor:pointer}@media(max-width:680px){.load-grid{grid-template-columns:1fr}.dead-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
.analysis-controls{display:flex;flex-wrap:wrap;gap:12px;align-items:end;margin:12px 0}.analysis-controls label{display:flex;flex-direction:column;gap:7px;font-size:12px;color:#4e6b82}.analysis-controls select{padding:9px;border:1px solid #b7c9d8;border-radius:6px;color:#244769;background:#fff}.analysis-controls .analysis-toggle{flex-direction:row;align-items:center;min-height:38px}.result-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:17px 0}.result-summary div{background:#edf4fa;border-radius:7px;padding:12px}.result-summary small{font-size:11px;display:block;color:#587790}.result-summary strong{display:block;font-size:18px;margin-top:7px}.table-scroll{overflow-x:auto}.table-scroll table{width:100%;border-collapse:collapse;font-size:12px;white-space:nowrap}.table-scroll th,.table-scroll td{text-align:right;padding:9px;border-bottom:1px solid #dce6ee}.table-scroll th:first-child,.table-scroll td:first-child{text-align:left}@media(max-width:670px){.result-summary{grid-template-columns:repeat(2,minmax(0,1fr))}}
.solver-name{font-size:12px;font-weight:700;color:#345974;align-self:center;padding:10px 12px;background:#eaf2f7;border-radius:6px}.stage-analysis{border-top:1px solid #cfdae3;padding-top:16px;margin-top:21px}.stage-heading{font-size:16px;color:#244b70;margin:2px 0 16px}.extrema-detail{display:flex;flex-wrap:wrap;gap:9px;margin:0 0 14px}.extrema-detail span{font-size:12px;border-radius:5px;background:#f2f6fa;color:#385c77;padding:7px 9px}
.load-reference{grid-column:1/3;font-size:11px;line-height:1.55;color:#60788b}.load-reference a{color:#245c86;text-decoration:underline}.case-summary{color:#3c627e;font-size:13px;font-weight:600;margin:12px 0}
.load-breakdown{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 18px}.load-term{display:flex;align-items:center;justify-content:space-between;gap:15px;flex:1 1 155px;min-width:0;padding:10px 12px;border:1px solid #dbe6ef;background:#f8fbfd;border-radius:7px;color:#395c78;font-size:12px}.load-term strong{font-variant-numeric:tabular-nums}.load-term small{font-size:10px;font-weight:400}
.stage-load-columns{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin-top:17px}
.load-stage-column{min-width:0;border:1px solid #d8e3ec;border-radius:10px;padding:16px;background:#fbfdff}
.load-column-heading{display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap;border-bottom:1px solid #dfe7ee;padding-bottom:12px;margin-bottom:14px}
.load-column-heading h4{font-size:19px!important;margin:0!important;color:#234b70}
.load-column-heading span{font-size:12px;color:#637e95}
.load-stage-fields{display:grid;gap:15px}
.load-stage-fields label{display:grid;grid-template-columns:1fr auto;align-items:center;gap:6px;font-size:14px;color:#385b78;min-width:0}
.load-stage-fields input{grid-column:1/-1;box-sizing:border-box;width:100%;min-height:44px;border:1px solid #abc0d1;border-radius:6px;background:white;padding:10px;color:#23435f;font-size:16px}
.load-stage-fields .load-reference{grid-column:1/-1;font-size:12px;line-height:1.65;color:#59758b}
.field-caption{min-width:0}.stage-hint{font-size:12px;color:#637b90;line-height:1.65;margin:14px 0 0}
.pending-concen{font-size:13px;line-height:1.65;color:#855f27;border-left:3px solid #c9a36a;background:#fff9f0;padding:11px 13px;margin:16px 0}
.load-explanations{margin:18px 0 10px;border:1px solid #cbd9e4;border-radius:9px;overflow:hidden;background:#fff}
.load-explanations summary{display:flex;justify-content:space-between;align-items:center;gap:12px;list-style:none;cursor:pointer;padding:14px 17px;font-size:16px;font-weight:700;color:#294d6d;background:#edf3f8}
.load-explanations summary::-webkit-details-marker{display:none}
.load-explanations summary::before{content:"▸";font-size:16px}
.load-explanations[open] summary::before{content:"▾"}
.closed-note{font-size:12px;font-weight:400;color:#607f97}
.load-explanation-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;padding:18px}
.load-explanation-grid section{min-width:0}
.load-explanation-grid section+section{border-left:1px solid #d7e2eb;padding-left:20px}
.load-explanation-grid h4{font-size:17px!important;color:#224a6c;margin:0 0 12px!important}
.load-explanation-grid p{line-height:1.75;font-size:13px;color:#455f75;margin:0 0 12px}
.load-explanation-grid a{color:#23618d}
.explanation-disclaimer{border-top:1px solid #e2eaf0;margin:0;padding:13px 18px;font-size:12px;color:#886b3d;line-height:1.6}
@media(max-width:760px){.stage-load-columns,.load-explanation-grid{grid-template-columns:1fr}.load-explanation-grid section+section{padding-left:0;border-left:0;border-top:1px solid #d7e2eb;padding-top:16px}}


.factors{background:#f5f9fc;border:1px solid #cbdae7;border-radius:9px;padding:14px;margin:13px 0}
.factor-heading{display:flex;flex-direction:column;gap:5px;margin-bottom:12px}
.factor-heading strong{font-size:15px;color:#234c70}
.factor-heading small{font-size:12px;color:#6e7c89;line-height:1.6}
.factor-input-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:10px}
.factor-input-grid label{display:flex;flex-direction:column;gap:5px;font-size:12px;color:#45677e}
.factor-input-grid input{width:100%;box-sizing:border-box;font-size:15px;border:1px solid #abc1d2;border-radius:6px;padding:9px;min-height:40px;color:#254760;background:white}
.action-comparison{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0}
.action-comparison div{padding:12px;background:#ebf3f9;border-radius:7px}
.action-comparison small,.action-comparison strong{display:block}
.action-comparison small{font-size:12px;color:#547288}
.action-comparison strong{font-size:19px;color:#214668;margin-top:5px}
.demand-title{font-size:16px;margin:18px 0 6px;color:#244f74}
.nominal-details{margin-top:17px;border:1px solid #d6e2ec;border-radius:8px;padding:13px}
.nominal-details summary{cursor:pointer;font-weight:650;color:#335b7d}
.nominal-summary{display:flex;gap:12px;flex-wrap:wrap;padding:10px 0;font-size:13px}
@media(max-width:640px){.action-comparison{grid-template-columns:1fr}}

.critical-selection{display:flex;gap:12px;flex-wrap:wrap;align-items:center;justify-content:space-between;margin:16px 0 7px;padding:12px;background:#f0f5f9;border-radius:8px}
.critical-selection label{display:flex;flex-direction:column;gap:6px;font-size:13px;color:#3b5b74}
.critical-selection select{font-size:14px;border:1px solid #aebfce;padding:8px;border-radius:6px}
.critical-selection span{font-size:13px;color:#536e83}
.capacity-panel{border-top:1px solid #cad9e5;padding-top:15px;margin-top:20px}
.capacity-panel h4{font-size:17px;color:#244b70}
.capacity-inputs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.capacity-inputs label,.capacity-source{display:flex;flex-direction:column;gap:6px;font-size:13px;color:#47647d}
.capacity-inputs input,.capacity-source input{width:100%;box-sizing:border-box;border:1px solid #b2c5d4;border-radius:6px;font-size:15px;padding:10px;min-height:42px}
.capacity-source{margin:13px 0}
.capacity-confirm{display:flex;gap:9px;align-items:flex-start;font-size:13px;color:#44627a;line-height:1.6}
.pending-capacity{font-size:13px;color:#966e30;line-height:1.7}
.capacity-result{overflow:auto;margin:15px 0}
.capacity-result table{width:100%;border-collapse:collapse;font-size:13px}
.capacity-result th,.capacity-result td{padding:9px;border-bottom:1px solid #dde6ed;text-align:right}
.capacity-result th:first-child,.capacity-result td:first-child{text-align:left}
@media(max-width:640px){.capacity-inputs{grid-template-columns:1fr}}

.diagram-subheading{font-size:16px;color:#244e74;margin:22px 0 10px}
.combo-summary,.combo-extrema-table{width:100%;border-collapse:collapse;font-size:13px}
.combo-summary td,.combo-summary th,.combo-extrema-table td,.combo-extrema-table th{border-bottom:1px solid #dce6ef;padding:10px;text-align:left}
.inline-diagram-preview .table-scroll{overflow-x:auto;margin:12px 0}
.diagram-shortcuts{display:flex;gap:10px;flex-wrap:wrap;margin:12px 0}
.diagram-shortcuts button{display:inline-block;background:#e7f0f8;color:#244d70;border:1px solid #acc5d9;border-radius:7px;padding:11px 13px;font-size:14px;font-weight:650;cursor:pointer}
.diagram-shortcuts button:hover{background:#d7e8f6}
.diagram-shortcuts button.active{background:#234f76;color:#fff;border-color:#234f76}
.inline-diagram-preview{border:2px solid #b3cfe2;border-radius:10px;padding:17px;margin:15px 0 20px;background:#fafcff}
.inline-preview-head{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px}
.inline-preview-head h4{margin:0;font-size:18px;color:#21496c}
.inline-preview-head button{background:#fff;border:1px solid #b6cbdd;border-radius:6px;padding:7px 12px;color:#345e7b;cursor:pointer}
.diagram-shortcuts button:focus-visible{outline:2px solid #326c9b;outline-offset:2px}
.analysis-info{margin:12px 0;border:1px solid #dbe5ed;border-radius:7px;padding:11px 14px;color:#52718b}
.analysis-info summary{cursor:pointer;font-size:13px;font-weight:600}
.stage-analysis{scroll-margin-top:20px}
.pattern-dashboard{border:1px solid #b7cfdf;background:#f7fbfe;border-radius:10px;padding:15px;margin:13px 0}
.pattern-header{display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap;margin-bottom:12px;color:#224c70;font-size:16px}
.pattern-header span{color:#688499;font-size:12px}
.pattern-picker{display:flex;flex-direction:column;gap:7px;font-size:14px;font-weight:600;color:#3e607c}
.pattern-picker select{width:100%;max-width:100%;padding:11px 10px;font-size:15px;border:1px solid #a7c2d6;border-radius:6px;background:white;color:#203d56}
.pattern-meta{font-size:13px;line-height:1.6;color:#426783;margin:11px 0}
.pattern-loads{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px}
.pattern-loads span{padding:7px 9px;background:#e8f1f8;color:#345a77;border-radius:6px;font-size:12px}
.all-patterns{margin-top:11px;border:1px solid #d7e3ed;border-radius:7px;background:#fff;padding:11px 12px}
.all-patterns summary{font-size:13px;font-weight:650;color:#285777;cursor:pointer}
.all-patterns .table-scroll{margin-top:10px}
.pattern-row-button{background:#edf4f9;color:#245778;border:1px solid #b7d0e0;padding:5px 9px;border-radius:5px;cursor:pointer}
.pattern-error{padding:11px 13px;margin:12px 0;background:#fff3e8;color:#936020;border-radius:7px;font-size:13px}

.design-verification{scroll-margin-top:20px}
.design-review-tag{font-size:11px;font-weight:700;color:#926824;border:1px solid #e4d3aa;border-radius:16px;background:#fff6e5;padding:7px 10px;letter-spacing:.035em}
.design-intro{font-size:14px;line-height:1.7;color:#546f85;margin:8px 0 15px}
.design-stage-tabs{display:flex;flex-wrap:wrap;gap:8px;padding:4px;margin:16px 0 20px;border-radius:9px;background:#e8f0f6;width:max-content;max-width:100%}
.design-stage-tabs button{border:1px solid transparent;background:transparent;padding:12px 16px;border-radius:7px;color:#355b7b;font-size:15px;font-weight:650;cursor:pointer}
.design-stage-tabs button.active{color:white;background:#253f64;border-color:#253f64}
.design-stage-tabs button:focus-visible{outline:2px solid #397eb2;outline-offset:2px}
.design-stage-content{min-width:0}
.design-demand-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:8px 0}
.design-demand-summary>div{border-radius:8px;background:#edf4fa;padding:14px}
.design-demand-summary small{display:block;color:#56728a;font-size:12px}
.design-demand-summary strong{display:block;font-size:21px;font-variant-numeric:tabular-nums;color:#244662;margin-top:6px}
.design-demand-source{font-size:13px;color:#526d80;margin:10px 0 18px}
.design-check-overview{border:1px solid #d9e5ed;background:#f9fcfe;border-radius:9px;padding:16px;margin-bottom:18px}
.design-check-overview h4{font-size:16px;color:#2b526f;margin:0 0 12px}
.design-check-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.design-check-grid span{font-size:13px;color:#365b78;padding:10px 12px;background:white;border:1px solid #dfebf3;border-radius:6px}
.qualified-screen-details{border:1px solid #d4e3ee;border-radius:9px;margin:18px 0;padding:15px;background:#fff}
.qualified-screen-details summary{font-size:15px;cursor:pointer;font-weight:650;color:#315c7a}
.design-unavailable{border:1px solid #edd7b6;border-radius:8px;padding:14px;background:#fff8ed;color:#936d2f;font-size:14px}
@media(max-width:760px){.design-demand-summary{grid-template-columns:repeat(2,minmax(0,1fr))}.design-check-grid{grid-template-columns:1fr}}
</style>