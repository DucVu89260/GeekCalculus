<script setup>
import {computed} from 'vue'
import {checkDeckStageStrength} from '../deckslab/stageStrengthChecks.js'
import {DECK_PHI} from '../deckslab/lrfdResistanceFactors.js'
const props=defineProps({
 stage:{type:String,required:true},
 envelope:{type:Object,required:true},
 modelValue:{type:Object,required:true}
})
const emit=defineEmits(['update:modelValue'])
const construction=computed(()=>props.stage==='construction')
const results=computed(()=>checkDeckStageStrength({
 stage:props.stage,envelope:props.envelope,
 bareSteel:construction.value?props.modelValue:null,
 serviceResistances:construction.value?null:props.modelValue
}))
const format=n=>typeof n==='number'&&Number.isFinite(n)?n.toFixed(3):'—'
function change(key,value){
 emit('update:modelValue',{...props.modelValue,[key]:value})
}
function setNumber(key,raw){change(key,raw===''?null:Number(raw))}
const labels={
 M_PLUS:'Positive moment · Mu+ / φMn+',
 M_MINUS:'Negative moment · |Mu−| / φMn−',
 V:'One-way shear · |Vu| / φVn',
 WEB_CRIPPLING:'Web crippling / concentrated support reaction',
 DEFLECTION:'Deflection / stage-specific effective inertia',
 PONDING:'Wet-concrete ponding',
 POINT_LOAD:'SDI concentrated construction load',
 SHEAR_BOND:'Longitudinal steel–concrete shear bond',
 PUNCHING:'Concentrated/punching shear',
 TOP_REBAR:'Top reinforcement and negative-moment continuity'
}
</script>
<template>
  <section class="stage-strength-panel">
    <h4>{{construction?'06.1 · Construction Steel Deck Strength':'06.2 · Composite Deck-Slab Service Strength'}}</h4>
    <p class="explanation" v-if="construction">AISI S100 / SDI FDDM2 · Design resistance from qualified effective S<sub>p</sub> and S<sub>n</sub> for the actual deck profile and steel grade. Gross sectional modulus is NOT a design strength. Flexural strengths are computed after qualification; web crippling and other checks remain independent.</p>
    <p class="explanation" v-else>SDI C-2017 / SD-2022 · Composite resistance requires qualified deck–concrete interaction. Enter actual LRFD available strengths from qualified manufacturer/test or separately validated calculations. Negative moment requires verified top reinforcement and continuity.</p>
    <p class="explanation">All entered φM<sub>n</sub> and φV<sub>n</sub> are already <strong>LRFD available strengths</strong>. Do not multiply them by φ again. For an override to the code-default φ, record and verify the adopted standard basis.</p>
    <div class="strength-fields">
      <template v-if="construction">
        <label>F<sub>y</sub> (MPa)
          <input type="number" min="0" step="0.001" :value="modelValue.FyMPa??''" @input="setNumber('FyMPa',$event.target.value)"/>
        </label>
        <label>S<sub>p,eff</sub> (mm³/m)
          <input type="number" min="0" step="0.001" :value="modelValue.effectiveSPositiveMm3PerM??''" placeholder="Certified effective S+" @input="setNumber('effectiveSPositiveMm3PerM',$event.target.value)"/>
        </label>
        <label>S<sub>n,eff</sub> (mm³/m)
          <input type="number" min="0" step="0.001" :value="modelValue.effectiveSNegativeMm3PerM??''" placeholder="Certified effective S−" @input="setNumber('effectiveSNegativeMm3PerM',$event.target.value)"/>
        </label>
        <label>φ<sub>b</sub> (AISI LRFD, default 0.900)
          <input type="number" min="0" max="1" step="0.001" :value="modelValue.phiB??DECK_PHI.aisiNonBoxFlexure" @input="setNumber('phiB',$event.target.value)"/>
        </label>
        <label>Qualified φV<sub>n</sub> (kN/m)
          <input type="number" min="0" step="0.001" :value="modelValue.shearAvailableKnPerM??''" placeholder="Manufacturer / AISI" @input="setNumber('shearAvailableKnPerM',$event.target.value)"/>
        </label>
        <label class="strength-confirm"><input type="checkbox" :checked="modelValue.shearResistanceQualified===true" @change="change('shearResistanceQualified',$event.target.checked)"/> Shear resistance independently verified</label>
      </template>
      <template v-else>
        <label>Qualified φM<sub>n,+</sub> (kN·m/m)
          <input type="number" min="0" step="0.001" :value="modelValue.positiveMomentKnMPerM??''" @input="setNumber('positiveMomentKnMPerM',$event.target.value)"/>
        </label>
        <label>Qualified φM<sub>n,−</sub> (kN·m/m)
          <input type="number" min="0" step="0.001" :value="modelValue.negativeMomentKnMPerM??''" @input="setNumber('negativeMomentKnMPerM',$event.target.value)"/>
        </label>
        <label>Qualified φV<sub>n</sub> (kN/m)
          <input type="number" min="0" step="0.001" :value="modelValue.shearKnPerM??''" @input="setNumber('shearKnPerM',$event.target.value)"/>
        </label>
        <label class="strength-confirm"><input type="checkbox" :checked="modelValue.negativeMomentRebarVerified===true" @change="change('negativeMomentRebarVerified',$event.target.checked)"/> Top reinforcement / continuity verified for negative moment</label>
      </template>
    </div>
    <label class="strength-source">Exact profile / sheet gage / grade / SDI or manufacturer source and revision
      <input type="text" :value="modelValue.sourceReference||''" placeholder="Certified section properties or qualified composite capacity table" @input="change('sourceReference',$event.target.value)"/>
    </label>
    <label class="strength-confirm"><input type="checkbox" :checked="modelValue.confirmed===true" @change="change('confirmed',$event.target.checked)"/> I confirm that the properties/capacities above are qualified for this exact deck system and adopted LRFD standard, not gross geometric values.</label>
    <div class="strength-table-wrap">
      <table class="strength-table">
        <thead><tr><th>Limit state</th><th>Demand</th><th>Available</th><th>D/C</th><th>Status</th></tr></thead>
        <tbody>
          <tr v-for="item in results.checks||[]" :key="item.key">
            <td>{{labels[item.key]||item.key}}</td>
            <td>{{format(item.demand)}}</td><td>{{format(item.available)}}</td>
            <td>{{format(item.ratio)}}</td>
            <td :class="item.status==='REVIEW_REQUIRED'?'review':''">{{item.status}}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="strength-status"><strong>{{results.status}}</strong> · Reviewed limit-state maximum numeric D/C: {{format(results.strongestReviewedRatio)}}.
      <strong>Final design approval: NOT AVAILABLE.</strong></p>
    <p class="explanation">Do not treat a numeric D/C below 1.000 as full code compliance until all relevant checks, load cases, and qualification evidence are verified. Unshored deck construction still needs web crippling, ponding/deflection and SDI concentrated-load case; service still needs bonded composite verification, negative reinforcement, shear, serviceability and any concentrated loads.</p>
  </section>
