<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { buildReport, markup } from '../cfs/beam-report.js'
import RatioRing from './RatioRing.vue'

const props = defineProps({ source: { type: Object, required: true }, locale: { type: String, required: true }, name: { type: String, default: '' }, build: { type: Function, default: buildReport } })
const emit = defineEmits(['close'])
const language = ref(props.locale)
const title = ref(props.name)
const author = ref('')
const sheet = ref(null)
const m = (vi, en) => (language.value === 'vi' ? vi : en)
const today = new Date()
const report = computed(() => props.build({ ...props.source, locale: language.value, title: title.value, author: author.value, date: today.toLocaleDateString(language.value === 'vi' ? 'vi-VN' : 'en-GB') }))
const print = () => window.print()
const onKey = event => { if (event.key === 'Escape') emit('close') }
onMounted(() => { document.addEventListener('keydown', onKey); sheet.value?.focus() })
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div v-if="report" ref="sheet" class="cfs-report" role="dialog" aria-modal="true" tabindex="-1" :aria-label="m('Thuyết minh tính toán', 'Calculation report')" :lang="language">
      <div class="cfs-report-bar">
        <label>{{ m('Tên công trình, cấu kiện', 'Project and member') }}<input v-model="title" type="text" maxlength="120"></label>
        <label>{{ m('Người tính', 'Prepared by') }}<input v-model="author" type="text" maxlength="80"></label>
        <span role="group" :aria-label="m('Ngôn ngữ thuyết minh', 'Report language')"><button v-for="code in ['vi', 'en']" :key="code" type="button" :class="{ active: language === code }" :aria-pressed="language === code" @click="language = code">{{ code.toUpperCase() }}</button></span>
        <button type="button" class="active" @click="print">{{ m('In hoặc lưu PDF', 'Print or save as PDF') }}</button>
        <button type="button" @click="emit('close')">{{ m('Đóng', 'Close') }}</button>
      </div>
      <article class="cfs-report-page">
        <header><h1>{{ report.title }}</h1><p>GeekCalculus · {{ report.method }} · {{ report.date }}<template v-if="report.author"> · {{ m('Người tính', 'Prepared by') }}: {{ report.author }}</template></p></header>
        <section v-for="(block, i) in report.blocks" :key="i"><h2>{{ i + 1 }}. {{ block.heading }}</h2>
          <template v-for="(line, j) in block.lines" :key="j">
            <h3 v-if="line.kind === 'heading'"><component :is="p.style || 'span'" v-for="(p, k) in markup(line.value)" :key="k">{{ p.text }}</component></h3>
            <p v-else-if="line.kind === 'text'"><component :is="p.style || 'span'" v-for="(p, k) in markup(line.value)" :key="k">{{ p.text }}</component><RatioRing v-if="line.ratio != null" class="after" :ratio="line.ratio" /></p>
            <div v-else-if="line.kind === 'table'" class="cfs-report-scroll"><table><thead><tr><th v-for="(h, k) in line.head" :key="k"><component :is="p.style || 'span'" v-for="(p, q) in markup(h)" :key="q">{{ p.text }}</component></th></tr></thead><tbody><tr v-for="(r, k) in line.rows" :key="k"><td v-for="(cell, q) in r" :key="q"><template v-if="cell?.ratio != null"><RatioRing :ratio="cell.ratio" :text="cell.value" /> {{ cell.note }}</template><template v-else><component :is="p.style || 'span'" v-for="(p, z) in markup(cell)" :key="z">{{ p.text }}</component></template></td></tr></tbody></table></div>
            <figure v-else-if="line.kind === 'figure'"><svg :viewBox="`0 0 ${line.width} ${line.height}`" role="img" :aria-label="markup(line.title).map(p => p.text).join('')"><component :is="tag" v-for="([tag, attributes, content], k) in line.shapes" :key="k" v-bind="attributes">{{ content }}</component></svg><figcaption><component :is="p.style || 'span'" v-for="(p, k) in markup(line.title)" :key="k">{{ p.text }}</component></figcaption></figure>
            <div v-else class="cfs-report-calc"><span v-for="key in ['label', 'formula', 'value', 'clause']" :key="key" :class="key"><component :is="p.style || 'span'" v-for="(p, k) in markup(line[key])" :key="k">{{ p.text }}</component><RatioRing v-if="key === 'value' && line.ratio != null" class="after" :ratio="line.ratio" /><small v-if="key === 'formula' && line.numbers"><component :is="p.style || 'span'" v-for="(p, k) in markup(line.numbers)" :key="k">{{ p.text }}</component></small></span></div>
          </template></section>
        <footer>{{ m('Phần mềm đang phát triển. Kỹ sư chịu trách nhiệm phải tự kiểm tra kết quả trước khi dùng.', 'Software in development. The responsible engineer must verify the results before use.') }}</footer>
      </article>
    </div>
  </Teleport>
