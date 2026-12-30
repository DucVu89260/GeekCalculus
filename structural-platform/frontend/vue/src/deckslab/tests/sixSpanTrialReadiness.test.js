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
import {deckCompleteChecks} from '../deckCompleteChecks.js'
import {example} from './deckCompleteChecks.test.js'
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
 assert.match(s,/kMethod:'embossment'/)
})
test('without embossment data only the composite flexure waits for input; every other check has a D/C',()=>{
 const r=deckCompleteChecks(example({spansM:Array(6).fill(2.25),mell:18,service:{kMethod:'embossment'}}))
 const open=r.rows.filter(x=>!Number.isFinite(x.ratio)&&x.status!=='NOT_APPLICABLE')
 assert.deepEqual(open.map(x=>[x.id,x.status,x.reasonCode]),[['S1','INPUT_REQUIRED','EMBOSSMENT_INPUT']])
 assert.ok(r.rows.every(x=>x.status!=='REVIEW_REQUIRED'))
})
