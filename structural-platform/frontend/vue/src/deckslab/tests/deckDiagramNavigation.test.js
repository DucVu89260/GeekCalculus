import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve,dirname} from 'node:path'
import {solveDeckBeam} from '../beamAnalysis.js'
import {envelopeDeckStage} from '../loadPatternEnvelope.js'
import {calculateFactoredStageLoad,defaultDesignFactors} from '../designStageActions.js'
import {constructionDefaultLoads,serviceDefaultLoads} from '../stageLoadCases.js'

// Regression: App.vue owns location.hash routing. Native in-page hash links
// cause a module route reset; the two shortcuts must never mutate the hash.
test('clicking stage control opens an immediate inline M/V preview without changing SPA hash',()=>{
 const here=dirname(fileURLToPath(import.meta.url))
 const source=readFileSync(resolve(here,'../../components/DeckSlabStageSetup.vue'),'utf8')
 assert.match(source,/<button type="button"[^>]*@click="showStageDiagram\('construction'\)"/)
 assert.match(source,/<button type="button"[^>]*@click="showStageDiagram\('service'\)"/)
 assert.match(source,/diagramPreviewStage\.value=stageKey/)
 assert.match(source,/v-if="diagramPreviewStage"/)
 assert.match(source,/<DeckBeamDiagrams :analysis="stageResults\[diagramPreviewStage\]\.selectedPattern\.solution"/)
 assert.match(source,/<DeckLoadEnvelopeDiagrams :envelope="stageResults\[diagramPreviewStage\]\.envelope"/)
 assert.match(source,/Diagram unavailable:/)
 assert.doesNotMatch(source,/<a href="#deckslab-stage-(construction|service)"/)
 assert.doesNotMatch(source,/scrollIntoView\(/)
})
test('previous M/V stiffness solver still yields valid plotted load patterns for both stages',()=>{
 const D={steel:.082,concrete:2.52,reinforcement:.052}
 const stages=[
  {stage:'construction',selected:'wet',loads:constructionDefaultLoads,factors:defaultDesignFactors.construction},
  {stage:'service',selected:'serviceTotal',loads:serviceDefaultLoads,factors:defaultDesignFactors.service},
 ]
 for(const item of stages){
  const design=calculateFactoredStageLoad(item.stage,item.selected,D,item.loads,item.factors)
  assert.equal(design.status,'SUPPORTED')
  const env=envelopeDeckStage({spansM:[2.5,2.5,2.5],stage:item.stage,selected:item.selected,design})
  assert.equal(env.status,'ENVELOPE_ANALYSIS')
  assert.equal(env.caseCount,8)
  const selected=env.cases.at(-1)
  assert.equal(selected.solution.status,'PRELIMINARY_ANALYSIS')
  assert.equal(selected.solution.spans.length,3)
  assert.ok(selected.solution.spans.some(s=>s.MmaxKnM>0))
  assert.ok(selected.solution.spans.every(s=>Number.isFinite(s.VstartKn)&&Number.isFinite(s.VendKn)))
  assert.ok(Math.abs(selected.solution.equilibrium.residualKn)<1e-7)
 }
})