</template>
<style scoped>
.stage-strength-panel{border:1px solid #c2d3e2;background:#fbfdff;border-radius:9px;padding:17px;margin:19px 0}
.stage-strength-panel h4{font-size:17px;margin:0 0 10px;color:#234967}
.explanation{font-size:13px;line-height:1.7;color:#536d80;margin:8px 0 14px}
.strength-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:13px;margin:14px 0}
.strength-fields label,.strength-source{display:flex;flex-direction:column;gap:6px;font-size:13px;color:#3d5c75}
.strength-fields input:not([type=checkbox]),.strength-source input{min-height:40px;padding:9px;border-radius:6px;border:1px solid #b6c9d8;color:#203f59;background:white;font-size:15px;width:100%;box-sizing:border-box}
.strength-source{margin:13px 0}
.strength-confirm{display:flex!important;flex-direction:row!important;gap:8px!important;align-items:center;font-size:13px;line-height:1.5}
.strength-confirm input{width:17px;height:17px;flex:none}
.strength-table-wrap{overflow-x:auto;margin-top:16px}
.strength-table{width:100%;border-collapse:collapse;font-size:13px;min-width:630px}
.strength-table th,.strength-table td{border-bottom:1px solid #dfe9f1;padding:11px 9px;text-align:right}
.strength-table th:first-child,.strength-table td:first-child{text-align:left}
.strength-table .review{color:#9a6d23;font-weight:600}
.strength-status{font-size:13px;line-height:1.7;padding:10px;background:#fff6e8;color:#715728;border-radius:6px}
</style>