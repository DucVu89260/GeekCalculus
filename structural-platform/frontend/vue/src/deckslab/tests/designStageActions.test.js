import test from 'node:test'
import assert from 'node:assert/strict'
import {calculateFactoredStageLoad,defaultDesignFactors as F} from '../designStageActions.js'
import {constructionDefaultLoads as C,serviceDefaultLoads as S} from '../stageLoadCases.js'
import {solveDeckBeam} from '../beamAnalysis.js'
const D={steel:.082,concrete:2.520,reinforcement:.052}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`)
test('ANSI/SDI C-2017 §2.4 wet concrete factors distinguish fresh concrete from deck',()=>{
 const r=calculateFactoredStageLoad('construction','wet',D,C,F.construction)
 assert.equal(r.status,'SUPPORTED')
 const expected=1.2*.082+1.6*2.52+1.2*.052+1.4*.960
 near(r.designKnM2,expected)
 near(r.nominalKnM2,.082+2.52+.052+.960)
 assert.equal(r.parts.find(p=>p.key==='D_CONCRETE').factor,1.6)
 assert.equal(r.parts.find(p=>p.key==='L_CONST').factor,1.4)
 assert.equal(r.parts.find(p=>p.key==='L_PREPOUR'),undefined)
})
test('ANSI/SDI bare deck excludes concrete mesh and wet construction live',()=>{
 const r=calculateFactoredStageLoad('construction','bare',D,C,F.construction)
 near(r.designKnM2,1.2*.082+1.4*2.4)
 assert.equal(r.parts.find(p=>p.key==='D_CONCRETE'),undefined)
 assert.equal(r.parts.find(p=>p.key==='L_CONST'),undefined)
})
test('ASCE 7-16 service LRFD gravity 1.2D +1.6L applies to COL and SDL as dead loads',()=>{
 const loads={...S,col:.3,otherDead:.5,mell:3}
 const r=calculateFactoredStageLoad('service','serviceTotal',D,loads,F.service)
 near(r.designKnM2,1.2*(.082+2.52+.052+.3+.5)+1.6*3)
 near(r.nominalKnM2,.082+2.52+.052+.3+.5+3)
 assert.equal(r.parts.find(p=>p.key==='COL').factor,1.2)
 assert.equal(r.parts.find(p=>p.key==='SDL').factor,1.2)
})
test('factored elastic moment/shear on 2.5m simple span is derived from factored design load',()=>{
 const d=calculateFactoredStageLoad('service','serviceTotal',D,S,F.service)
 const beam=solveDeckBeam({spansM:[2.5],loadsKnM:[d.designKnM2]})
 near(beam.MmaxKnM,d.designKnM2*2.5**2/8)
 near(beam.VmaxAbsKn,d.designKnM2*2.5/2)
 near(beam.NKn,0)
 near(beam.equilibrium.residualKn,0)
})
test('custom factors propagate without modifying characteristic load',()=>{
 const a=calculateFactoredStageLoad('service','serviceTotal',D,S,F.service)
 const b=calculateFactoredStageLoad('service','serviceTotal',D,S,{...F.service,live:1.8})
 near(b.designKnM2-a.designKnM2,.2*S.mell)
 near(a.nominalKnM2,b.nominalKnM2)
})
test('zero/nonuniform loads still work, zero factor is allowable for a disabled component',()=>{
 const r=calculateFactoredStageLoad('construction','wet',D,{...C,equipment:.5},
   {...F.construction,equipment:0})
 near(r.parts.find(p=>p.key==='E_CONST').designKnM2,0)
})
test('invalid factors and unimplemented line and service point actions fail closed',()=>{
 assert.throws(()=>calculateFactoredStageLoad('service','serviceTotal',D,S,{...F.service,live:NaN}))
 assert.throws(()=>calculateFactoredStageLoad('construction','wet',D,C,{...F.construction,concrete:-1}))
 assert.throws(()=>calculateFactoredStageLoad('construction','point',D,C,{...F.construction,point:undefined}))
 assert.equal(calculateFactoredStageLoad('construction','point',D,{...C,line:1},F.construction).status,'NOT_APPLICABLE')
 assert.equal(calculateFactoredStageLoad('service','serviceTotal',D,{...S,point:2},F.service).status,'NOT_APPLICABLE')
})
