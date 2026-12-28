import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const component=readFileSync(resolve(dirname(fileURLToPath(import.meta.url)),'../../components/DeckSlabStageSetup.vue'),'utf8')
const page=readFileSync(resolve(dirname(fileURLToPath(import.meta.url)),'../../components/DeckSlabView.vue'),'utf8')
test('strength and serviceability checks have an independent visible Section 06',()=>{
 assert.match(component,/06 · Strength &amp; Serviceability Checks/)
 assert.match(component,/class="stage-panel design-verification"/)
 assert.match(component,/06\.1 · Construction Design/)
 assert.match(component,/06\.2 · Service Design/)
 assert.match(component,/designStage=ref\('construction'\)/)
 assert.match(component,/designStage='service'/)
 assert.match(component,/v-show="designStage===key"/)
 assert.match(component,/Design checks unavailable for/)
})
test('automatic design calculations retain common live stage envelopes and model inputs',()=>{
 assert.equal((component.match(/<DeckAutomaticResistancePanel /g)||[]).length,1)
 assert.equal((component.match(/<DeckStageStrengthChecks /g)||[]).length,1)
 assert.match(component,/:envelope="stageResults\[key\]\.envelope"/)
 assert.match(component,/:profile="profile" :geometry="geometry"/)
 assert.match(component,/:bearing-width-mm="Number\(supportWidth\)"/)
 assert.match(component,/:spans-m="visibleSpans"/)
 assert.match(component,/:nominal-service-load-kn-m2=/)
 assert.match(component,/D10A200 format/)
 assert.match(component,/Additional qualified-resistance input and manual D\/C screening/)
})
test('design strength check UI is no longer nested in section 05 and notes are numbered 07',()=>{
 const first=component.indexOf('<DeckAutomaticResistancePanel')
 const section6=component.indexOf('06 · Strength &amp; Serviceability Checks')
 const section5=component.indexOf('aria-label="Deck internal forces"')
 assert.ok(section5>=0 && section6>section5 && first>section6)
 assert.match(page,/<h3>07 · Engineering notes & references<\/h3>/)
 assert.doesNotMatch(component,/href="#deckslab/)
})
