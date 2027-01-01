<script setup>
import { markup } from '../cfs/beam-report.js'
import RatioRing from './RatioRing.vue'

/** Lines of a calculation report: heading, text, table, figure or a worked formula. Used by the report and by the pages. */
defineProps({ lines: { type: Array, required: true } })
</script>

<template>
  <template v-for="(line, j) in lines" :key="j">
    <h3 v-if="line.kind === 'heading'"><component :is="p.style || 'span'" v-for="(p, k) in markup(line.value)" :key="k">{{ p.text }}</component></h3>
    <p v-else-if="line.kind === 'text'"><component :is="p.style || 'span'" v-for="(p, k) in markup(line.value)" :key="k">{{ p.text }}</component><RatioRing v-if="line.ratio != null" class="after" :ratio="line.ratio" /></p>
    <div v-else-if="line.kind === 'table'" class="cfs-report-scroll"><table><thead><tr><th v-for="(h, k) in line.head" :key="k"><component :is="p.style || 'span'" v-for="(p, q) in markup(h)" :key="q">{{ p.text }}</component></th></tr></thead><tbody><tr v-for="(r, k) in line.rows" :key="k"><td v-for="(cell, q) in r" :key="q"><template v-if="cell?.ratio != null"><RatioRing :ratio="cell.ratio" :text="cell.value" /> {{ cell.note }}</template><template v-else><component :is="p.style || 'span'" v-for="(p, z) in markup(cell)" :key="z">{{ p.text }}</component></template></td></tr></tbody></table></div>
    <figure v-else-if="line.kind === 'figure'"><svg :viewBox="`0 0 ${line.width} ${line.height}`" role="img" :aria-label="markup(line.title).map(p => p.text).join('')"><component :is="tag" v-for="([tag, attributes, content], k) in line.shapes" :key="k" v-bind="attributes">{{ content }}</component></svg><figcaption><component :is="p.style || 'span'" v-for="(p, k) in markup(line.title)" :key="k">{{ p.text }}</component></figcaption></figure>
    <div v-else class="cfs-report-calc"><span v-for="key in ['label', 'formula', 'value', 'clause']" :key="key" :class="key"><component :is="p.style || 'span'" v-for="(p, k) in markup(line[key])" :key="k">{{ p.text }}</component><RatioRing v-if="key === 'value' && line.ratio != null" class="after" :ratio="line.ratio" /><small v-if="key === 'formula' && line.numbers"><component :is="p.style || 'span'" v-for="(p, k) in markup(line.numbers)" :key="k">{{ p.text }}</component></small></span></div>
  </template>
</template>
