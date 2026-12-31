<script setup>
import { computed, ref, nextTick, provide, watch } from 'vue'
import DeckProfilePanel from './DeckProfilePanel.vue'
import DeckSlabStageSetup from './DeckSlabStageSetup.vue'
import { deckProfileDefaults, deckProfileGeometry } from '../deckslab/deckProfileGeometry.js'
import { applyDeckProfile } from '../deckslab/deckProfileLibrary.js'
import { DECK_LRFD_NOTE } from '../deckslab/lrfdResistanceFactors.js'
import { DECK_LRFD_NOTE_VI } from '../deckslab/deckReportText.js'
import {deckText} from '../deckslab/deckI18n.js'
const props = defineProps({ locale: { type: String, default: 'en' } })
const activeLocale=ref(props.locale==='vi'?'vi':'en')
watch(()=>props.locale,value=>{activeLocale.value=value==='vi'?'vi':'en'})
provide('deckLocale',activeLocale)
const vi=computed(()=>activeLocale.value==='vi')
const L=(viText,enText)=>vi.value?viText:enText
const stageSetup=ref(null)
const t=key=>deckText(activeLocale.value,key)
const outline=[
 {id:'deckslab-geometry',label:'geometry',number:'01'},
 {id:'deckslab-properties',label:'sectionProperties',number:'02'},
 {id:'deckslab-spans',label:'spans',number:'03'},
 {id:'deckslab-loads',label:'loads',number:'04'},
 {id:'deckslab-actions',label:'actions',number:'05'},
 {id:'deckslab-design',label:'construction',number:'06.1',stage:'construction'},
 {id:'deckslab-design',label:'service',number:'06.2',stage:'service'},
 {id:'deckslab-final-design',label:'summary',number:'07'},
 {id:'deckslab-position-map',label:'posMap',number:'07.3'},
 {id:'deckslab-report',label:'report',number:'07.4'},
 {id:'deckslab-notes',label:'notes',number:'08'}
]
async function navigate(section){
 if(section.stage)stageSetup.value?.selectDesignStage(section.stage)
 await nextTick()
 document.getElementById(section.id)?.scrollIntoView({behavior:'smooth',block:'start'})
}
const profile = ref(applyDeckProfile({...deckProfileDefaults,shearStudMaterialCode:'AWS_TYPE_B',shearStudsPerRib:1},'TL_H50W1000'))
const geometry = computed(() => {
  try { return deckProfileGeometry(profile.value) }
  catch { return null }
})
const dead = computed(() => {
  const steel = geometry.value?.steel.weightKnM2 ?? 0
  const concrete = geometry.value?.concrete.wetWeightKnM2 ?? 0
  const percentage = Number(profile.value.meshMiscPercent)
  const reinforcement = Number.isFinite(percentage) && percentage >= 0
    ? (steel + concrete) * percentage / 100 : 0
  return { steel, concrete, reinforcement }
})
</script>
<template>
<section class="deck-slab" :lang="activeLocale">
  <div class="deck-page-layout">
    <aside class="deck-outline" :aria-label="t('nav')">
      <h3>{{t('nav')}}</h3>
      <nav>
        <button v-for="(item,i) in outline" :key="i" type="button"
          @click="navigate(item)">
          <span class="outline-index">{{item.number}}</span>
          <span>{{t(item.label)}}</span>
        </button>
      </nav>
      <small>LRFD · AISI S100-16 · SDI C-2017 · ACI 318-19</small>
    </aside>
    <main class="deck-body">
  <header class="deck-header">
    <div>
      <small><template v-if="vi">Thiết kế thép / Cấu kiện / Sàn deck</template><template v-else>Steel Design / Component / DeckSlab</template></small>
      <h2><template v-if="vi">Sàn deck liên hợp</template><template v-else>DeckSlab — Steel Floor Deck</template></h2>
      <p><template v-if="vi">Giai đoạn thi công và sử dụng · Tính độc lập, không liên kết SAP2000</template><template v-else>Standalone deck-slab · Construction / service · No SAP2000 integration</template></p>
    </div>
    <div class="deck-head-controls">
      <div class="language-switch" role="group" :aria-label="L('Ngôn ngữ','DeckSlab language')">
        <button type="button" :class="{active:activeLocale==='en'}" :aria-pressed="activeLocale==='en'" @click="activeLocale='en'">EN</button>
        <button type="button" :class="{active:activeLocale==='vi'}" :aria-pressed="activeLocale==='vi'" @click="activeLocale='vi'">VI</button>
      </div>
      <span class="stage-status"><template v-if="vi">LRFD · 1–6 NHỊP, HOẠT TẢI BẤT LỢI</template><template v-else>LRFD DEMANDS · 1–6 SPAN PATTERN ENVELOPE</template></span>
    </div>
  </header>
  <div class="lrfd-method-note" role="note"><strong><template v-if="vi">Phương pháp tính · LRFD (hệ số tải trọng và hệ số sức kháng)</template><template v-else>Design Method · LRFD (Load and Resistance Factor Design)</template></strong><p>{{ vi ? DECK_LRFD_NOTE_VI : DECK_LRFD_NOTE }}</p><small><template v-if="vi">Độ bền: tổ hợp có hệ số và hệ số φ theo từng trạng thái giới hạn. Biến dạng: tải tiêu chuẩn. Không dùng ASD.</template><template v-else>Strength: factored load combinations + limit-state-specific φ resistance factors. Serviceability: characteristic/unfactored loads. ASD not implemented in DeckSlab.</template></small></div>
  <p class="note"><template v-if="vi">Chọn loại tôn ở mục 01. Kích thước cần đối chiếu tấm tôn thực tế của nhà cung cấp. Mục 05 là nội lực, mục 06 là số liệu và sức kháng, mục 07 là D/C và thuyết minh tính toán.</template><template v-else>H50W1000 preliminary default: 3 flutes across 1 000 mm and 50 mm depth. Flat widths must be verified against manufacturer CAD. Sections 05 and 06 provide LRFD action envelopes and stage-specific strength/serviceability calculations. Profile qualification and outstanding limit states must be verified for final D/C.</template></p>
  <div id="deckslab-geometry" class="deck-target">
    <DeckProfilePanel :profile="profile" :locale="activeLocale" @update:profile="profile=$event" />
  </div>
  <DeckSlabStageSetup ref="stageSetup" :locale="activeLocale" :dead="dead" :valid-dead="Boolean(geometry)"
    :profile="profile" :geometry="geometry" />
  <section id="deckslab-notes" class="notebook" :aria-label="L('Ghi chú thiết kế','Design notes')">
    <h3>08 · {{t('notes')}}</h3>
    <p><template v-if="vi">Đặc trưng hình học là của tiết diện nguyên. Khi thi công, tôn làm cốp pha cho bê tông ướt. Khi sử dụng, sức kháng liên hợp tính theo SDI C-2017 với hệ số K từ gân dập hoặc Vt thí nghiệm.</template><template v-else>Deck geometric properties are gross section properties only. During construction steel deck acts as formwork for fresh concrete; in service the composite resistance follows SDI C-2017 with the embossment factor K or the tested Vt.</template></p>
    <p><template v-if="vi">Tiêu chuẩn: ANSI/SDI C-2017; AISI S100-16 (2020) w/S3-22; ACI 318-19; ASCE 7-16 §2.3.1. Tham khảo: SDI FDDM2.</template><template v-else>Standards: ANSI/SDI C-2017; AISI S100-16 (2020) w/S3-22; ACI 318-19; ASCE 7-16 §2.3.1. Reference: SDI FDDM2.</template></p>
    <p class="pending"><template v-if="vi">Chưa kiểm tra: tải tập trung khi sử dụng, vách cứng ngang, chọc thủng, trình tự đổ bê tông, chịu lửa và rung động. Hồ sơ cần bổ sung và giả thiết phải ghi trên bản vẽ nằm ở mục 07.</template><template v-else>Not checked: service concentrated loads, diaphragm action, punching, pour sequence, fire resistance and vibration. Missing documents and the design basis for the drawings are listed in Section 07.</template></p>
  </section>
    </main>
  </div>
