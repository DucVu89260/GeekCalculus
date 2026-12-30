import test from 'node:test'
import assert from 'node:assert/strict'
import {solveDeckBeam} from '../beamAnalysis.js'
import {designDeckComboEnvelope} from '../namedLoadCombos.js'
import {defaultDesignFactors} from '../designStageActions.js'
import {constructionDefaultLoads,serviceDefaultLoads} from '../stageLoadCases.js'
import {deckPositionDcMap,buildDeckStageSummary,buildDeckOverallSummary,DECK_CHECKS} from '../deckDesignReport.js'
import {deckText,deckCheckLabel} from '../deckI18n.js'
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
    assert.equal(p.shear.status,'REVIEW_REQUIRED')
   }
  }
 }
})
test('Per-position demand is solved from SAME combo-case stiffness state, never summed unrelated extrema',()=>{
 const env=envelope('construction',[2.5,3,2.2,2.5])
 const cap={phiMplus:25,phiMminus:30,phiV:12,flexureQualified:true,shearQualified:true}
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
test('Service negative support steel is used only on verified support sides, never midspan or simple ends',()=>{
 const env=envelope('service',[2.5,2.5,2.5])
 const cap={phiMplus:18,positiveQualified:true,negativeQualified:true,
 negativeBySupport:{'2':12,'3':14},phiV:null,shearQualified:false}
 const map=deckPositionDcMap(env,cap)
 assert.equal(map.spans.length,3)
 assert.equal(map.spans[0].points[0].minus.ratio,null)
 assert.equal(map.spans[0].points[1].minus.ratio,null)
 assert.equal(map.spans[2].points[2].minus.ratio,null)
 assert.equal(map.spans[0].points[2].minus.resistance,12)
 assert.equal(map.spans[1].points[0].minus.resistance,12)
 assert.equal(map.spans[1].points[2].minus.resistance,14)
 assert.equal(map.spans[2].points[0].minus.resistance,14)
})
test('Summary includes 11 construction and 13 service mandatory categories; no manufactured PASS',()=>{
 const c=buildDeckStageSummary('construction',envelope('construction',[2.5]))
 const s=buildDeckStageSummary('service',envelope('service',[2.5]))
 assert.equal(DECK_CHECKS.construction.length,11)
 assert.equal(DECK_CHECKS.service.length,13)
 assert.equal(c.rows.length,11)
 assert.equal(s.rows.length,13)
 assert.equal(c.status,'REVIEW_REQUIRED')
 assert.equal(s.status,'REVIEW_REQUIRED')
 assert.equal(buildDeckOverallSummary(c,s).status,'REVIEW_REQUIRED')
 assert.equal(c.governing,null)
})
test('Qualified capacities produce numeric screens, failures take precedence over missing checks',()=>{
 const env=envelope('construction',[2.5,2.5])
 const c=buildDeckStageSummary('construction',env,{
  flexureQualified:true,phiMplus:.01,phiMminus:.01,shearQualified:true,phiV:.01
 })
 assert.equal(c.status,'FAIL')
 assert.ok(c.maxDC>1)
 assert.equal(c.rows.find(r=>r.id==='C01').status,'SCREENING_ONLY')
 assert.equal(c.rows.find(r=>r.id==='C09').status,'REVIEW_REQUIRED')
 const s=buildDeckStageSummary('service',envelope('service',[2.5,2.5]))
 assert.equal(buildDeckOverallSummary(c,s).status,'FAIL')
})
test('I18n technical symbols and domain-specific names survive EN/VI toggles',()=>{
 for(const locale of ['en','vi']){
  assert.ok(deckText(locale,'summary'))
  assert.ok(deckCheckLabel(locale,'FLEXURE_M_PLUS').includes('M+'))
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
 assert.match(resistance,/useConfirmed/)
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
