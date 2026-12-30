<script setup>
import { moduleHref } from '../modules'
import CfsAddInView from './CfsAddInView.vue'
import CfsBeamView from './CfsBeamView.vue'

const props = defineProps({ locale: { type: String, required: true }, showAddIn: Boolean, showBeam: Boolean, user: { type: Object, required: true } })
const emit = defineEmits(['update-locale'])
const words = {
  vi: {
    title: 'Chọn module CFS', description: 'Các công cụ thiết kế thép tạo hình nguội.',
    addIn: 'CFS Lapping and Node Add-in', detail: 'Nối chồng xà gồ Z và nút liên kết',
    beam: 'Thiết kế dầm C, Z, hộp', beamDetail: 'Dầm đơn giản, liên tục, nối chồng theo AISI LRFD và ASD', beamReady: 'Đang phát triển · Thư viện tiết diện', beamIllustration: 'Minh họa dầm liên tục trên các gối',
    ready: 'Mở bản web · Xuất bản sao thử nghiệm', back: 'Quay lại CFS Design',
    illustration: 'Minh họa hai tiết diện Z nối chồng bằng bu lông',
  },
  en: {
    title: 'Choose a CFS module', description: 'Cold-formed steel design tools.',
    addIn: 'CFS Lapping and Node Add-in', detail: 'Z-purlin lapping and connection nodes',
    beam: 'C, Z and box beam design', beamDetail: 'Simple, continuous and lapped beams to AISI LRFD and ASD', beamReady: 'In development · Section library', beamIllustration: 'Illustration of a continuous beam on supports',
    ready: 'Open web add-in · Experimental copy export', back: 'Back to CFS Design',
    illustration: 'Illustration of two Z sections joined by a bolted lap',
  },
}
const t = key => words[props.locale]?.[key] ?? words.en[key] ?? key
</script>

<template>
  <section class="cfs-design" :aria-label="showBeam ? t('beam') : showAddIn ? t('addIn') : 'CFS Design'">
    <template v-if="!showAddIn && !showBeam">
      <header class="cfs-heading"><h2>{{ t('title') }}</h2><p>{{ t('description') }}</p></header>
      <div class="cfs-grid">
        <a class="cfs-card" :href="moduleHref('steel/cfs/beam')">
          <svg class="cfs-illustration" viewBox="0 0 180 130" role="img" :aria-label="t('beamIllustration')">
            <rect width="180" height="130" rx="10" fill="#f1ede6" />
            <path d="M18 57H162" stroke="#355e86" stroke-width="8" stroke-linecap="square" />
            <path d="M33 53v-9h43v9" fill="#80a4bd" />
            <path d="M76 53v-9h43v9" fill="#80a4bd" />
            <path d="M19 67l-8 13h16zM161 67l-8 13h16z" fill="#355e86" />
            <path d="M20 96Q52 126 90 96Q128 126 160 96" fill="none" stroke="#b77853" stroke-width="4" stroke-linecap="round" />
            <path d="M90 91v14m-7-7h14" stroke="#b77853" stroke-width="3" stroke-linecap="round" />
          </svg>
          <span class="cfs-card-copy"><strong>{{ t('beam') }}</strong><span>{{ t('beamDetail') }}</span><small>{{ t('beamReady') }}</small></span>
          <span class="cfs-arrow" aria-hidden="true">→</span>
        </a>
        <a class="cfs-card" :href="moduleHref('steel/cfs/lapping-node')">
          <svg class="cfs-illustration" viewBox="0 0 180 130" role="img" :aria-label="t('illustration')">
            <rect width="180" height="130" rx="10" fill="#f1ede6" />
            <g fill="none" stroke-linejoin="round" stroke-width="8">
              <path d="M25 28H75V102H121" stroke="#355e86" />
              <path d="M57 35H105V109H155" stroke="#80a4bd" />
            </g>
            <g fill="#fffefb" stroke="#23395d" stroke-width="2"><circle cx="88" cy="52" r="4"/><circle cx="88" cy="72" r="4"/><circle cx="88" cy="92" r="4"/></g>
            <path d="M21 116H159" stroke="#b6c3cc" stroke-dasharray="4 4" />
          </svg>
          <span class="cfs-card-copy"><strong>{{ t('addIn') }}</strong><span>{{ t('detail') }}</span><small>{{ t('ready') }}</small></span>
          <span class="cfs-arrow" aria-hidden="true">→</span>
        </a>
      </div>
    </template>
    <section v-else-if="showBeam" class="cfs-add-in" aria-labelledby="cfs-beam-title">
      <a class="cfs-back" :href="moduleHref('steel/cfs')">← {{ t('back') }}</a>
      <h2 id="cfs-beam-title">{{ t('beam') }}</h2>
      <CfsBeamView :locale="locale" :user="user" />
    </section>
    <section v-else class="cfs-add-in" aria-labelledby="cfs-add-in-title">
      <a class="cfs-back" :href="moduleHref('steel/cfs')">← {{ t('back') }}</a>
      <h2 id="cfs-add-in-title">{{ t('addIn') }}</h2>
      <p>{{ t('detail') }}</p>
      <CfsAddInView :locale="locale" :user="user" @update-locale="emit('update-locale', $event)" />
    </section>
  </section>
</template>

<style scoped>
.cfs-design{padding:22px;border:1px solid var(--surface-border);border-radius:12px;background:var(--surface-bg);color:#23395d}
.cfs-heading h2,.cfs-add-in h2{font-size:23px}.cfs-heading p,.cfs-add-in p{color:var(--muted-ink);font-size:16px;line-height:1.7}
.cfs-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-top:20px}
.cfs-card{position:relative;display:flex;align-items:center;gap:18px;min-width:0;min-height:164px;padding:20px;border:1px solid #23395d;border-radius:12px;background:var(--workspace-bg);color:#23395d;text-decoration:none;transition:background .16s,color .16s,box-shadow .16s,transform .16s}
.cfs-card:hover,.cfs-card:focus-visible{background:#23395d;color:#fff;box-shadow:0 6px 18px #23395d26;transform:translateY(-2px)}
.cfs-card:focus-visible{outline:3px solid #8bb6df;outline-offset:3px}.cfs-illustration{width:120px;flex:0 0 120px;border-radius:10px}
.cfs-card-copy{display:flex;flex-direction:column;gap:8px;min-width:0}.cfs-card-copy strong{font-size:18px}.cfs-card-copy>span{font-size:15px;line-height:1.5}.cfs-card-copy small{font-size:13px;opacity:.8}.cfs-arrow{position:absolute;top:8px;right:12px;font-size:20px}
.cfs-back{display:inline-block;margin-bottom:20px;font-size:16px}.cfs-add-in h2{margin:0}.cfs-status{display:inline-block;padding:4px 10px;border:1px solid #c7d3e0;border-radius:20px;background:var(--navigation-bg);color:#365579;font-size:14px}
@media(max-width:1000px){.cfs-grid{grid-template-columns:1fr}}
@media(max-width:600px){.cfs-design{padding:16px 12px}.cfs-card{gap:12px;padding:16px 12px}.cfs-illustration{width:88px;flex-basis:88px}.cfs-card-copy strong{font-size:17px}}
@media(prefers-reduced-motion:reduce){.cfs-card{transition:none;transform:none}}
</style>
