import test from 'node:test'
import assert from 'node:assert/strict'
import {assembleStageUniformLoad,constructionDefaultLoads,serviceDefaultLoads} from '../stageLoadCases.js'
const d={steel:.100,concrete:2.500,reinforcement:.050}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,`${a} vs ${b}`)
test('construction and service field schemas are disjoint except explicitly separate D_EXTRA and alternatives',()=>{
 const a=Object.keys(constructionDefaultLoads),b=Object.keys(serviceDefaultLoads)
 assert.equal('col' in constructionDefaultLoads,false)
 assert.equal('mell' in constructionDefaultLoads,false)
 assert.equal('constructionLive' in serviceDefaultLoads,false)
 assert.equal('prePourLive' in serviceDefaultLoads,false)
 assert.ok(a.includes('constructionLive')&&b.includes('mell'))
})
test('wet placement includes only wet D and its construction actions, not service loads or bare-deck 50 psf',()=>{
 const loads={...constructionDefaultLoads,constructionLive:.96,prePourLive:2.4,equipment:.3,otherDead:.15}
 const r=assembleStageUniformLoad('construction','wet',d,loads)
 close(r.uniformLoadKnM2,2.65+.96+.3+.15)
 assert.equal(r.terms.L_PREPOUR,undefined)
 assert.equal(r.terms.MELL,undefined)
})
test('bare deck excludes fresh concrete, reinforcing mesh and wet-placement live load',()=>{
 const r=assembleStageUniformLoad('construction','bare',d,{...constructionDefaultLoads})
 close(r.uniformLoadKnM2,.1+2.4)
 assert.equal(r.terms.D,undefined)
 assert.equal(r.terms.L_CONST,undefined)
})
test('construction concentrated alternative explicitly disables analysis',()=>{
 const r=assembleStageUniformLoad('construction','point',d,constructionDefaultLoads)
 assert.equal(r.status,'NOT_APPLICABLE')
 assert.equal(r.uniformLoadKnM2,null)
})
test('service analysis excludes construction activity and separates dead from live',()=>{
 const total=assembleStageUniformLoad('service','serviceTotal',d,serviceDefaultLoads)
 const dead=assembleStageUniformLoad('service','dead',d,serviceDefaultLoads)
 const live=assembleStageUniformLoad('service','live',d,serviceDefaultLoads)
 close(dead.uniformLoadKnM2,2.65+1)
 close(live.uniformLoadKnM2,3)
 close(total.uniformLoadKnM2,dead.uniformLoadKnM2+live.uniformLoadKnM2)
 assert.equal(total.terms.L_CONST,undefined)
 assert.equal(total.terms.E_CONST,undefined)
})
test('unsupported line and service point loads never silently disappear from solver output',()=>{
 assert.equal(assembleStageUniformLoad('service','serviceTotal',d,{...serviceDefaultLoads,point:2}).status,'NOT_APPLICABLE')
 assert.equal(assembleStageUniformLoad('construction','wet',d,{...constructionDefaultLoads,line:1}).status,'NOT_APPLICABLE')
})
test('reject negative and invalid load inputs',()=>{
 assert.throws(()=>assembleStageUniformLoad('construction','wet',d,{...constructionDefaultLoads,constructionLive:-1}))
 assert.throws(()=>assembleStageUniformLoad('service','serviceTotal',d,{...serviceDefaultLoads,mell:NaN}))
})
