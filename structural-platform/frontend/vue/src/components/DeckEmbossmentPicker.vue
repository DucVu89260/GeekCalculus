<script setup>
import {computed,nextTick,onBeforeUnmount,onMounted,ref} from 'vue'
import inclined from '../assets/deckslab/embossment-inclined.webp'
import chevron from '../assets/deckslab/embossment-chevron.webp'
import curved from '../assets/deckslab/embossment-curved.webp'
import longitudinal from '../assets/deckslab/embossment-longitudinal.webp'
import combined from '../assets/deckslab/embossment-combined.webp'
const props=defineProps({modelValue:{type:Number,default:1},locale:{type:String,default:'en'}})
const emit=defineEmits(['update:modelValue'])
const L=(vi,en)=>props.locale==='vi'?vi:en
const types=computed(()=>[
 {value:1,label:L('Loại 1 · Gân nghiêng, chữ V hoặc cung','Type 1 · Inclined, chevron or curved'),
  images:[{src:inclined,name:L('Gân nghiêng','Inclined')},{src:chevron,name:L('Chữ V','Chevron')},{src:curved,name:L('Cung','Curved')}]},
 {value:2,label:L('Loại 2 · Gân dọc theo nhịp, hai hàng so le','Type 2 · Along the span, two staggered rows'),
  images:[{src:longitudinal,name:L('Hai hàng so le','Two staggered rows')}]},
 {value:3,label:L('Loại 3 · Gân đứng và gân ngang kết hợp','Type 3 · Vertical and horizontal combined'),
  images:[{src:combined,name:L('Gân đứng và gân ngang','Vertical and horizontal')}]},
])
const selected=computed(()=>types.value.find(x=>x.value===Number(props.modelValue))??types.value[0])
const open=ref(false),root=ref(null),button=ref(null)
const options=()=>[...root.value.querySelectorAll('[role=option]')]
async function show(){open.value=true;await nextTick();options()[types.value.indexOf(selected.value)]?.focus()}
function close(focus=true){open.value=false;if(focus)button.value?.focus()}
function pick(value){emit('update:modelValue',value);close()}
function move(event){
 const all=options(),i=all.indexOf(document.activeElement)
 const to={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:all.length-1}[event.key]
 if(to!==undefined){event.preventDefault();all[Math.min(all.length-1,Math.max(0,to))]?.focus()}
 else if(event.key==='Escape'){event.preventDefault();close()}
}
const outside=event=>{if(open.value&&!root.value?.contains(event.target))close(false)}
const left=event=>{if(open.value&&event.relatedTarget&&!root.value.contains(event.relatedTarget))close(false)}
onMounted(()=>document.addEventListener('pointerdown',outside))
onBeforeUnmount(()=>document.removeEventListener('pointerdown',outside))
</script>

<template>
  <div ref="root" class="embossment-picker" @focusout="left">
    <span id="deck-embossment-label">{{L('Kiểu gân dập trên bụng tôn','Web embossment type')}}</span>
    <button ref="button" type="button" class="picker-button" aria-haspopup="listbox" :aria-expanded="open"
      aria-labelledby="deck-embossment-label deck-embossment-value" @click="open?close():show()" @keydown.down.prevent="show">
      <img :src="selected.images[0].src" alt="" /><span id="deck-embossment-value">{{selected.label}}</span><span class="chevron" aria-hidden="true">▾</span>
    </button>
    <div v-if="open" class="picker-popup">
      <div role="listbox" class="picker-list" aria-labelledby="deck-embossment-label" @keydown="move">
        <button v-for="x in types" :key="x.value" type="button" role="option" class="picker-option" :class="{full:x.images.length>1}" :aria-selected="x.value===selected.value" @click="pick(x.value)">
          <strong>{{x.label}}</strong>
          <span class="pictures"><span v-for="image in x.images" :key="image.src" class="picture"><img :src="image.src" alt="" />{{image.name}}</span></span>
        </button>
      </div>
      <small>{{L('Hình dựng minh họa, gân được vẽ nổi hơn thực tế. Hãy đối chiếu với bản vẽ của nhà cung cấp.','Rendered illustrations with exaggerated embossment height. Compare with the supplier drawing.')}}</small>
    </div>
  </div>
</template>

<style scoped>
.embossment-picker{position:relative;display:flex;flex-direction:column;gap:5px;color:#45647b;font-size:13px}
.picker-button{display:flex;align-items:center;gap:10px;width:100%;min-height:40px;padding:5px 10px 5px 5px;border:1px solid #aec7d8;border-radius:6px;background:#fff;color:#244866;font:inherit;font-size:14px;text-align:left;cursor:pointer}
.picker-button img{width:60px;height:36px;object-fit:cover;border-radius:4px;flex:none}.picker-button .chevron{margin-left:auto}
.picker-popup{position:absolute;z-index:30;top:calc(100% + 4px);left:0;right:0;max-height:min(640px,80vh);overflow-y:auto;padding:8px;border:1px solid #9dbacd;border-radius:9px;background:#fff;box-shadow:0 12px 32px #12324a40}
.picker-popup small{display:block;padding:6px 8px;font-size:12px;line-height:1.5;color:#526d80}
.picker-option{display:block;width:100%;padding:9px;border:2px solid transparent;border-radius:8px;background:#fff;color:#244866;font:inherit;text-align:left;cursor:pointer}
.picker-option strong{display:block;margin-bottom:7px;font-size:14px}
.picker-option:hover,.picker-option:focus-visible{background:#eaf3fa;outline:none;border-color:#8fb6d1}.picker-option[aria-selected=true]{border-color:#1a66a8}
.picker-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.picker-option.full{grid-column:1/-1}
.pictures{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}.full .pictures{grid-template-columns:repeat(3,minmax(0,1fr))}.picture{font-size:12px;text-align:center;color:#45647b}
.picture img{display:block;width:100%;aspect-ratio:5/3;object-fit:cover;border-radius:6px;margin-bottom:4px}
@media(max-width:540px){.picker-list{grid-template-columns:repeat(2,minmax(0,1fr))}.full .pictures{gap:6px}.picture{font-size:11px}}
</style>
