/** Limits read from the ANSI/SDI C-2017 text; expected values are hand calculations. */
import test from 'node:test'
import assert from 'node:assert/strict'
import {example} from './deckCompleteChecks.test.js'
import {deckCompleteChecks} from '../deckCompleteChecks.js'
import {buildDeckReport,deckReportHtml} from '../deckCalculationReport.js'
import {sdiShearArea} from '../sdiShearArea.js'
import {sdiDeckDesignFy,sdiLambda,sdiConcreteModulus} from '../lrfdResistanceFactors.js'
import {solveDeckBeam,quickDeckMoments} from '../beamAnalysis.js'
import {deckProfileDefaults} from '../deckProfileGeometry.js'

const near=(a,b,rel=1e-6)=>assert.ok(Math.abs(a-b)<=rel*Math.max(1,Math.abs(b)),`${a} != ${b}`)
const service=(form,extra={})=>deckCompleteChecks(example({service:{K:.8,...form},...extra}))
const byId=(r,id)=>r.rows.find(x=>x.id===id)

test('§2.1.C.2 design yield stress of the deck as reinforcement',()=>{
 assert.equal(sdiDeckDesignFy(350,'atLeast10'),345);assert.equal(sdiDeckDesignFy(275,'atLeast10'),275)
 assert.equal(sdiDeckDesignFy(350,'below10'),262.5);assert.equal(sdiDeckDesignFy(550,'below10'),345)
 const a=byId(service({deckElongation:'atLeast10'}),'S1'),b=byId(service({deckElongation:'below10'}),'S1'),u=byId(service({}),'S1')
 near(b.capacity/a.capacity,262.5/345);near(u.capacity,a.capacity)
 assert.ok(u.conditions.includes('DECK_ELONGATION'));assert.ok(!a.conditions.includes('DECK_ELONGATION'))
 near(a.capacity,.85*.8*345*a.data.IcrMm4M/a.data.steelDistanceMm/1e6)
})
test('§2.1.C.2 does not reduce the deck as a form (AISI governs)',()=>{
 const a=service({deckElongation:'atLeast10'}),b=service({deckElongation:'below10'})
 for(const id of ['C1','C2','C3'])assert.equal(byId(a,id).capacity,byId(b,id).capacity)
})
test('§2.1.C and Appendix 2 limits stop the calculation',()=>{
 assert.equal(byId(service({},{profile:{steelFyMPa:220}}),'S1').reasonCode,'FY_BELOW_SDI')
 assert.equal(byId(service({},{profile:{steelFyMPa:220}}),'S4').reasonCode,'SHEAR_BELOW_SDI')
 // offset 41.67 mm over 50 mm: 50.2 degrees
 const flat={profile:{topFlatMm:125,bottomFlatMm:125}}
 assert.equal(byId(service({},flat),'S1').reasonCode,'APP2_LIMITS')
 assert.notEqual(byId(service({compositeMethod:'testedShearBond',testedVtKnPerM:80},flat),'S1').reasonCode,'APP2_LIMITS')
 assert.equal(byId(service({},{profile:{deckDepthMm:80,slabTotalDepthMm:180}}),'S1').reasonCode,'APP2_LIMITS')
})
test('§2.4.B.9 lambda and Appendix 5 modulus follow the 2100 kg/m3 limit',()=>{
 assert.equal(sdiLambda(24),1);assert.equal(sdiLambda(18),.75)
 assert.equal(sdiLambda(2100*9.80665/1000),.75);assert.equal(sdiLambda(2101*9.80665/1000),1)
 near(sdiConcreteModulus(25,24),23500);near(sdiConcreteModulus(25,1800*9.80665/1000),.043*1800**1.5*5)
 const n=byId(service({}),'S4').data,l=byId(service({},{profile:{concreteUnitWeightKnM3:18}}),'S4').data
 near(l.Vc,.75*n.Vc);near(l.cap,n.cap)
})
test('Figure 2-1 shear area: separate blocks and blocks limited by the pitch',()=>{
 // 300 pitch, 100 crest and bottom flats, 50 deep, slope 1:1.
 const p={pitchMm:300,topFlatMm:100,bottomFlatMm:100,deckDepthMm:50}
 const free=sdiShearArea({...p,slabTotalDepthMm:90}) // crest 200, surface 280 < 300
 assert.equal(free.overlap,false);near(free.AcMm2M,(150*50+240*40)*1000/300)
 const cut=sdiShearArea({...p,slabTotalDepthMm:150})  // surface 400 -> 300
 assert.equal(cut.overlap,true);near(cut.AcMm2M,(150*50+250*100)*1000/300)
 const box=sdiShearArea({pitchMm:200,topFlatMm:100,bottomFlatMm:100,deckDepthMm:50,slabTotalDepthMm:150})
 near(box.AcMm2M,100*150*5)
 assert.equal(sdiShearArea({...deckProfileDefaults,slabTotalDepthMm:40}),null)
})
test('Appendix 1 Figure 1 and 2 coefficients agree with the beam solver',()=>{
 const zero=n=>Array(n).fill(0)
 for(const [n,PL,wl2] of [[1,.25,.125],[2,.203,.096],[3,.20,.094]]){
  const spansM=Array(n).fill(2)
  near(solveDeckBeam({spansM,loadsKnM:zero(n),pointLoad:{span:1,PKn:3,aM:1}}).MmaxKnM,PL*3*2,.006)
  near(solveDeckBeam({spansM,loadsKnM:[5,...zero(n-1)]}).MmaxKnM,wl2*5*4,.006)
  assert.match(quickDeckMoments({spansM,loadsKnM:spansM.map(()=>5)}).source,/C-2017/)
 }
 near(-solveDeckBeam({spansM:[2,2],loadsKnM:[5,5]}).MminKnM,.125*20,.006)
 near(-solveDeckBeam({spansM:[2,2,2],loadsKnM:[5,5,0]}).MminKnM,.117*20,.006)
})
test('report shows the design yield stress, Figure 2-1 and lightweight branches in both languages',()=>{
 for(const locale of ['vi','en'])for(const extra of [{},{profile:{concreteUnitWeightKnM3:18}}])for(const deckElongation of ['unconfirmed','below10']){
  const input=example({service:{K:.8,deckElongation,concentratedKn:0},...extra}),out=deckReportHtml(buildDeckReport(input,deckCompleteChecks(input),{locale}),x=>x)
  assert.match(out,/f_\{yd\}/);assert.match(out,locale==='vi'?/Theo Hình 2-1/:/Per Figure 2-1/)
  assert.doesNotMatch(out,/undefined|NaN/);assert.equal(out.includes('0.043'),Boolean(extra.profile))
 }
})
