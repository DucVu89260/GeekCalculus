<script setup>
import { computed, ref } from 'vue'
import DeckProfilePanel from './DeckProfilePanel.vue'
import DeckSlabStageSetup from './DeckSlabStageSetup.vue'
import { deckProfileDefaults, deckProfileGeometry } from '../deckslab/deckProfileGeometry.js'
const props = defineProps({ locale: { type: String, default: 'vi' } })
const profile = ref({ ...deckProfileDefaults })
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
<section class="deck-slab">
  <header class="deck-header">
    <div>
      <small>Steel Design / Component / DeckSlab</small>
      <h2>DeckSlab — {{ locale==='vi' ? 'Sàn Deck' : 'Steel Floor Deck' }}</h2>
      <p>{{ locale==='vi'
        ? 'Sàn deck độc lập · Thi công / sử dụng · Không tích hợp SAP2000'
        : 'Standalone deck-slab · Construction / service · No SAP2000 integration' }}</p>
    </div>
    <span class="stage-status">UI SPECIFICATION · SOLVER PENDING</span>
  </header>
  <p class="note">{{ locale==='vi'
    ? 'Giai đoạn hiện tại tập trung vào giao diện, profile, cấu hình 1–6 nhịp và tải trọng riêng cho thi công/sử dụng. Không hiển thị kết quả nội lực hoặc D/C chưa được tính và thẩm tra.'
    : 'This phase implements geometry, 1–6 spans and separate construction/service load entry. Unverified moment, shear and D/C results are intentionally hidden.' }}</p>
  <DeckProfilePanel :profile="profile" :locale="locale" @update:profile="profile=$event" />
  <DeckSlabStageSetup :locale="locale" :dead="dead" :valid-dead="Boolean(geometry)" />
  <section class="notebook" aria-label="Design notes">
    <h3>05 · {{locale==='vi'?'Ghi chú tính toán & tiêu chuẩn':'Engineering notes & references'}}</h3>
    <p>{{locale==='vi'
      ? 'Đặc trưng Sectional Properties của deck đang là gross properties từ hình học tấm. Khi thi công, deck làm cốp pha chịu bê tông ướt; khi sử dụng, composite deck–slab yêu cầu kiểm chứng sức kháng liên kết deck–bê tông.'
      : 'Deck geometric properties are gross section properties. During construction steel deck acts as a form for fresh concrete; service composite deck-slab strength must be supported by a verified design method and qualifying deck-to-concrete shear bond data.' }}</p>
    <p>References: SDI Floor Deck Design Manual (FDDM2); ANSI/SDI C-2017 & NC-2017; ANSI/SDI SD-2022/S1; AISI S100; ASCE 7.</p>
    <p class="pending">REVIEW_REQUIRED · Multi-span analysis, construction load combinations, effective-width resistance, shoring, ponding, and service composite action have not been implemented.</p>
  </section>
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
</style>