import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {deckProfileDefaults,deckProfileGeometry,designBaseThicknessMm} from '../deckProfileGeometry.js'
const dir=resolve(dirname(fileURLToPath(import.meta.url)),'../../components')
const ui=readFileSync(resolve(dir,'DeckProfilePanel.vue'),'utf8')
test('Requested default H50W1000 160mm slab / 1.15 nominal deck and 350 MPa steel are consistent',()=>{
 const p=deckProfileDefaults
 assert.equal(p.name,'H50W1000')
 assert.equal(p.steelFyMPa,350)
 assert.equal(p.steelPoissonRatio,0.3)
 assert.equal(p.nominalThicknessMm,1.15)
 assert.equal(p.coatingDeductionMm,0.04)
 assert.equal(p.designThicknessMm,1.11)
 assert.equal(p.slabTotalDepthMm,160)
 assert.ok(Math.abs(designBaseThicknessMm(p)-1.11)<1e-9)
 const geometry=deckProfileGeometry(p)
 assert.ok(geometry.gross.areaMm2M>0)
 assert.ok(geometry.concrete.wetWeightKnM2>0)
 assert.ok(geometry.steel.weightKnM2>0)
 assert.ok(Math.abs(geometry.designThicknessMm-1.11)<1e-9)
})
test('Support bend/fastener and stud geometry defaults are filled without auto-verification',()=>{
 const p=deckProfileDefaults
 assert.equal(p.insideRadiusMm,2)
 assert.equal(p.fastenerSpacingMm,500)
 assert.equal(p.shearStudDiameterMm,19)
 assert.equal(p.shearStudHeightMm,120)
 assert.equal(p.shearStudSpacingMm,500)
 assert.equal(p.deckFastenedToSupport,false)
 assert.equal(p.fasteningConnectionVerified,false)
})
test('High contrast black labels, values and placeholders apply across Section 01 / 02',()=>{
 assert.match(ui,/\.profile-shell,\s*\.design-properties-panel \{ color:#111111; \}/)
 assert.match(ui,/\.profile-shell :deep\(input\[inputmode="decimal"\]\)/)
 assert.match(ui,/\.profile-shell :deep\(input\[inputmode="decimal"\]::placeholder\)/)
 assert.match(ui,/\.profile-shell \.profile-subnote/)
 assert.match(ui,/\.design-properties-panel th/)
 assert.match(ui,/-webkit-text-fill-color:#111111;/)
 assert.match(ui,/\.profile-shell \.invalid \{ color:#b42318; \}/)
 assert.ok(!ui.includes('the requested example 0.950 − 0.040'))
})