</section>
</template>
<style scoped>
.deck-slab{display:flex;flex-direction:column;gap:16px;color:#233b55}
.deck-header{display:flex;justify-content:space-between;align-items:flex-start;gap:15px;flex-wrap:wrap;margin:8px 0 0}
.deck-header h2{font-size:27px;margin:7px 0}.deck-header small{font-size:12px;color:#70879e}.deck-header p{font-size:14px;color:#677e93;margin:0}
.stage-status{padding:8px 11px;border:1px solid #e4cc9b;border-radius:20px;background:#fff6e7;color:#91671f;font-weight:750;font-size:11px}
.note{font-size:13px;line-height:1.8;color:#526d84;background:#eef4f9;border-left:3px solid #678fb0;padding:12px 16px;margin:0}
.notebook{border:1px solid #cdd8e3;border-radius:11px;padding:18px;background:repeating-linear-gradient(#fff,#fff 31px,#eaf0f6 32px);line-height:2}
.notebook h3{margin:0 0 13px;font-size:17px}.notebook p{font-size:13px;margin:8px 0}.pending{font-weight:650;color:#996f30}

/* Readability pass for 03–05: increase labels, controls and reporting text. */
.deck-slab :deep(.stage-panel h3){font-size:20px;line-height:1.4}
.deck-slab :deep(.stage-panel h4){font-size:17px;line-height:1.45}
.deck-slab :deep(.span-fields label),
.deck-slab :deep(.analysis-controls label),
.deck-slab :deep(.load-grid label){font-size:14px;line-height:1.5}
.deck-slab :deep(.span-fields input:not([type=checkbox])),
.deck-slab :deep(.span-fields select),
.deck-slab :deep(.analysis-controls select),
.deck-slab :deep(.load-grid input){font-size:16px;min-height:43px}
.deck-slab :deep(.stage-panel .notice),
.deck-slab :deep(.stage-panel .danger){font-size:14px;line-height:1.65}
.deck-slab :deep(.stage-panel .muted){font-size:12px}
.deck-slab :deep(.stage-panel .result-summary small),
.deck-slab :deep(.stage-panel .dead-grid small){font-size:13px}
.deck-slab :deep(.stage-panel .table-scroll table){font-size:14px}
.deck-slab :deep(.stage-panel .table-scroll th),
.deck-slab :deep(.stage-panel .table-scroll td){padding:12px 10px}
.deck-slab :deep(.stage-panel .extrema-detail span){font-size:13px}
.deck-slab :deep(.stage-panel .diagram svg text){font-size:14px}
.deck-slab :deep(.stage-panel .beam-plot .readout){font-size:14px}
.deck-slab :deep(.stage-panel .beam-plot .plot-note){font-size:13px}
.deck-slab :deep(.stage-panel .beam-plot .plot-heading h4){font-size:18px}
.deck-slab :deep(.stage-panel .beam-plot .plot-heading small){font-size:13px}

.lrfd-method-note{padding:15px 18px;border:1px solid #bdd0df;border-left:4px solid #365f87;border-radius:9px;background:#edf5fa;color:#244866}
.lrfd-method-note strong{font-size:16px}
.lrfd-method-note p{font-size:14px;line-height:1.65;margin:8px 0}
.lrfd-method-note small{color:#5c748a;font-size:12px;line-height:1.6}

.deck-page-layout{display:grid;grid-template-columns:240px minmax(0,1fr);gap:20px;align-items:start}
.deck-body{min-width:0;display:flex;flex-direction:column;gap:16px}
.deck-outline{position:sticky;top:20px;max-height:calc(100vh - 40px);overflow-y:auto;border-radius:11px;border:1px solid #d0deea;padding:14px 10px;background:#f7fbfd}
.deck-outline h3{font-size:14px;letter-spacing:.08em;padding:0 8px;margin:0 0 13px;color:#244b6a}
.deck-outline nav{display:flex;flex-direction:column;gap:3px}
.deck-outline button{display:flex;gap:8px;align-items:flex-start;text-align:left;background:transparent;border:0;border-radius:6px;padding:10px 8px;font-size:13px;line-height:1.45;color:#24445f;cursor:pointer}
.deck-outline button:hover,.deck-outline button:focus-visible{background:#e4eff7;outline-color:#3976a5}
.outline-index{font-variant-numeric:tabular-nums;flex:0 0 31px;font-weight:750;color:#18537f}
.deck-outline small{display:block;color:#698197;padding:12px 7px;font-size:10px}
.deck-target,.notebook{scroll-margin-top:25px}
.deck-head-controls{display:flex;gap:12px;flex-wrap:wrap;align-items:center}
.language-switch{display:flex;border:1px solid #9fbdd2;background:#f1f6f9;border-radius:7px;overflow:hidden}
.language-switch button{font-weight:700;font-size:13px;cursor:pointer;border:0;background:transparent;color:#335b79;padding:8px 12px}
.language-switch button.active{background:#23486b;color:#fff}
@media(max-width:1030px){.deck-page-layout{grid-template-columns:minmax(0,1fr)}.deck-outline{position:relative;top:auto;max-height:none}.deck-outline nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:600px){.deck-outline nav{grid-template-columns:1fr}}
</style>