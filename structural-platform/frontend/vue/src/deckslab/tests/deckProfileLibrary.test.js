import test from 'node:test'
import assert from 'node:assert/strict'
import {example} from './deckCompleteChecks.test.js'
import {deckCompleteChecks} from '../deckCompleteChecks.js'
import {deckProfileDefaults,deckProfileGeometry} from '../deckProfileGeometry.js'
import {DECK_PROFILE_LIBRARY,applyDeckProfile,isLibraryShape} from '../deckProfileLibrary.js'
import {stiffenedFlangeWidth} from '../aisiIntermediateStiffener.js'
import {aisiDeckEffectivePair,aisiEffectiveWidth} from '../aisiDeckEffectiveWidth.js'
import {embossmentPreset,sdiEmbossmentFactor} from '../sdiEmbossmentFactor.js'
import {buildDeckReport,deckReportHtml} from '../deckCalculationReport.js'
const near=(a,b,rel)=>assert.ok(Math.abs(a-b)<=rel*Math.abs(b),`${a} != ${b}`)
const at=(id,extra={})=>applyDeckProfile({...deckProfileDefaults,...extra},id)
const EF={FyMPa:350,EMPa:203000,nu:.3}

// Values of the DXF models at t = 0.91 mm, with 2 mm bend radii. This model has sharp
// corners, which adds up to 1 % of length and moves area to the extreme fibres.
const DXF={TL_H50W1000:[1097.388,25.921,513267.6,62.093,1205.921],TL_H50W930:[1173.096,24.791,519758.9,66.839,1198.879],
 TL_H75W900:[1240.626,39.402,1210281.8,67.956,1226.993],GB_H75W870:[1247.387,39.411,1237843.2,71.354,1192.557]}
