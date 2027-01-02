<script setup>
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { WIND_GROUPS, WIND_BUILDINGS } from '../../../../standards/asce7-10-wind-catalog.mjs'
import { CALCULATORS, EXPOSED, translate } from '../../../../standards/wind/index.mjs'
import { moduleHref } from '../modules'
import { shareEdition, sharedEdition } from '../wind/site-data.js'
import WindEnvelopeWorkspace from './WindEnvelopeWorkspace.vue'
import WindDirectionalView from './WindDirectionalView.vue'
import WindBuildingSketch from './WindBuildingSketch.vue'
import WindSpeedConversionView from './WindSpeedConversionView.vue'
import reportImage from '../assets/wind/wind-report.webp'
import terrainImage from '../assets/wind/wind-terrain.webp'
import diaphragmImage from '../assets/wind/wind-diaphragm.webp'

import buildingImage from '../assets/wind/directional-building.webp'
import simplifiedImage from '../assets/wind/directional-simplified.webp'
import domeImage from '../assets/wind/directional-dome.webp'
import archImage from '../assets/wind/directional-arch.webp'
import canopyImage from '../assets/wind/directional-canopy.webp'

import solidSignImage from '../assets/wind/solid-sign.webp'
import attachedSignImage from '../assets/wind/attached-sign.webp'
import chimneyTankImage from '../assets/wind/chimney-tank.webp'
import openSignImage from '../assets/wind/open-sign.webp'
import trussedTowerImage from '../assets/wind/trussed-tower.webp'
import rooftopEquipmentImage from '../assets/wind/rooftop-equipment.webp'
import claddingLowRiseImage from '../assets/wind/cladding-low-rise.webp'
import claddingLowRiseSimplifiedImage from '../assets/wind/cladding-low-rise-simplified.webp'
import claddingHighRiseImage from '../assets/wind/cladding-high-rise.webp'
import claddingSimplifiedImage from '../assets/wind/cladding-simplified.webp'
import claddingOpenImage from '../assets/wind/cladding-open.webp'
import siteParametersImage from '../assets/wind/site-parameters.webp'

const catalogImages = {
  'solid-sign': solidSignImage,
  'attached-sign': attachedSignImage,
  'chimney-tank': chimneyTankImage,
  'open-sign': openSignImage,
  'trussed-tower': trussedTowerImage,
  'rooftop-equipment': rooftopEquipmentImage,
  'cladding-low-rise': claddingLowRiseImage,
  'cladding-low-rise-simplified': claddingLowRiseSimplifiedImage,
  'cladding-high-rise': claddingHighRiseImage,
  'cladding-simplified': claddingSimplifiedImage,
  'cladding-open': claddingOpenImage,
  'site-parameters': siteParametersImage,
  'directional-building': buildingImage,
  'directional-simplified': simplifiedImage,
  'domed-roof': domeImage,
  'arched-roof': archImage,
  'free-roof': canopyImage,
  'envelope-low-rise': reportImage,
  'low-rise-envelope': terrainImage,
  'low-rise-simplified': diaphragmImage,
}

