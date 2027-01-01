import test from 'node:test'
import assert from 'node:assert/strict'
import {deckProfileDefaults,deckProfileGeometry} from '../deckProfileGeometry.js'
import {aisiEffectiveWidth} from '../aisiDeckEffectiveWidth.js'
import {deckDesignSectionInventory} from '../deckDesignSectionInventory.js'
import {aisiDeckWebCrippling} from '../aisiDeckWebCrippling.js'
import {aisiG2UnstiffenedWebShear} from '../aisiDeckShear.js'
const close=(actual,expected,tol=1e-7)=>assert.ok(Math.abs(actual-expected)<=tol,`${actual} != ${expected}`)
const profile={...deckProfileDefaults}
const geometry=deckProfileGeometry(profile)
const row=(inventory,id)=>inventory.rows.find(x=>x.id===id)

test('AISI Appendix 1 reference plate: Bentley STAAD example w=7.849in, t=0.0713in, E=29000ksi',()=>{
 const ksi=6.894757293168361,inch=25.4
 const FcrKsi=4*Math.PI**2*29000/(12*(1-.3**2))*(.0713/7.849)**2
 const fKsi=4.551,lambda=Math.sqrt(fKsi/FcrKsi)
 const rho=lambda<=.673?1:(1-.22/lambda)/lambda
 const e=aisiEffectiveWidth({widthMm:7.849*inch,tMm:.0713*inch,
  fMPa:fKsi*ksi,EMPa:29000*ksi,nu:.3,k:4})
 assert.equal(e.status,'COMPUTED')
 // Published worked example uses an approximately 8.553 ksi tabulated value;\n // rounded sample dimensions yield 8.651 ksi with the exact equation.\n close(FcrKsi,8.553,0.15)
 close(e.FcrMPa/ksi,FcrKsi,1e-9)
 close(e.lambda,lambda,1e-10)
 close(e.rho,rho,1e-10)
 close(e.effectiveWidthMm/inch,7.849*rho,1e-10)
})
test('Section 02.2 EWM numerical screens respond to requested Fy=350, t=1.11 and steel geometry',()=>{
 const i=deckDesignSectionInventory(geometry,profile)
 assert.equal(i.status,'CALCULATED_SCREENS')
 assert.equal(i.rows.length,17)
 assert.equal(row(i,'iPlus').status,'PRELIMINARY_EWM')
 assert.equal(row(i,'iMinus').status,'PRELIMINARY_EWM')
 assert.ok(row(i,'iPlus').value>0)
 assert.ok(row(i,'iPlus').value<=geometry.gross.inertiaCm4M*1.01)
 assert.ok(row(i,'sPlus').value>0)
 assert.ok(row(i,'sMinus').value>0)
 close(row(i,'fcrTop').value,4*Math.PI**2*profile.steelModulusMpa/(12*(1-profile.steelPoissonRatio**2))*(geometry.designThicknessMm/profile.topFlatMm)**2,1e-9)
 const top= row(i,'bTop')
 close(top.value,i.plate.top.rho*profile.topFlatMm,1e-9)
 assert.ok(row(i,'rhoTop').value<=1&&row(i,'rhoTop').value>0)
 assert.equal(row(i,'vnG2').status,'PRELIMINARY_G2')
 assert.equal(row(i,'phiVnG2').status,'CALCULATED')
 close(row(i,'phiVnG2').value,.9*row(i,'vnG2').value,1e-9)
})
test('G2 independent web shear matches nominal Fy and web elastic buckling equations; phi not invented',()=>{
 const i=deckDesignSectionInventory(geometry,profile)
 // Flat portion of the web: the slanted length less the two bend tangents.
 const angle=Math.atan2(profile.deckDepthMm,geometry.webOffsetMm)
 const flat=geometry.segments[1].length-2*(profile.insideRadiusMm+geometry.designThicknessMm/2)*Math.tan(angle/2)
 const s=aisiG2UnstiffenedWebShear({webFlatMm:flat,
  tMm:geometry.designThicknessMm,FyMPa:profile.steelFyMPa,
  EMPa:profile.steelModulusMpa,nu:profile.steelPoissonRatio,
  pitchMm:profile.pitchMm,aisib4Verified:false,
  webAngleDeg:Math.atan2(profile.deckDepthMm,geometry.webOffsetMm)*180/Math.PI})
 close(row(i,'vnG2').value,s.nominalKnPerM,1e-9)
 assert.equal(s.availableKnPerM,null)
 assert.ok(s.lambdaV>0)
})
test('thicker deck increases nominal G2 shear and smaller flat width increases plate Fcr',()=>{
 const original=deckDesignSectionInventory(geometry,profile)
 const thick={...profile,nominalThicknessMm:1.35}
 const next=deckDesignSectionInventory(deckProfileGeometry(thick),thick)
 assert.ok(row(next,'vnG2').value>row(original,'vnG2').value)
 assert.ok(row(next,'fcrTop').value>row(original,'fcrTop').value)
 assert.ok(row(next,'bTop').value>=row(original,'bTop').value)
})
test('Distortional/Shear bond cannot show fake capacity without mode or physical tests; G5 needs support',()=>{
 const i=deckDesignSectionInventory(geometry,profile)
 for(const key of ['distortional','bond','webCrippling'])assert.equal(row(i,key).value,null)
 assert.equal(row(i,'distortional').status,'NOT_APPLICABLE')
 assert.equal(row(i,'bond').status,'IN_SECTION_062')
 assert.equal(row(i,'webCrippling').status,'IN_SECTION_061')
})
test('Optional G5 EOF sample is marked illustrative; 500 mm fasteners count as unfastened',()=>{
 const uns=deckDesignSectionInventory(geometry,profile,{supportWidthMm:150})
 assert.equal(row(uns,'webCrippling').status,'ILLUSTRATIVE_EOF_ONLY')
 assert.ok(row(uns,'webCrippling').value>0)
 const assumedFastened={...profile,deckFastenedToSupport:true,fastenerSpacingMm:500}
 const blocked=deckDesignSectionInventory(geometry,assumedFastened,{supportWidthMm:150})
 assert.equal(row(blocked,'webCrippling').value,row(uns,'webCrippling').value)
 const direct=aisiDeckWebCrippling({tMm:geometry.designThicknessMm,FyMPa:350,
  webFlatMm:geometry.segments[1].length,bearingMm:150,
  insideRadiusMm:2,webAngleDeg:65,pitchMm:profile.pitchMm,
  loadCase:'EOF',fastened:true,fastenerSpacingMm:500,connectionVerified:true})
 assert.equal(direct.status,'REVIEW_REQUIRED')
})
test('UI consumes numerical inventory instead of static REVIEW_REQUIRED status list',async()=>{
 const {readFileSync}=await import('node:fs')
 const {dirname,resolve}=await import('node:path')
 const {fileURLToPath}=await import('node:url')
 const content=readFileSync(resolve(dirname(fileURLToPath(import.meta.url)),'../../components/DeckProfilePanel.vue'),'utf8')
 assert.match(content,/deckDesignSectionInventory\(geo\.value\.data,props\.profile\)/)
 assert.match(content,/v-for="item in designInventory\?\.rows\|\|\[\]"/)
 assert.doesNotMatch(content,/Object\.entries\(extra\.status\)/)
 assert.match(content,/not represent composite Service-stage cracked stiffness or a verified member strength/i)
})