test('gross properties of the four profiles agree with the DXF models',()=>{
 for(const [id,[A,y,I,angle,length]] of Object.entries(DXF)){
  const p=at(id,{nominalThicknessMm:.95}),g=deckProfileGeometry(p)
  near(g.gross.areaMm2M,A,.01);near(g.gross.centroidYmm,y,.002);near(g.gross.inertiaMm4M,I,.01);near(g.webAngleDeg,angle,1e-4)
  near(g.developedLengthMm*p.ribsPerSheet,length,.01)
  near(g.gross.sectionModulusTopMm3M,g.gross.inertiaMm4M/(p.deckDepthMm-g.gross.centroidYmm),1e-12)
  // Weighted segments close over exactly one pitch.
  near(g.segments.reduce((a,s)=>a+s.dx*s.weight,0),p.pitchMm,1e-9)
 }
})
test('side-lap valley: average width restores the sheet dimensions',()=>{
 for(const [id,inner,lap] of [['TL_H50W1000',135,130],['TL_H50W930',94,104]]){
  const f=deckProfileGeometry(at(id)).flanges.bottom
  near(f[0].widthMm,inner,1e-9);assert.equal(f[1].widthMm,lap);assert.ok(f[0].stiffener&&!f[1].stiffener)
 }
})
test('one intermediate stiffener, hand calculation of AISI Appendix 1 §1.4.1.1',()=>{
 // Crest of H75W900: bo 130, stiffener 20/10 x 7, t 0.91.
 const t=.91,leg=Math.sqrt(25+49),As=t*(10+2*leg),Isp=t*(490+2*leg*49/3)
 const g=10.92*Isp/(130*t**3),d=As/(130*t),b2=Math.sqrt(1+2*g)
 const kd=((1+b2)**2+2*g)/(b2*(1+2*d)),kloc=4*(130/55)**2,h=80,R=(11-130/80)/5,k=Math.min(R*kd,kloc)
 const Fcr=k*Math.PI**2*203000/10.92*(t/130)**2,l=Math.sqrt(350/Fcr),rho=(1-.22/l)/l
 const r=stiffenedFlangeWidth({widthMm:130,stiffener:{widthMm:20,faceMm:10,depthMm:7},tMm:t,webMm:h,fMPa:350,EMPa:203000,nu:.3})
 near(r.kd,kd,1e-9);near(r.kloc,kloc,1e-9);near(r.R,R,1e-9);near(r.rho,rho,1e-9);near(r.effectiveWidthMm,rho*(110+As/t),1e-9)
 // A vanishing stiffener leaves the plain plate in the distortional mode: kd = 4.
 near(stiffenedFlangeWidth({widthMm:130,stiffener:{widthMm:1e-6,faceMm:1e-7,depthMm:1e-6},tMm:t,webMm:h,fMPa:350,EMPa:203000,nu:.3}).kd,4,1e-3)
})
test('stiffeners raise the effective modulus; the unstiffened lap lowers it',()=>{
 for(const id of Object.keys(DXF)){
  const p=at(id),plain={...p,topStiffenerWidthMm:null,topStiffenerFaceMm:null,topStiffenerDepthMm:null}
  const a=aisiDeckEffectivePair(deckProfileGeometry(p),p,EF),b=aisiDeckEffectivePair(deckProfileGeometry(plain),plain,EF)
  assert.equal(a.status,'PRELIMINARY_EWM')
  assert.ok(a.positive.effectiveSectionModulusMm3M>b.positive.effectiveSectionModulusMm3M,id)
 }
 const p=at('TL_H75W900'),all={...p,lapFlatMm:null},S=q=>aisiDeckEffectivePair(deckProfileGeometry(q),q,EF).negative.effectiveSectionModulusMm3M
 assert.ok(S(p)<S(all))
})
test('stocky sections keep the full gross section in bending',()=>{
 const p=at('TL_H75W900',{nominalThicknessMm:4.04}),g=deckProfileGeometry(p),e=aisiDeckEffectivePair(g,p,{...EF,FyMPa:50})
 assert.ok(e.positive.flanges.every(f=>f.rho===1));near(e.positive.areaMm2M,g.gross.areaMm2M,1e-9)
 // The flange is lumped at its centroid (§1.4.1), so only its own small inertia is lost.
 near(e.positive.inertiaMm4M,g.gross.inertiaMm4M,.003)
})
test('invalid stiffener and lap input is refused',()=>{
 const p=at('TL_H75W900')
 for(const x of [{topStiffenerDepthMm:40},{topStiffenerWidthMm:140},{topStiffenerFaceMm:null},{lapFlatMm:400}])assert.throws(()=>deckProfileGeometry({...p,...x}))
})
test('library selection changes the shape only and detects edits',()=>{
 const p=at('GB_H75W870',{nominalThicknessMm:1.2,slabTotalDepthMm:170})
 assert.equal(p.nominalThicknessMm,1.2);assert.equal(p.slabTotalDepthMm,170);assert.ok(isLibraryShape(p))
 assert.ok(!isLibraryShape({...p,topFlatMm:120}));assert.ok(isLibraryShape({...p,name:'x'}));assert.equal(at('').libraryId,null)
 assert.equal(applyDeckProfile(at('TL_H50W1000'),'PROSCO_H50W1000').topStiffenerWidthMm,null)
})
test('embossment preset meets the minimum of Table A2-1 for 50 and 75 mm decks',()=>{
 for(const [id,ps] of [['TL_H50W930',12],['TL_H75W900',18]]){const p=at(id),e=sdiEmbossmentFactor(p,deckProfileGeometry(p),embossmentPreset(p.deckDepthMm));assert.equal(e.status,'COMPUTED');near(e.ps,ps,1e-9)}
})
test('every library profile gives a D/C for each applicable check and a clean report',()=>{
 for(const {id,shape} of DECK_PROFILE_LIBRARY)for(const nominalThicknessMm of [.75,.95,1.2])for(const shores of [0,1]){
  const input=example({spansM:[2.25,2.25,2.25],shores,profile:{...at(id),nominalThicknessMm},service:{kMethod:'embossment',...embossmentPreset(shape.deckDepthMm)}}),r=deckCompleteChecks(input)
  for(const x of r.rows)assert.ok(x.status==='NOT_APPLICABLE'?x.id==='S2':x.ratio>0,`${id} ${nominalThicknessMm} ${x.id} ${x.status}`)
  assert.ok(r.overall.basis.includes('PROFILE_DRAWING'))
  for(const locale of ['vi','en'])assert.doesNotMatch(deckReportHtml(buildDeckReport(input,r,{locale}),x=>x),/NaN|undefined|Infinity/)
 }
})
