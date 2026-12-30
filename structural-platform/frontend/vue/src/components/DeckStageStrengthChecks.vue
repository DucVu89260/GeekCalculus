<script setup>
import {computed} from 'vue'
import {checkDeckStageStrength} from '../deckslab/stageStrengthChecks.js'
import {deckStatus,deckMessage} from '../deckslab/deckMessages.js'
import {DECK_PHI} from '../deckslab/lrfdResistanceFactors.js'
const props=defineProps({
 stage:{type:String,required:true},
 envelope:{type:Object,required:true},
 modelValue:{type:Object,required:true},
 locale:{type:String,default:'en'}
})
const emit=defineEmits(['update:modelValue'])
const vi=computed(()=>props.locale==='vi')
const L=(viText,enText)=>vi.value?viText:enText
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
const labels=computed(()=>vi.value?{
 M_PLUS:'Uốn dương · Mu+ / φMn+',M_MINUS:'Uốn âm · |Mu−| / φMn−',V:'Cắt một phương · |Vu| / φVn',
 WEB_CRIPPLING:'Bẹp bụng / phản lực gối',DEFLECTION:'Độ võng',PONDING:'Tích tụ bê tông ướt',POINT_LOAD:'Tải thi công tập trung của SDI',
 SHEAR_BOND:'Liên kết trượt dọc',PUNCHING:'Tải tập trung / chọc thủng',TOP_REBAR:'Thép lớp trên và tính liên tục'
}:{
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
})
</script>
<template>
  <section class="stage-strength-panel">
    <h4>{{construction?L('06.1 · Sức kháng tôn khi thi công','06.1 · Construction Steel Deck Strength'):L('06.2 · Sức kháng sàn liên hợp khi sử dụng','06.2 · Composite Deck-Slab Service Strength')}}</h4>
    <p class="explanation" v-if="construction"><template v-if="vi">Sức kháng tính từ S<sub>p</sub>, S<sub>n</sub> hữu hiệu đã chứng nhận của đúng loại tôn. Không dùng mô đun tiết diện nguyên.</template><template v-else>AISI S100 / SDI FDDM2 · Design resistance from qualified effective S<sub>p</sub> and S<sub>n</sub> for the actual deck profile and steel grade. Gross sectional modulus is NOT a design strength. Flexural strengths are computed after qualification; web crippling and other checks remain independent.</template></p>
    <p class="explanation" v-else><template v-if="vi">Nhập sức kháng thiết kế LRFD từ nhà sản xuất, thí nghiệm hoặc bản tính đã kiểm tra. Uốn âm cần thép lớp trên liên tục.</template><template v-else>SDI C-2017 / SD-2022 · Composite resistance requires qualified deck–concrete interaction. Enter actual LRFD available strengths from qualified manufacturer/test or separately validated calculations. Negative moment requires verified top reinforcement and continuity.</template></p>
    <p class="explanation"><template v-if="vi">Các giá trị φM<sub>n</sub>, φV<sub>n</sub> nhập vào <strong>đã nhân φ</strong>, không nhân thêm lần nữa.</template><template v-else>All entered φM<sub>n</sub> and φV<sub>n</sub> are already <strong>LRFD available strengths</strong>. Do not multiply them by φ again. For an override to the code-default φ, record and verify the adopted standard basis.</template></p>
    <div class="strength-fields">
      <template v-if="construction">
        <label>F<sub>y</sub> (MPa)
          <input type="number" min="0" step="0.001" :value="modelValue.FyMPa??''" @input="setNumber('FyMPa',$event.target.value)"/>
        </label>
        <label>S<sub>p,eff</sub> (mm³/m)
          <input type="number" min="0" step="0.001" :value="modelValue.effectiveSPositiveMm3PerM??''" :placeholder="L('S+ hữu hiệu đã chứng nhận','Certified effective S+')" @input="setNumber('effectiveSPositiveMm3PerM',$event.target.value)"/>
        </label>
        <label>S<sub>n,eff</sub> (mm³/m)
          <input type="number" min="0" step="0.001" :value="modelValue.effectiveSNegativeMm3PerM??''" :placeholder="L('S− hữu hiệu đã chứng nhận','Certified effective S−')" @input="setNumber('effectiveSNegativeMm3PerM',$event.target.value)"/>
        </label>
        <label>φ<sub>b</sub> <template v-if="vi">(AISI LRFD, mặc định 0.900)</template><template v-else>(AISI LRFD, default 0.900)</template>
          <input type="number" min="0" max="1" step="0.001" :value="modelValue.phiB??DECK_PHI.aisiNonBoxFlexure" @input="setNumber('phiB',$event.target.value)"/>
        </label>
        <label><template v-if="vi">Đã chứng nhận φ</template><template v-else>Qualified φ</template>V<sub>n</sub> (kN/m)
          <input type="number" min="0" step="0.001" :value="modelValue.shearAvailableKnPerM??''" :placeholder="L('Nhà sản xuất / AISI','Manufacturer / AISI')" @input="setNumber('shearAvailableKnPerM',$event.target.value)"/>
        </label>
        <label class="strength-confirm"><input type="checkbox" :checked="modelValue.shearResistanceQualified===true" @change="change('shearResistanceQualified',$event.target.checked)"/> <template v-if="vi">Sức kháng cắt đã được kiểm tra độc lập</template><template v-else>Shear resistance independently verified</template></label>
      </template>
      <template v-else>
        <label><template v-if="vi">Đã chứng nhận φ</template><template v-else>Qualified φ</template>M<sub>n,+</sub> (kN·m/m)
          <input type="number" min="0" step="0.001" :value="modelValue.positiveMomentKnMPerM??''" @input="setNumber('positiveMomentKnMPerM',$event.target.value)"/>
        </label>
        <label><template v-if="vi">Đã chứng nhận φ</template><template v-else>Qualified φ</template>M<sub>n,−</sub> (kN·m/m)
          <input type="number" min="0" step="0.001" :value="modelValue.negativeMomentKnMPerM??''" @input="setNumber('negativeMomentKnMPerM',$event.target.value)"/>
        </label>
        <label><template v-if="vi">Đã chứng nhận φ</template><template v-else>Qualified φ</template>V<sub>n</sub> (kN/m)
          <input type="number" min="0" step="0.001" :value="modelValue.shearKnPerM??''" @input="setNumber('shearKnPerM',$event.target.value)"/>
        </label>
        <label class="strength-confirm"><input type="checkbox" :checked="modelValue.negativeMomentRebarVerified===true" @change="change('negativeMomentRebarVerified',$event.target.checked)"/> <template v-if="vi">Đã xác nhận thép lớp trên liên tục</template><template v-else>Top reinforcement / continuity verified for negative moment</template></label>
      </template>
    </div>
    <label class="strength-source"><template v-if="vi">Loại tôn, chiều dày, mác thép, nguồn tài liệu và phiên bản</template><template v-else>Exact profile / sheet gage / grade / SDI or manufacturer source and revision</template>
      <input type="text" :value="modelValue.sourceReference||''" :placeholder="L('Bảng đặc trưng hoặc bảng sức kháng đã chứng nhận','Certified section properties or qualified composite capacity table')" @input="change('sourceReference',$event.target.value)"/>
    </label>
    <label class="strength-confirm"><input type="checkbox" :checked="modelValue.confirmed===true" @change="change('confirmed',$event.target.checked)"/> <template v-if="vi">Tôi xác nhận các giá trị trên đúng cho loại tôn này và theo LRFD, không phải giá trị tiết diện nguyên.</template><template v-else>I confirm that the properties/capacities above are qualified for this exact deck system and adopted LRFD standard, not gross geometric values.</template></label>
    <div class="strength-table-wrap">
      <table class="strength-table">
        <thead><tr><template v-if="vi"><th>Kiểm tra</th></template><template v-else><th>Limit state</th></template><template v-if="vi"><th>Nhu cầu</th></template><template v-else><th>Demand</th></template><template v-if="vi"><th>Khả năng</th></template><template v-else><th>Available</th></template><th>D/C</th><template v-if="vi"><th>Trạng thái</th></template><template v-else><th>Status</th></template></tr></thead>
        <tbody>
          <tr v-for="item in results.checks||[]" :key="item.key">
            <td>{{labels[item.key]||item.key}}</td>
            <td>{{format(item.demand)}}</td><td>{{format(item.available)}}</td>
            <td>{{format(item.ratio)}}</td>
            <td :class="item.status==='REVIEW_REQUIRED'?'review':''">{{deckStatus(locale,item.status)}}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="strength-status"><strong>{{deckStatus(locale,results.status)}}</strong> · {{L('D/C lớn nhất đã kiểm tra','Maximum reviewed D/C')}}: {{format(results.strongestReviewedRatio)}}.
      <strong>{{L('Bảng này không phải kết luận thiết kế.','Final design approval: NOT AVAILABLE.')}}</strong></p>
    <p class="explanation"><template v-if="vi">D/C nhỏ hơn 1.000 ở bảng này chưa phải kết luận thiết kế. Xem bảng D/C đầy đủ ở mục 07.</template><template v-else>Do not treat a numeric D/C below 1.000 as full code compliance until all relevant checks, load cases, and qualification evidence are verified. Unshored deck construction still needs web crippling, ponding/deflection and SDI concentrated-load case; service still needs bonded composite verification, negative reinforcement, shear, serviceability and any concentrated loads.</template></p>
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