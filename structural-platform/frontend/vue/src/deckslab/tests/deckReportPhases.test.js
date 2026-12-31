import test from 'node:test'
import assert from 'node:assert/strict'
import {solveDeckBeam} from '../beamAnalysis.js'
import {designDeckComboEnvelope} from '../namedLoadCombos.js'
import {defaultDesignFactors} from '../designStageActions.js'
import {constructionDefaultLoads,serviceDefaultLoads} from '../stageLoadCases.js'
import {deckPositionDcMap,deckPositionCapacity} from '../deckDesignReport.js'
import {deckCompleteChecks} from '../deckCompleteChecks.js'
import {example} from './deckCompleteChecks.test.js'
import {deckText} from '../deckI18n.js'
import {readFileSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
const components=resolve(dirname(fileURLToPath(import.meta.url)),'../../components')
const ui=name=>readFileSync(resolve(components,name),'utf8')
const dead={steel:.08,concrete:2.5,reinforcement:.05}
const envelope=(stage,spansM)=>designDeckComboEnvelope({
 stage,dead,spansM,factors:defaultDesignFactors[stage],
 loads:stage==='construction'?{...constructionDefaultLoads}:{...serviceDefaultLoads}
})
const near=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`)
test('Position map generates three stations per span and 3 check rows for 1–6 spans',()=>{
 for(let n=1;n<=6;n++){
  const result=deckPositionDcMap(envelope('construction',Array(n).fill(2.5)),{})
  assert.equal(result.spans.length,n)
  for(const s of result.spans){
   assert.deepEqual(s.points.map(p=>p.key),['LEFT','MID','RIGHT'])
   assert.deepEqual(s.points.map(p=>p.xM),[0,1.25,2.5])
   for(const p of s.points){
    assert.equal(p.plus.ratio,null)
    assert.equal(p.minus.ratio,null)
    assert.equal(p.shear.ratio,null)
    assert.equal(p.shear.status,'NOT_AVAILABLE')
   }
  }
 }
})
test('Per-position demand is solved from SAME combo-case stiffness state, never summed unrelated extrema',()=>{
 const env=envelope('construction',[2.5,3,2.2,2.5])
 const cap={phiMplus:25,phiMminus:30,phiV:12}
 const result=deckPositionDcMap(env,cap)
 for(const span of result.spans)for(const p of span.points){
  for(const type of ['plus','minus','shear']){
   const cell=p[type]
   assert.ok(cell.ratio>=0)
   const actualCase=env.cases.find(c=>c.caseId===cell.caseId)
   assert.ok(actualCase)
   const s=actualCase.solution.spans[span.span-1]
   const x=p.xM
   const P=s.pointLoad?.PKn??0,a=s.pointLoad?.aM??0
   const m=s.MstartKnM+s.VstartKn*x-s.uniformLoadKnM*x*x/2-P*Math.max(0,x-a)
   const q=s.VstartKn-s.uniformLoadKnM*x,before=q-(x>a?P:0),after=q-(x>=a?P:0)
   const v=Math.abs(after)>Math.abs(before)?after:before
   near(cell.forceMoment,m)
   near(cell.forceShear,v)
   const expected=type==='plus'?Math.max(0,m):type==='minus'?Math.max(0,-m):Math.abs(v)
   near(cell.demand,expected)
   near(cell.ratio,expected/cell.resistance)
  }
 }
})
test('the map uses the strengths of the complete D/C table in both stages',()=>{
 const input=example({service:{K:.8}}),c=deckCompleteChecks(input),row=id=>c.rows.find(r=>r.id===id)
 const service=deckPositionDcMap(input.envelopes.service,deckPositionCapacity(c,'service')).spans
 for(const s of service)for(const p of s.points){near(p.plus.resistance,row('S1').capacity);near(p.minus.resistance,row('S3').capacity);near(p.shear.resistance,row('S4').capacity)}
 const construction=deckPositionDcMap(input.envelopes.construction,deckPositionCapacity(c,'construction')).spans
 near(construction[0].points[2].minus.ratio,row('C2').ratio);assert.equal(construction[0].points[2].minus.status,row('C2').ratio>1?'FAIL':'PASS')
 assert.equal(deckPositionDcMap(input.envelopes.service,deckPositionCapacity(deckCompleteChecks(example({service:{fcMPa:null}})),'service')).spans[0].points[1].plus.ratio,null)
})
test('I18n technical symbols and domain-specific names survive EN/VI toggles',()=>{
 for(const locale of ['en','vi']){
  assert.ok(deckText(locale,'summary'))
  assert.ok(deckText(locale,'confirmedNote').includes("f'c"))
 }
 assert.equal(deckText('vi','nav'),'MỤC LỤC')
})
test('UI integrates fixed tree, red rebar, qualified report, summary and proper bilingual controls',()=>{
 const page=ui('DeckSlabView.vue')
 const stage=ui('DeckSlabStageSetup.vue')
 const resistance=ui('DeckAutomaticResistancePanel.vue')
 const summary=ui('DeckFinalDesignSummary.vue')
 const image=ui('DeckRebarIllustration.vue')
 assert.match(page,/position:sticky/)
 assert.match(page,/activeLocale='vi'/)
 assert.match(page,/activeLocale='en'/)
 assert.match(page,/stageSetup\.value\?\.selectDesignStage/)
 assert.match(stage,/@report-update="captureResistance"/)
 assert.match(stage,/<DeckFinalDesignSummary /)
 assert.match(resistance,/<DeckRebarIllustration /)
 assert.match(resistance,/report-update/)
 assert.match(resistance,/completeStatusLabel/)
 assert.match(summary,/v-for="span in map\.spans"/)
 assert.match(image,/fill="#c3282e"/)
 assert.match(page,/deckslab-final-design/)
})
test('Analysis and combo solver source files remain read-only integrations',()=>{
 const stage=ui('DeckSlabStageSetup.vue')
 assert.match(stage,/solveDeckBeam/)
 assert.match(stage,/designDeckComboEnvelope/)
 assert.match(stage,/calculateFactoredStageLoad/)
})