</template>

<style>
.cfs-report{position:fixed;inset:0;z-index:1000;overflow:auto;background:#e6e2da;color:#1f2f45;outline:none}
.cfs-report-bar{position:sticky;top:0;z-index:1;display:flex;flex-wrap:wrap;align-items:flex-end;gap:10px;padding:12px 18px;background:#23395d;color:#fff}.cfs-report-bar label{display:flex;flex-direction:column;gap:4px;flex:1 1 180px;max-width:320px;font-size:14px}.cfs-report-bar input{padding:7px 10px;font-size:15px}.cfs-report-bar span{display:flex;gap:4px}
.cfs-report-bar button{padding:8px 14px;border:1px solid #9cb0c6;border-radius:7px;background:transparent;color:#fff;font-size:15px;cursor:pointer}.cfs-report-bar button.active{background:#fffefb;color:#23395d}.cfs-report-bar button:focus-visible{outline:3px solid #8bb6df;outline-offset:2px}
.cfs-report-page{max-width:820px;margin:20px auto;padding:36px 40px;background:#fff;font-size:14px;line-height:1.5}.cfs-report-page h1{margin:0;font-size:23px;line-height:1.3}.cfs-report-page header p{margin:4px 0 0;color:#50627a}.cfs-report-page h2{margin:24px 0 8px;padding-bottom:4px;border-bottom:1px solid #b9c5d3;font-size:17px}.cfs-report-page h3{margin:14px 0 4px;font-size:14px}.cfs-report-page p{margin:6px 0}
.cfs-report-page sub,.cfs-report-page sup{font-size:.72em;line-height:0}.cfs-report-scroll{overflow-x:auto}.cfs-report-page table{width:100%;margin:8px 0;border-collapse:collapse;font-size:13px}.cfs-report-page th,.cfs-report-page td{padding:4px 8px;border:1px solid #c6d0db;text-align:left;font-variant-numeric:tabular-nums}.cfs-report-page th{background:#eef2f6}
.cfs-report-page figure{margin:10px 0 14px}.cfs-report-page figure svg{display:block;width:100%;height:auto}.cfs-report-page figcaption{margin-top:2px;color:#50627a;font-size:12px;text-align:center}.cfs-report-calc small{display:block;color:#50627a;font-size:12px}
.cfs-report-calc{display:grid;grid-template-columns:120px minmax(0,1fr) 175px 130px;gap:10px;padding:3px 0;border-bottom:1px dotted #d5dce4}.cfs-report-calc .value{font-weight:600;font-variant-numeric:tabular-nums}.cfs-report-calc .clause{color:#50627a;font-size:12px}.cfs-report-page .after{margin-left:.5em}.cfs-report-page footer{margin-top:26px;color:#50627a;font-size:12px}
@media(max-width:640px){.cfs-report-page{margin:0;padding:18px 14px}.cfs-report-calc{grid-template-columns:90px minmax(0,1fr)}.cfs-report-bar{position:static}}
@media print{@page{size:A4;margin:14mm}html:has(.cfs-report),body:has(> .cfs-report){background:#fff!important}body:has(> .cfs-report)>*:not(.cfs-report){display:none!important}.cfs-report{position:static;overflow:visible;background:#fff}.cfs-report-bar{display:none}.cfs-report-page{max-width:none;margin:0;padding:0;font-size:10.5pt}.cfs-report-page h2,.cfs-report-page h3{break-after:avoid}.cfs-report-calc,.cfs-report-page tr,.cfs-report-page figure{break-inside:avoid}.cfs-report-page figure{print-color-adjust:exact;-webkit-print-color-adjust:exact}.cfs-report-calc{grid-template-columns:28mm minmax(0,1fr) 42mm 30mm}.cfs-report-page th{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
</style>
