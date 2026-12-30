<script setup>
import { markup } from '../cfs/beam-report.js'
defineProps({ figure: { type: Object, required: true } })
</script>

<template>
  <figure class="cfs-figure"><svg :viewBox="`0 0 ${figure.width} ${figure.height}`" role="img" :aria-label="markup(figure.title).map(p => p.text).join('')"><component :is="tag" v-for="([tag, attributes, content], k) in figure.shapes" :key="k" v-bind="attributes">{{ content }}</component></svg><figcaption>{{ figure.title }}</figcaption></figure>
</template>

<style scoped>
.cfs-figure{margin:12px 0}.cfs-figure svg{display:block;width:100%;height:auto}.cfs-figure figcaption{margin-top:4px;color:var(--muted-ink);font-size:14px;text-align:center}
</style>
