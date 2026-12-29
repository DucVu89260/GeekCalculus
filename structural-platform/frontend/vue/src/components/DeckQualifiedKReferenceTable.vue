<script setup>
import {computed,ref} from 'vue'
import {deckStatus} from '../deckslab/deckMessages.js'
import DeckDecimalInput from './DeckDecimalInput.vue'
import {ASC_K_REFERENCE_PROFILES,K_REFERENCE_SOURCE,K_REFERENCE_VALID_THROUGH,trial150mmKReference,matchesPublishedReferenceName} from '../deckslab/qualifiedKReferenceFixtures.js'
const props=defineProps({currentProfile:{type:Object,required:true},selectedReferenceId:{type:String,default:''},locale:{type:String,default:'en'}})
const emit=defineEmits(['select-k-reference'])
const vi=computed(()=>props.locale==='vi')
const L=(viText,enText)=>vi.value?viText:enText
const slabDepth=ref(150)
const rows=computed(()=>ASC_K_REFERENCE_PROFILES.map(record=>({
 ...record,trial:trial150mmKReference(record,{slabDepthMm:slabDepth.value}),
 matches:matchesPublishedReferenceName(props.currentProfile,record)
})))
const fmt=v=>typeof v==='number'&&Number.isFinite(v)?v.toFixed(3):'—'
function select(row){emit('select-k-reference',{id:row.id,name:row.name,K:row.K,
 manufacturer:row.manufacturer,source:K_REFERENCE_SOURCE,
 sourceSection:row.sourceSection,matchesProfileName:row.matches})}
</script>
<template>
 <section class="k-reference-section">
  <div class="k-heading">
    <div>
      <h5><template v-if="vi">Hệ số K theo SDI · Số liệu tôn đã công bố</template><template v-else>SDI Prequalified K · Published deck profile references</template></h5>
      <p><template v-if="vi">Hệ số K do nhà sản xuất công bố cho từng loại gân dập, không dùng chung cho mọi loại tôn.</template><template v-else>Manufacturer-listed embossment K factors; the historical report is evidence for reference testing, not a universal K for every deck profile.</template></p>
    </div>
    <label><template v-if="vi">Chiều dày sàn thử (mm)</template><template v-else>Trial overall slab depth (mm)</template>
      <DeckDecimalInput :model-value="slabDepth" :field-label="L('Chiều dày sàn thử (mm)','Trial total slab depth (mm)')"
        :min="1" :required="true" @update:model-value="slabDepth=$event" />
    </label>
  </div>
  <div class="table-scroll">
   <table>
    <thead><tr><th><template v-if="vi">Nhà sản xuất / loại tôn</template><template v-else>Manufacturer / profile</template></th><template v-if="vi"><th>Chiều cao (mm)</th></template><template v-else><th>Depth (mm)</th></template><template v-if="vi"><th>Bước sóng (mm)</th></template><template v-else><th>Pitch (mm)</th></template><template v-if="vi"><th>Gân dập</th></template><template v-else><th>Embossment</th></template><th>K</th><th><template v-if="vi">Bê tông trên sóng (mm)</template><template v-else>Trial topping (mm)</template></th><th><template v-if="vi">φMn đã công bố, sàn 6 in (kN·m/m)</template><template v-else>Historical 6in φMn (kN·m/m)</template></th><template v-if="vi"><th>Nguồn</th></template><template v-else><th>Reference</th></template></tr></thead>
    <tbody><tr v-for="r in rows" :key="r.id" :class="{'selected-reference':selectedReferenceId===r.id}">
      <td><strong>{{r.manufacturer}}</strong><small>{{r.name}}</small></td>
      <td>{{fmt(r.depthMm)}}</td><td>{{fmt(r.pitchMm)}}</td>
      <td>{{r.embossmentType}}</td><td>{{fmt(r.K)}}</td>
      <td>{{fmt(r.trial.toppingMm)}} mm <small>{{deckStatus(locale,r.trial.status)}}</small></td>
      <td>{{fmt(r.trial.reference6in?.publishedPhiMnKnMPerM)}} <small v-if="r.trial.reference6in">{{r.trial.reference6in.sourceTable}} · 20 ga</small></td>
      <td><button type="button" :class="{'selected-reference-button':selectedReferenceId===r.id}"
          :aria-pressed="selectedReferenceId===r.id" @click="select(r)">{{selectedReferenceId===r.id?L('Đã chọn K ✓','Selected K ✓'):L('Dùng K tham khảo','Use reference K')}}</button>
          <small>{{r.sourceSection}}</small></td>
    </tr></tbody>
   </table>
  </div>
  <p class="k-warning"><template v-if="vi">Sức kháng tham khảo áp dụng cho <strong>sàn 152.4 mm (6 in), bê tông nặng</strong>, tôn 20 ga, Fy = 50 ksi. Chiều dày thử chỉ để kiểm tra lớp bê tông trên sóng, không dùng cho D/C. Cần đối chiếu kích thước và gân dập với bản vẽ nhà sản xuất.</template><template v-else>The reference strength values apply to a <strong>152.400 mm (6 in) NWC slab</strong>, 20 ga, Fy = 50 ksi. Trial thickness is adjustable and is used to check topping only, NOT flexural strength or D/C. Flat widths, bend radii, embossment geometry and test matching must be verified against actual manufacturer CAD before qualification.</template></p>
  <p class="k-warning"><template v-if="vi">ER-329 sửa đổi 23/12/2024, hiệu lực đến</template><template v-else>ER-329 revised 2024-12-23; listed validity ended</template> <strong>{{K_REFERENCE_VALID_THROUGH}}</strong><template v-if="vi">. Chỉ dùng để so sánh, cần kiểm tra chứng nhận còn hiệu lực.</template><template v-else>. Use for historical comparison only; verify current approvals before design release.</template> <a :href="K_REFERENCE_SOURCE" target="_blank" rel="noopener noreferrer"><template v-if="vi">Báo cáo đánh giá ER-329</template><template v-else>Manufacturer evaluation report ER-329</template></a></p>
 </section>
