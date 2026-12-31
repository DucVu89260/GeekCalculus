<script setup>
import {computed} from 'vue'
import {bearingIllustrationSvg} from '../deckslab/bearingIllustration.js'
/** `construction.data.bearing` of the complete checks, for the widest support. The drawing contains numbers and fixed text only. */
const props=defineProps({data:{type:Object,required:true},locale:{type:String,default:'vi'}})
const vi=computed(()=>props.locale==='vi')
const drawing=computed(()=>bearingIllustrationSvg(props.data,props.locale))
const limited=computed(()=>props.data.bearingMm<props.data.bearingFullMm)
</script>
<template>
 <figure class="bearing-figure" :class="{limited}">
  <figcaption>
   <strong><template v-if="vi">Tôn mỏng trên gối rộng</template><template v-else>Thin deck on a wide support</template></strong>
   <span><template v-if="vi">Bụng tôn mỏng chỉ huy động được một đoạn gối. Tăng bề rộng gối quá đoạn này không làm tăng sức kháng ép bụng (AISI Bảng G5-5).</template><template v-else>A thin web engages only part of the support. A support wider than this length does not increase the web crippling strength (AISI Table G5-5).</template></span>
  </figcaption>
  <div class="drawing" v-html="drawing"></div>
 </figure>
</template>
<style scoped>
.bearing-figure{margin:16px 0;padding:14px;border:1px solid #cddde8;border-radius:9px;background:#fff}
.bearing-figure.limited{border:2px solid #b4232c}
figcaption{display:flex;flex-direction:column;gap:4px;font-size:13px;line-height:1.6;color:#233c50}figcaption strong{font-size:15px}
.drawing{overflow-x:auto}.drawing :deep(svg){display:block;width:100%;min-width:560px;max-width:820px;height:auto}
</style>
