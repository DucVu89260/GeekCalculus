import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {CONCRETE_TCVN_OPTIONS,REBAR_TCVN_OPTIONS,STUD_MATERIAL_OPTIONS,
 concreteFromTcvn,rebarFromTcvn,studFromMaterialCode,mainTopRebar} from '../serviceMaterialPresets.js'
const source=name=>readFileSync(resolve(dirname(fileURLToPath(import.meta.url)),'../../components',name),'utf8')

test('Vietnam B concrete grade uses explicitly approximate cylinder conversion and minimum SDI gate',()=>{
 assert.deepEqual(CONCRETE_TCVN_OPTIONS.map(x=>x.code),['B20','B22.5','B25','B27.5','B30','B35','B40','B45','B50','B55','B60','B70','B80','B90','B100'])
 assert.deepEqual(CONCRETE_TCVN_OPTIONS.map(x=>x.approxCylinderMPa),[16,18,20,22,24,28,32,35,40,44,48,56,64,72,80])
 assert.equal(concreteFromTcvn('B20').status,'BELOW_SDI_21_MPA_MINIMUM')
 assert.equal(concreteFromTcvn('B22.5').status,'BELOW_SDI_21_MPA_MINIMUM')
 assert.equal(concreteFromTcvn('B30').status,'ESTIMATED_REVIEW_REQUIRED')
 assert.equal(concreteFromTcvn('B35').fcMPa,28)
 assert.equal(concreteFromTcvn('B40').fcMPa,32)
 assert.equal(concreteFromTcvn('B30',{confirmedFcMPa:30}).status,'CONFIRMED_INPUT')
 assert.equal(concreteFromTcvn('B30',{confirmedFcMPa:30}).fcMPa,30)
 assert.equal(concreteFromTcvn('B40',{confirmedFcMPa:-4}).status,'INVALID_CONFIRMED_STRENGTH')
})
test('TCVN CB grades and common primary top steel diameter/spacing produce a single As',()=>{
 assert.deepEqual(REBAR_TCVN_OPTIONS.map(x=>x.code),['CB300','CB400','CB500','B500A','B500B','B500C','ASTM A615 Gr.40','ASTM A615 Gr.60'])
 assert.deepEqual(REBAR_TCVN_OPTIONS.map(x=>x.fyMPa),[300,400,500,500,500,500,280,420])
 const main=mainTopRebar({grade:'CB400',diameterMm:10,spacingMm:200})
 assert.equal(main.designation,'D10A200')
 assert.equal(main.fyMPa,400)
 assert.ok(Math.abs(main.AsMm2M-392.6990816987241)<1e-9)
 assert.equal(rebarFromTcvn('CB500').fyMPa,500)
 assert.equal(mainTopRebar({grade:'CB400',diameterMm:0,spacingMm:200}).status,'INVALID_INPUT')
})
test('AWS headed stud reference is distinguished from unqualified ISO bolt property grades',()=>{
 assert.equal(studFromMaterialCode('AWS_TYPE_B').application,'HEADED_STUD_REFERENCE')
 assert.equal(studFromMaterialCode('AWS_TYPE_B').fuMPa,450)
 for(const grade of ['4.6','5.6','5.8','8.8'])assert.equal(studFromMaterialCode(grade).application,'BOLT_STYLE_ONLY')
 assert.equal(studFromMaterialCode('5.8').fyMPa,400)
 assert.equal(STUD_MATERIAL_OPTIONS.length,5)
 const profile=source('DeckProfilePanel.vue')
 assert.match(profile,/Stud material \/ mechanical property class/)
 assert.match(profile,/ISO bolt property classes are NOT AWS qualified headed shear studs/)
})
test('Service common concrete + top main reinforcement fields are singular, no repeated steel fields by support',()=>{
 const panel=source('DeckAutomaticResistancePanel.vue')
 assert.match(panel,/06\.2\.0 · \{\{t\('mat'\)\}\} &amp; \{\{t\('upper'\)\}\}/)
 assert.match(panel,/updateConcreteGrade/)
 assert.match(panel,/mainTopRebar/)
 assert.match(panel,/form\.topBarDiameterMm/)
 assert.match(panel,/form\.topBarSpacingMm/)
 assert.match(panel,/form\.rebarGrade/)
 assert.match(panel,/mainDesignation/)
 assert.doesNotMatch(panel,/v-model="form\.supportRebar\[key\]"/)
 assert.doesNotMatch(panel,/v-model="form\.mainRebar"/)
 assert.doesNotMatch(panel,/supportAnchorage|supportContinuity/)
})
test('Reference K thickness input editable and persistent visual selection not qualification',()=>{
 const table=source('DeckQualifiedKReferenceTable.vue')
 const panel=source('DeckAutomaticResistancePanel.vue')
 assert.match(table,/@update:model-value="slabDepth=\$event"/)
 assert.match(table,/selected-reference-button/)
 assert.match(table,/:aria-pressed="selectedReferenceId===r.id"/)
 assert.match(panel,/form\.selectedReferenceId=row\.id/)
 assert.match(panel,/form\.qualifiedK=false/)
 assert.match(panel,/form\.qualifiedProfile=false/)
})
