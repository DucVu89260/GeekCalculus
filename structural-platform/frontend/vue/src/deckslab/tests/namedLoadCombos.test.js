import test from 'node:test'
import assert from 'node:assert/strict'
import {namedDeckLoadCases,designDeckComboEnvelope} from '../namedLoadCombos.js'
import {constructionDefaultLoads as C,serviceDefaultLoads as S} from '../stageLoadCases.js'
import {defaultDesignFactors as F} from '../designStageActions.js'
const dead={steel:.082,concrete:2.520,reinforcement:.052}
const nearly=(a,b,eps=1e-8)=>assert.ok(Math.abs(a-b)<eps,`expected ${a} ~= ${b}`)
test('Construction has named, independent D/L_CONST/L_PREPOUR/E_CONST/D_CONST load cases',()=>{
 const cases=namedDeckLoadCases('construction',dead,{...C,equipment:.20,otherDead:.15},[2.5,3])
 assert.deepEqual(cases.map(c=>c.name),['D','L_CONST','L_PREPOUR','E_CONST','D_CONST'])
 nearly(cases[0].qKnM2,2.654)
 nearly(cases[1].qKnM2,.960)
 nearly(cases[2].qKnM2,2.400)
 nearly(cases[3].qKnM2,.20)
 assert.ok(cases.every(c=>c.solution.status==='PRELIMINARY_ANALYSIS'))
})
test('Service names D/COL/SDL/MELL and does not include construction temporary loads',()=>{
 const cases=namedDeckLoadCases('service',dead,S,[2.5])
 assert.deepEqual(cases.map(c=>c.name),['D','COL','SDL','MELL'])
 nearly(cases[0].qKnM2,2.654)
 nearly(cases[1].qKnM2,1)
 nearly(cases[3].qKnM2,3)
})
test('Construction LRFD combo envelope includes wet, bare and concentrated-load alternatives',()=>{
 const e=designDeckComboEnvelope({stage:'construction',dead,loads:C,spansM:[2.5,2.5,2.5],factors:F.construction})
 assert.equal(e.status,'ENVELOPE_ANALYSIS')
 assert.deepEqual(e.combinations.map(c=>c.id),['C-WET','C-BARE','C-POINT'])
 assert.equal(e.caseCount,8+8+8*3*21) // C-POINT: 8 patterns, 21 positions in each of 3 spans
 nearly(e.combinations[0].designKnM2,1.2*.082+1.6*2.52+1.2*.052+1.4*.96)
 nearly(e.combinations[1].designKnM2,1.2*.082+1.4*2.4)
 assert.ok(e.cases.some(c=>c.comboId==='C-WET'))
 assert.ok(e.cases.some(c=>c.comboId==='C-BARE'))
})
test('Service LRFD envelope includes 1.4D and 1.2D+1.6L, with common D/COL/SDL classification',()=>{
 const e=designDeckComboEnvelope({stage:'service',dead,loads:S,spansM:[2.5,2.5,2.5],factors:F.service})
 assert.equal(e.status,'ENVELOPE_ANALYSIS')
 assert.deepEqual(e.combinations.map(c=>c.id),['S-D','S-DL'])
 assert.equal(e.caseCount,1+8)
 nearly(e.combinations[0].designKnM2,1.4*(2.654+1))
 nearly(e.combinations[1].designKnM2,1.2*(2.654+1)+1.6*3)
})
test('High additional dead load can make 1.4D govern, not only 1.2D+1.6L',()=>{
 const loads={...S,col:0,otherDead:12,mell:.01}
 const e=designDeckComboEnvelope({stage:'service',dead,loads,spansM:[2.5],factors:F.service})
 assert.equal(e.governing.Mmax.comboId,'S-D')
 assert.ok(e.governing.Mmax.value>0)
})
test('Global and per-span extremes retain source combination, pattern and location',()=>{
 for(let n=1;n<=6;n++){
  const spansM=Array.from({length:n},(_,i)=>1.5+.3*i)
  const e=designDeckComboEnvelope({stage:'service',dead,loads:S,spansM,factors:F.service})
  assert.equal(e.caseCount,1+2**n)
  for(const c of e.cases)assert.ok(Math.abs(c.solution.equilibrium.residualKn)<1e-7)
  for(const key of ['Mmax','Mmin','Vmax','Vmin','Vabs']){
    const x=e.governing[key]
    assert.ok(['S-D','S-DL'].includes(x.comboId))
    assert.ok(typeof x.caseId==='string'&&x.caseId.includes(':P'))
    assert.ok(x.globalXM>=0&&x.globalXM<=spansM.reduce((a,b)=>a+b,0))
  }
  assert.equal(e.perSpan.length,n)
  for(const p of e.perSpan)assert.ok(['S-D','S-DL'].includes(p.Mmax.comboId))
 }
})
test('Service concentrated load stays unsupported',()=>{
 const bad=designDeckComboEnvelope({stage:'service',dead,loads:{...S,point:1},spansM:[2.5],factors:F.service})
 assert.equal(bad.status,'NOT_APPLICABLE')
})
