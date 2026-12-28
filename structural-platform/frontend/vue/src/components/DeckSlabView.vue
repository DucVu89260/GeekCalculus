<script setup>
import { computed, ref } from 'vue'
import DeckProfilePanel from './DeckProfilePanel.vue'
import DeckSlabStageSetup from './DeckSlabStageSetup.vue'
import { deckProfileDefaults, deckProfileGeometry } from '../deckslab/deckProfileGeometry.js'
import { DECK_LRFD_NOTE } from '../deckslab/lrfdResistanceFactors.js'
const props = defineProps({ locale: { type: String, default: 'en' } })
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
      <h2>DeckSlab — Steel Floor Deck</h2>
      <p>Standalone deck-slab · Construction / service · No SAP2000 integration</p>
    </div>
    <span class="stage-status">LRFD DEMANDS · 1–6 SPAN PATTERN ENVELOPE</span>
  </header>
  <div class="lrfd-method-note" role="note"><strong>Design Method · LRFD (Load and Resistance Factor Design)</strong><p>{{ DECK_LRFD_NOTE }}</p><small>Strength: factored load combinations + limit-state-specific φ resistance factors. Serviceability: characteristic/unfactored loads. ASD not implemented in DeckSlab.</small></div>
  <p class="note">H50W1000 preliminary default: 3 flutes across 1 000 mm and 50 mm depth. Flat widths must be verified against manufacturer CAD. Sections 05 and 06 provide LRFD action envelopes and stage-specific strength/serviceability calculations. Profile qualification and outstanding limit states must be verified for final D/C.</p>
  <DeckProfilePanel :profile="profile" locale="en" @update:profile="profile=$event" />
  <DeckSlabStageSetup locale="en" :dead="dead" :valid-dead="Boolean(geometry)"
    :profile="profile" :geometry="geometry" />
  <section class="notebook" aria-label="Design notes">
    <h3>07 · Engineering notes & references</h3>
    <p>Deck geometric properties are gross section properties only. During construction steel deck acts as formwork for fresh concrete; service composite deck-slab resistance requires qualified steel-to-concrete bond data and the governing SDI/AISI verification procedures.</p>
    <p>References: SDI Floor Deck Design Manual (FDDM2); ANSI/SDI C-2017 & NC-2017; ANSI/SDI SD-2022/S1; AISI S100; ASCE 7.</p>
    <p class="pending">REVIEW_REQUIRED · Partial SDI/AISI/ACI design screens are implemented in Section 06. Full load combinations, actual construction sequencing, qualified bond strength, global/distortional checks, shoring/ponding and long-term serviceability still require verification.</p>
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
</style>