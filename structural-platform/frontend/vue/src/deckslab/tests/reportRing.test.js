import test from 'node:test'
import assert from 'node:assert/strict'
import {example} from './deckCompleteChecks.test.js'
import {deckCompleteChecks} from '../deckCompleteChecks.js'
import {buildDeckReport,deckReportHtml} from '../deckCalculationReport.js'
import {ringOf} from '../../connections/ratio-ring.js'

test('the verdict, every check and the summary table carry the ring of their D/C in both languages',()=>{
 const input=example({mell:60,service:{K:.8}}),c=deckCompleteChecks(input),known=c.rows.filter(r=>Number.isFinite(r.ratio))
 assert.ok(known.some(r=>r.ratio>1)&&known.some(r=>r.ratio<1))
 for(const locale of ['vi','en']){
  const out=deckReportHtml(buildDeckReport(input,c,{locale}),x=>x)
  const rings=[...out.matchAll(/class="ratio( over)?"><strong>([\d.]+)<\/strong><svg[^>]*data-ring="([\d.]+)"/g)].map(m=>[Boolean(m[1]),m[2],Number(m[3])])
  const one=r=>[ringOf(r).over,r.toFixed(3),ringOf(r).percent]
  assert.deepEqual(rings,[one(c.overall.maxRatio),...known.map(r=>one(r.ratio)),...known.map(r=>one(r.ratio))])
 }
})
