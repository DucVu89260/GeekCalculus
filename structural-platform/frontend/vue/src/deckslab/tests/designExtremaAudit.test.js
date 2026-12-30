import test from 'node:test'
import assert from 'node:assert/strict'
import {solveDeckBeam} from '../beamAnalysis.js'
import {beamForceExtrema} from '../beamForceExtrema.js'
import {designDeckComboEnvelope} from '../namedLoadCombos.js'
import {constructionDefaultLoads as C,serviceDefaultLoads as S} from '../stageLoadCases.js'
import {defaultDesignFactors as F} from '../designStageActions.js'
const dead={steel:.082,concrete:2.520,reinforcement:.052}
const close=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<=eps,`${a} !== ${b}`)
test('Analytical single-span check for both construction and service: M=qL²/8, V=qL/2',()=>{
 for(const stage of ['construction','service']){
  const env=designDeckComboEnvelope({stage,dead,loads:stage==='construction'?{...C,point:0}:S,
    spansM:[2.5],factors:F[stage]})
  const q=env.combinations.reduce((v,c)=>Math.max(v,c.designKnM2),0)
  close(env.governing.Mmax.value,q*2.5*2.5/8)
  close(env.governing.Mmin.value,0)
  close(env.governing.Vmax.value,q*2.5/2)
  close(env.governing.Vmin.value,-q*2.5/2)
  close(Math.abs(env.governing.Vabs.value),q*2.5/2)
 }
})
test('Independent two-span all-loaded analytical stiffness reference',()=>{
 const q=5.537,L=2.5
 const a=solveDeckBeam({spansM:[L,L],loadsKnM:[q,q]})
 const e=beamForceExtrema(a)
 close(e.Mmin.value,-q*L*L/8)
 close(e.Mmax.value,9*q*L*L/128)
 close(e.Vmax.value,5*q*L/8)
 close(e.Vmin.value,-5*q*L/8)
 close(a.reactionsKn.reduce((sum,r)=>sum+r,0),2*q*L)
})
test('Absolute shear per span is nonnegative and retains physically signed source for up to six spans',()=>{
 for(const stage of ['construction','service'])for(let n=1;n<=6;n++){
  const env=designDeckComboEnvelope({stage,dead,loads:stage==='construction'?C:S,
    spansM:Array.from({length:n},(_,i)=>2+.2*i),factors:F[stage]})
  assert.equal(env.status,'ENVELOPE_ANALYSIS')
  for(const p of env.perSpan){
   close(p.Vabs.value,Math.max(Math.abs(p.Vmax.value),Math.abs(p.Vmin.value)))
   assert.ok(p.Vabs.value>=0)
   assert.ok(['C-WET','C-BARE','C-POINT','S-D','S-DL'].includes(p.Vabs.comboId))
  }
  for(const k of ['Mmax','Mmin','Vmax','Vmin']){
   const g=env.governing[k]
   const fromCases=env.cases.map(c=>c.extrema[k].value)
   const target=k==='Mmin'||k==='Vmin'?Math.min(...fromCases):Math.max(...fromCases)
   close(g.value,target)
   assert.ok(env.cases.find(c=>c.caseId===g.caseId))
  }
 }
})
test('Construction and service extremes are reported with governing combo and location',()=>{
 for(const stage of ['construction','service']){
  const env=designDeckComboEnvelope({stage,dead,loads:stage==='construction'?C:S,
    spansM:[2.5,2.5,2.5],factors:F[stage]})
  for(const k of ['Mmax','Mmin','Vmax','Vmin']){
   const x=env.governing[k]
   assert.ok(x.span>=1&&x.span<=3)
   assert.ok(x.globalXM>=0&&x.globalXM<=7.5)
   assert.ok(x.comboName&&x.patternName)
  }
 }
})

test('Independent 3×2.5 m LRFD construction (uniform loads) & service governing M/V benchmark',()=>{
 const fixtures=[
  {stage:'construction',loads:{...C,point:0},factors:F.construction,
   maxima:{Mmax:3.48993241,Mmin:-4.02700000,Vmax:8.53180000,Vmin:-8.53180000},
   combos:{Mmax:'C-WET',Mmin:'C-WET',Vmax:'C-WET',Vmin:'C-WET'}},
  {stage:'service',loads:S,factors:F.service,
   maxima:{Mmax:5.21199760,Mmin:-6.24050000,Vmax:13.97720000,Vmin:-13.97720000},
   combos:{Mmax:'S-DL',Mmin:'S-DL',Vmax:'S-DL',Vmin:'S-DL'}},
 ]
 for(const f of fixtures){
  const e=designDeckComboEnvelope({stage:f.stage,dead,loads:f.loads,
    spansM:[2.5,2.5,2.5],factors:f.factors})
  for(const key of ['Mmax','Mmin','Vmax','Vmin']){
   close(e.governing[key].value,f.maxima[key],1e-6)
   assert.equal(e.governing[key].comboId,f.combos[key])
  }
 }
})