const WindModuleView = defineAsyncComponent(()=>import('./WindModuleView.vue'))
const props = defineProps({locale:{type:String,default:'vi'},workspace:{type:String,default:''},user:{type:Object,default:null}})
const open = ref(false), group = ref('envelope')
const en = computed(()=>props.locale==='en')
const t = (vi,english)=>en.value?english:vi
// The first page of low-rise buildings is not one of the calculators and stays with ASCE 7-10.
const edition = ref(sharedEdition(props.user)); const has = id => (CALCULATORS[id]?.editions ?? ['7-10']).includes(edition.value)
function choose(e) { edition.value = e; shareEdition(props.user, e); open.value = true }
const choices = computed(()=>WIND_BUILDINGS.filter(item=>item.group===group.value && has(item.id)))
watch(()=>props.workspace,(value,old)=>{if(!value){edition.value=sharedEdition(props.user); if(old && old!=='speed') open.value=true}})
const plain = text=>text.replace(/[_^]\{([^}]*)\}/g,'$1')
const calculator = computed(()=>WIND_BUILDINGS.some(item=>item.id===props.workspace)?props.workspace:'')
watch(calculator,id=>{const item=WIND_BUILDINGS.find(b=>b.id===id);if(item) group.value=item.group},{immediate:true})
</script>
<template>
  <WindEnvelopeWorkspace v-if="workspace === 'envelope'" :locale="locale" :user="user" />
  <div v-else-if="workspace === 'directional'"><a class="wind-back" :href="moduleHref('loads/wind')">← {{ t('Loại công trình','Building types') }}</a><WindDirectionalView :locale="locale" :user="user" /></div>
  <div v-else-if="workspace === 'speed'"><a class="wind-back" :href="moduleHref('loads/wind')">← {{ t('Tải trọng gió','Wind loads') }}</a><WindSpeedConversionView :locale="locale" :user="user" /></div>
  <WindModuleView v-else-if="calculator" :key="calculator" :calculator="calculator" :locale="locale" :user="user" />
  <section v-else class="wind-picker" aria-label="Wind Load Generator">
    <header><span class="wind-eyebrow">LOADING / WIND LOAD GENERATOR</span><h2>{{ t('Tải trọng gió','Wind Load Generator') }}</h2><p>{{ t('Chọn tiêu chuẩn, phương pháp và loại công trình để bắt đầu.','Choose a standard, procedure and building type to begin.') }}</p></header>
    <div class="wind-standards" aria-label="Wind standards"><button v-for="e in EXPOSED" :key="e" type="button" :aria-pressed="open && edition===e" :data-wind-edition="e" @click="choose(e)">ASCE {{ e }} <small>{{ t('Chọn công trình','Choose building') }} →</small></button><button type="button" disabled>EN 1991-1-4</button></div>
    <p><a class="wind-back" data-wind-tool="speed-conversion" :href="moduleHref('loads/wind/speed-conversion')">{{ t('Quy đổi vận tốc gió và áp lực theo chiều cao','Wind speed conversion and pressure over height') }} →</a></p>
    <template v-if="open">
      <nav class="wind-procedures" aria-label="Wind procedures"><button v-for="item in WIND_GROUPS" :key="item.id" type="button" :aria-pressed="group===item.id" @click="group=item.id"><small>CHAPTER {{ item.chapter }}</small><strong>{{ en?item.en:item.vi }}</strong></button></nav>
      <div class="wind-building-grid"><a v-for="item in choices" :key="item.id" :href="moduleHref(`loads/wind/${item.id}`)" :data-wind-building="item.id" class="wind-building-card">
        <img v-if="catalogImages[item.id]" class="catalog-image" :src="catalogImages[item.id]" width="880" height="500" alt="" />
        <div v-else class="building-image"><WindBuildingSketch mode="catalog" :shape="item.shape" /></div>
        <div class="building-caption"><small>{{ CALCULATORS[item.id] ? translate(item.ref, edition) : item.ref }} · ASCE {{ edition }}</small><h3>{{ plain(en?item.en:item.vi) }}</h3><p>{{ item.text[en?1:0] }}</p><span>{{ t('Mở module','Open module') }} →</span></div></a></div>
    </template>
    <p v-else class="wind-prompt">{{ t('Bấm một phiên bản ASCE 7 để xem các loại công trình có hình minh họa.','Select an edition of ASCE 7 to browse illustrated building types.') }}</p>
  </section>
</template>
<style scoped>
.wind-picker{background:#f7fafc;border:1px solid #d4e0e8;border-radius:12px;padding:24px;color:#23395d}.wind-eyebrow{font-size:12px;letter-spacing:.12em;color:#607b91}.wind-picker h2{font-size:27px;margin:10px 0}.wind-picker header p{color:#60768b;line-height:1.7}.wind-standards{display:flex;gap:9px;flex-wrap:wrap;margin:22px 0}.wind-standards button{background:white;border:1px solid #bbcad8;border-radius:8px;padding:12px 17px;font-size:16px;color:#23395d;cursor:pointer}.wind-standards button[aria-pressed=true]{background:#23395d;color:white}.wind-standards small{font-size:11px;margin-left:8px}.wind-standards button:disabled{opacity:.45;cursor:default}.wind-procedures{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin:24px 0}.wind-procedures button{display:grid;gap:7px;text-align:left;background:white;border:1px solid #cbd8e3;border-radius:8px;padding:14px;color:#36536c;cursor:pointer}.wind-procedures button[aria-pressed=true]{background:#e8f0f7;border-color:#456f91;box-shadow:inset 0 3px #315e82}.wind-procedures small{font-size:11px;letter-spacing:.08em}.wind-procedures strong{font-size:14px;line-height:1.5}.wind-building-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}.wind-building-card{border:1px solid #cbd9e4;background:white;border-radius:12px;text-decoration:none;color:#23395d;overflow:hidden;text-align:left;min-width:0;display:flex;flex-direction:column;padding:0;font:inherit}.wind-building-card[href]:hover{border-color:#366788;box-shadow:0 5px 18px #23395d15}.catalog-image{display:block;width:100%;height:auto;border-bottom:1px solid #edf4f8}
.building-image{background:#edf4f8;padding:15px 10px}.building-caption{padding:18px}.building-caption small{font-size:12px;color:#627b90}.building-caption h3{font-size:19px;line-height:1.4;margin:10px 0}.building-caption p{font-size:13px;line-height:1.7;color:#667d91}.building-caption>span{display:inline-block;margin-top:12px;font-size:13px;font-weight:700}.wind-prompt{border-top:1px solid #d3dfe8;padding-top:20px;color:#617a8f}.wind-back{display:inline-block;color:#315e82;margin-bottom:16px}button:focus-visible,a:focus-visible{outline:2px solid #4e91bc;outline-offset:3px}@media(max-width:1000px){.wind-procedures{grid-template-columns:repeat(2,minmax(0,1fr))}.wind-building-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:600px){.wind-building-grid,.wind-procedures{grid-template-columns:1fr}.wind-picker{padding:16px}.wind-picker h2{font-size:23px}}
</style>
