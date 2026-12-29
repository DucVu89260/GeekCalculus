<script setup>
import {computed,inject,ref,watch} from 'vue'

// Uncontrolled during typing: do not emit/format until blur or Enter.
// This prevents a parent profile/geometry recalculation from rewriting the
// input while the user is entering a multi-digit engineering value.
const props=defineProps({
 modelValue:{type:Number,default:null},
 fieldLabel:{type:String,default:''},
 placeholder:{type:String,default:''},
 required:{type:Boolean,default:false},
 min:{type:Number,default:0},
 max:{type:Number,default:null}
})
const emit=defineEmits(['update:modelValue'])
const deckLocale=inject('deckLocale',ref('en'))
const vi=computed(()=>deckLocale.value==='vi')
const display=v=>v===null||v===undefined||!Number.isFinite(v)?'':Number(v).toFixed(3)
const draft=ref(display(props.modelValue))
const focused=ref(false)
const error=ref('')
watch(()=>props.modelValue,value=>{
 if(!focused.value)draft.value=display(value)
})
function focus(event){
 focused.value=true
 error.value=''
 event.target.select()
}
function input(event){
 draft.value=event.target.value
 error.value=''
}
function commit(){
 const raw=draft.value.trim()
 const normalized=raw.replace(',','.')
 if(!raw && !props.required){
  focused.value=false
  draft.value=''
  emit('update:modelValue',null)
  return
 }
 if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)){
  error.value=vi.value?'Nhập một số hợp lệ.':'Enter a valid decimal number.'
  focused.value=false
  return
 }
 const value=Number(normalized)
 if(!Number.isFinite(value)||value<props.min||
   (props.max!==null&&value>=props.max)){
  error.value=props.max!==null
    ?(vi.value?`Nhập số từ ${props.min} đến nhỏ hơn ${props.max}.`:`Enter a number from ${props.min} to less than ${props.max}.`)
    :(vi.value?`Nhập số ≥ ${props.min}.`:`Enter a number ≥ ${props.min}.`)
  focused.value=false
  return
 }
 focused.value=false
 error.value=''
 emit('update:modelValue',value)
 draft.value=display(value)
}
</script>
<template>
 <input type="text" inputmode="decimal" autocomplete="off" spellcheck="false"
   :value="draft" :placeholder="placeholder" :aria-label="fieldLabel"
   :aria-invalid="Boolean(error)" @focus="focus" @input="input"
   @blur="commit" @keydown.enter.prevent="$event.target.blur()" />
 <small v-if="error" role="alert" class="numeric-error">{{error}}</small>
</template>
<style scoped>
input{box-sizing:border-box;width:100%;padding:9px;border:1px solid #b9cad7;border-radius:6px;background:#fbfdff;color:#223b55;font-size:16px;min-height:44px;font-variant-numeric:tabular-nums}
input[aria-invalid="true"]{border-color:#b43d3d}
.numeric-error{font-size:12px;line-height:1.4;color:#b43d3d}
</style>
