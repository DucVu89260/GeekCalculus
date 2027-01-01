import test from 'node:test'
import assert from 'node:assert/strict'
import {isConfirmed,confirmationData} from '../confirmations.js'
import {example} from './deckCompleteChecks.test.js'
import {deckCompleteChecks} from '../deckCompleteChecks.js'
import {buildDeckReport,deckReportHtml} from '../deckCalculationReport.js'

test('each confirmation follows its own data',()=>{
 const profile=example().profile,form={kMethod:'entered',compositeMethod:'prequalified',qualifiedK:true,K:.8,testedVtKnPerM:60,fcMPa:24}
 assert.ok(isConfirmed('K',form)&&!isConfirmed('VT',form)&&!isConfirmed('EMBOSSMENT',form))
 const d=(g,p={},f={},spansM=[3])=>confirmationData(g,{form:{...form,...f},profile:{...profile,...p},spansM})
 assert.notEqual(d('K'),d('K',{nominalThicknessMm:.8}));assert.notEqual(d('K'),d('K',{},{K:.7}))
 assert.equal(d('K'),d('K',{fastenerSpacingMm:200}));assert.equal(d('K'),d('K',{},{},[4]))
 assert.notEqual(d('VT'),d('VT',{},{},[4]));assert.notEqual(d('EMBOSSMENT'),d('EMBOSSMENT',{},{embossmentHeightMm:1.2}))
})
test('changed data after a confirmation is a warning and keeps the result',()=>{
 const a=deckCompleteChecks(example({service:{K:.8}})),input=example({service:{K:.8,staleConfirmations:['K']}}),b=deckCompleteChecks(input)
 assert.ok(!a.warnings.includes('CONFIRMATION_STALE')&&b.warnings.includes('CONFIRMATION_STALE'));assert.equal(a.overall.status,b.overall.status)
 for(const [l,s] of [['vi','Cần đối chiếu lại hồ sơ'],['en','Check the documents again']])assert.ok(deckReportHtml(buildDeckReport(input,b,{locale:l}),x=>x).includes(s))
})
