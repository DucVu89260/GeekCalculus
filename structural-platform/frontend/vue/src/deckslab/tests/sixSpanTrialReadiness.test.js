import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {deckProfileDefaults,deckProfileGeometry} from '../deckProfileGeometry.js'
import {studFromMaterialCode,mainTopRebar} from '../serviceMaterialPresets.js'
import {serviceDefaultLoads} from '../stageLoadCases.js'
import {designDeckComboEnvelope} from '../namedLoadCombos.js'
import {defaultDesignFactors} from '../designStageActions.js'
import {buildDeckStageSummary} from '../deckDesignReport.js'
import {deckReadinessDiagnostics} from '../deckReadinessDiagnostics.js'
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../../components')
const source=name=>readFileSync(resolve(root,name),'utf8')
test('G350, 1.150 mm coated, 1.110 mm design, D19/H120 stud class 5.6 preset stays nonqualified',()=>{
 const p=deckProfileDefaults
 assert.equal(p.steelFyMPa,350)
 assert.equal(p.nominalThicknessMm,1.15)
 assert.ok(Math.abs(deckProfileGeometry(p).designThicknessMm-1.11)<1e-10)
 assert.equal(p.shearStudDiameterMm,19)
 assert.equal(p.shearStudHeightMm,120)
 assert.equal(p.shearStudMaterialCode,'5.6')
 assert.equal(studFromMaterialCode(p.shearStudMaterialCode).application,'BOLT_STYLE_ONLY')
 assert.equal(p.deckFastenedToSupport,false)
 assert.equal(p.fasteningConnectionVerified,false)
})
test('Six spans of 2.25 m and service COL=0.5, MELL=18 are in stage defaults, not solver',()=>{
 const s=source('DeckSlabStageSetup.vue')
 assert.match(s,/const count = ref\(6\)/)
 assert.match(s,/const spans = reactive\(\[2\.25, 2\.25, 2\.25, 2\.25, 2\.25, 2\.25\]\)/)
 assert.match(s,/service: \{\.\.\.serviceDefaultLoads,col:0\.5,mell:18\}/)
 const load={...serviceDefaultLoads,col:.5,mell:18}
 const dead={steel:.1,concrete:2.5,reinforcement:.052}
 const spans=Array(6).fill(2.25)
 const env=designDeckComboEnvelope({stage:'service',dead,loads:load,spansM:spans,
  factors:defaultDesignFactors.service})
 assert.equal(env.status,'ENVELOPE_ANALYSIS')
 assert.ok(env.governing.Mmax.value>0)
 assert.ok(Math.abs(env.governing.Vabs.value)>0)
 assert.equal(env.spansM.length,6)
})
test('Top steel D10A200 and qualified K gating are respected',()=>{
 const steel=mainTopRebar({diameterMm:10,spacingMm:200,grade:'CB400'})
 assert.equal(steel.designation,'D10A200')
 assert.ok(Math.abs(steel.AsMm2M-Math.PI*125)<1e-9)
 const s=source('DeckAutomaticResistancePanel.vue')
 assert.match(s,/K:null,selectedReferenceId:'',qualifiedK:false,qualifiedProfile:false/)
 assert.match(s,/topBarDiameterMm:10,topBarSpacingMm:200/)
 assert.match(s,/How to enter K correctly/)
 assert.match(s,/Do not assume K=1\.000/)
})
test('Missing capacities preserve demands but D/C is absent; diagnostic describes what is missing',()=>{
 const spans=Array(6).fill(2.25)
 const dead={steel:.1,concrete:2.5,reinforcement:.052}
 const loads={...serviceDefaultLoads,col:.5,mell:18}
 const envelope=designDeckComboEnvelope({stage:'service',dead,loads,spansM:spans,
  factors:defaultDesignFactors.service})
 const sum=buildDeckStageSummary('service',envelope,{})
 for(const id of ['S01','S02','S03','S04']){
  const row=sum.rows.find(x=>x.id===id)
  assert.equal(row.status,'REVIEW_REQUIRED')
  assert.ok(row.demand>=0)
  assert.equal(row.ratio,null)
  assert.ok(row.combo!=='—')
 }
 const d=deckReadinessDiagnostics('service',sum.rows,{})
 assert.equal(d.items.length,13)
 assert.ok(d.needs.length>=8)
 assert.ok(d.demandCount>=4)
 assert.equal(d.numericCount,0)
 assert.match(d.items.find(x=>x.id==='S01').action,/embossment K/)
})
test('Construction strength demands shown even when AISI qualification is missing',()=>{
 const env=designDeckComboEnvelope({stage:'construction',
  dead:{steel:.1,concrete:2.5,reinforcement:.052},
  loads:{constructionLive:.96,prePourLive:2.4,equipment:0,otherDead:0,point:2.19,line:0},
  spansM:Array(6).fill(2.25),factors:defaultDesignFactors.construction})
 const r=buildDeckStageSummary('construction',env)
 for(const id of ['C01','C02','C03']){
  const x=r.rows.find(v=>v.id===id)
  assert.ok(x.demand>=0)
  assert.equal(x.ratio,null)
  assert.equal(x.status,'REVIEW_REQUIRED')
 }
})
