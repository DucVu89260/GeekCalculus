import test from 'node:test'
import assert from 'node:assert/strict'
import {deckCompleteChecks} from '../deckCompleteChecks.js'
import {buildDeckReport,deckReportHtml} from '../deckCalculationReport.js'
import {sdiEmbossmentFactor,minimumEmbossmentFactor} from '../sdiEmbossmentFactor.js'
import {sdiOverReinforcedMoment} from '../compositeServiceDesign.js'
import {crackedSteelTransformedSlabSection} from '../crackedCompositeSection.js'
import {topBarDevelopment} from '../aciDevelopment.js'
import {deckProfileDefaults,deckProfileGeometry} from '../deckProfileGeometry.js'
import {example} from './deckCompleteChecks.test.js'
const near=(a,b,rel=1e-6)=>assert.ok(Math.abs(a-b)<=rel*Math.max(1,Math.abs(b)),`${a} != ${b}`)
const byId=(r,id)=>r.rows.find(x=>x.id===id)
const factor=(input,p={})=>{const profile={...deckProfileDefaults,...p};return sdiEmbossmentFactor(profile,deckProfileGeometry(profile),input)}
const type1={kMethod:'embossment',embossmentType:1,embossmentHeightMm:1.5,embossmentL1Mm:35,embossmentS1Mm:30}