</template>
<style scoped>
.k-reference-section{padding:14px;margin:16px 0;border:1px solid #bed3e1;border-radius:9px;background:#f5fafc;min-width:0}
.k-heading{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;flex-wrap:wrap}
.k-heading h5{margin:0 0 7px;font-size:16px;color:#254d6d}
.k-heading p{font-size:13px;color:#58738a;line-height:1.6}
.k-heading label{font-size:12px;color:#4a6b85}
.k-heading input{display:block;margin-top:5px;width:125px;padding:8px;background:#e8f1f8;border:1px solid #cbdce8;border-radius:5px;color:#284d6d}
.table-scroll{overflow-x:auto;max-width:100%}
.k-reference-section table{border-collapse:collapse;min-width:920px;width:100%;font-size:13px}
.k-reference-section th,.k-reference-section td{border-bottom:1px solid #d9e5ec;padding:10px 8px;text-align:left;vertical-align:top;white-space:nowrap}
.k-reference-section td small{display:block;font-size:11px;color:#687f92;margin-top:4px;white-space:normal;max-width:175px}
.k-reference-section button{border:1px solid #8faec5;background:white;color:#254d6d;border-radius:6px;padding:7px 9px;cursor:pointer;font-weight:650}
.k-reference-section button:hover{background:#e3f1fb}
.k-reference-section .selected-reference{background:#e5f2ff;box-shadow:inset 4px 0 0 #24618d}
.k-reference-section button.selected-reference-button{background:#254d71;color:#fff;border-color:#254d71}
.k-reference-section :deep(input[inputmode="decimal"]){width:135px;color:#111111;background:#fff}
.k-warning{font-size:12px;line-height:1.65;color:#845f30;margin:12px 0 0}
.k-reference-section a{color:#24648c;text-decoration:underline}
</style>