test('App. 2 K for the three embossment types equals an inch-unit hand calculation',()=>{
 // H50W1000: web projection 31.667, slope length 59.184, angle 57.65 deg, R + t/2 = 2.555 mm.
 const Dw=(59.1843-2*2.555*Math.tan(57.6525/2*Math.PI/180))/25.4,ph=2/25.4,t=1.11/25.4
 const one=factor({...type1,embossmentHeightMm:2})
 near(one.Dw/25.4,Dw,1e-4);assert.equal(one.ps,14);near(one.K1,.07*Math.sqrt(Dw)/ph,1e-4);assert.equal(one.K,1)
 assert.equal(factor(type1).K1,1.55);near(factor(type1).K,1.4/1.55)
 const two=factor({embossmentType:2,embossmentHeightMm:2,embossmentL1Mm:20,embossmentL2Mm:20,embossmentS1Mm:50})
 near(two.ps,9.6);near(two.K1,15*t/(Dw*Math.sqrt(ph)),1e-4)
 const three=factor({embossmentType:3,embossmentHeightMm:2,embossmentL1Mm:35,embossmentS1Mm:60,embossmentL2Mm:20,embossmentS2Mm:40})
 near(three.ps,13);near(three.K1,(one.K1*7+two.K1*6)/13)
})
test('embossments outside Appendix 2 give no K',()=>{
 assert.equal(factor({...type1,embossmentHeightMm:.8}).reasonCode,'EMBOSSMENT_HEIGHT')
 assert.equal(factor({...type1,embossmentL1Mm:29}).reasonCode,'EMBOSSMENT_FACTOR') // ps 11.6 < 12
 assert.equal(factor({...type1,embossmentS1Mm:null}).reasonCode,'EMBOSSMENT_INPUT')
 assert.deepEqual([38,51,60,75,76.2,90].map(d=>minimumEmbossmentFactor(1,d)),[5.5,12,18,18,18,null])
 const r=byId(deckCompleteChecks(example({service:{...type1,embossmentHeightMm:.8}})),'S1')
 assert.equal(r.status,'INPUT_REQUIRED');assert.equal(r.ratio,null)
})
test('K from embossment dimensions needs no manufacturer certificate',()=>{
 const r=deckCompleteChecks(example({spansM:[1.5,1.5,1.5],service:{...type1,deckElongation:'atLeast10'}})),s=byId(r,'S1')
 assert.equal(s.status,'OK');assert.equal(r.overall.status,'OK');assert.ok(s.basis.includes('EMBOSSMENT_DRAWING'))
 near(s.capacity,.85*1.4/1.55*s.data.MyKnMPerM)
})
test('over-reinforced flexure follows equilibrium and strain compatibility',()=>{
 const profile={...deckProfileDefaults,pitchMm:150,topFlatMm:60,bottomFlatMm:60,deckDepthMm:38,nominalThicknessMm:2.54,slabTotalDepthMm:90}
 const g=deckProfileGeometry(profile),o=sdiOverReinforcedMoment(g,profile,{fcMPa:21,FyMPa:345,elongation:'atLeast10',K:1,MyKnMPerM:1e3})
 const d=90-g.gross.centroidYmm,As=g.gross.areaMm2M
 let lo=1,hi=d;for(let i=0;i<80;i++){const c=(lo+hi)/2;21*.85*1000*c>As*203000*.003*(d-c)/c?hi=c:lo=c}
 near(o.cMm,lo,1e-9);near(o.concreteKnMPerM,21*.85*1000*lo*(d-.85*lo/2)/1e6,1e-9)
 near(o.bottomStrain,.003*(90-lo)/lo,1e-9);assert.equal(o.status,o.bottomStrain<=345/203000?'CALCULATED':'DECK_YIELDS')
 near(sdiOverReinforcedMoment(g,profile,{fcMPa:21,FyMPa:345,elongation:'atLeast10',K:.5,MyKnMPerM:10}).availableKnMPerM,4.25)
})
test('cracked neutral axis stops at the concrete above the deck, Eq. A5-1',()=>{
 const input={steelAreaPerWidth:6000,fullSteelInertiaPerWidth:1e6,stripWidth:1000,deckCentroidDepth:90,concreteCover:50,steelModulus:203000,concreteModulus:23000}
 const n=203/23,r=crackedSteelTransformedSlabSection(input)
 assert.equal(r.neutralAxisFromTop,50);assert.equal(r.limitedToTopping,true)
 near(r.crackedInertiaTransformedToSteel,1000*50**3/(3*n)+6000*40**2+1e6)
 assert.equal(crackedSteelTransformedSlabSection({...input,steelAreaPerWidth:1000}).limitedToTopping,false)
})
test('interior supports use the H3 exception for closely spaced webs, others do not',()=>{
 const c=byId(deckCompleteChecks(example()),'C7')
 assert.equal(c.data.exemptFromH3,true);near(c.data.webSpacingMm,1000/3-135);near(c.ratio,Math.max(c.data.individualP,c.data.individualM))
 const wide=byId(deckCompleteChecks(example({profile:{pitchMm:460,topFlatMm:195,bottomFlatMm:195}})),'C7')
 assert.equal(wide.data.exemptFromH3,false);near(wide.ratio,Math.max(wide.data.individualP,wide.data.individualM,wide.data.interaction))
})
test('fasteners at more than 460 mm fall back to the unfastened coefficients',()=>{
 const run=p=>byId(deckCompleteChecks(example({profile:p})),'C4').data.fastened
 assert.equal(run({deckFastenedToSupport:true,fastenerSpacingMm:300}),true)
 assert.equal(run({deckFastenedToSupport:true,fastenerSpacingMm:500}),false)
 assert.equal(run({deckFastenedToSupport:false,fastenerSpacingMm:300}),false)
})
test('AISI Table B4.1-1 limits stop the deck checks',()=>{
 const r=deckCompleteChecks(example({profile:{steelFyMPa:560}}))
 assert.ok(r.construction.rows.every(x=>x.reasonCode==='B4_LIMITS'))
})
test('an entered deck strength asks for its source',()=>{
 const r=deckCompleteChecks(example({construction:{flexureAvailablePositive:9}}))
 assert.ok(byId(r,'C1').conditions.includes('ENTERED_STRENGTH'));assert.deepEqual(byId(r,'C2').conditions,[])
})
test('ACI 318-19 development length: D10 grade 400 in f\'c 24 concrete',()=>{
 const r=topBarDevelopment({diameterMm:10,spacingMm:200,coverMm:25,fyMPa:400,fcMPa:24})
 near(r.ldMm,400/(2.1*Math.sqrt(24))*10);near(r.lapMm,1.3*r.ldMm)
 assert.equal(topBarDevelopment({diameterMm:22,spacingMm:60,coverMm:20,fyMPa:500,fcMPa:24}).coefficient,1.1)
 assert.equal(topBarDevelopment({diameterMm:6,spacingMm:200,coverMm:25,fyMPa:400,fcMPa:40}).ldMm,300)
})
test('the report prints K, the design basis and the lap length in one language',()=>{
 const input=example({service:type1}),c=deckCompleteChecks(input)
 for(const locale of ['vi','en']){
  const out=deckReportHtml(buildDeckReport(input,c,{locale}),x=>x)
  assert.match(out,/K_3/);assert.match(out,/ell_\{st\}/);assert.doesNotMatch(out,/undefined|NaN/)
  assert.match(out,locale==='vi'?/Giả thiết tính toán phải ghi trên bản vẽ/:/Design basis to be stated on the drawings/)
 }
})
