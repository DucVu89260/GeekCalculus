<script setup>
import { computed } from 'vue'
import ConnectionThumbnail from './ConnectionThumbnail.vue'
import { CONNECTION_FAMILIES, CONNECTION_TYPES } from '../connections/catalog.js'

/** Head of a calculation page: icon and name of the connection, as on its selected card in the catalogue. */
const props = defineProps({ connection: { type: String, required: true }, locale: { type: String, required: true } })
const entry = computed(() => CONNECTION_TYPES.find(c => c.id === props.connection))
const family = computed(() => CONNECTION_FAMILIES.find(f => f.id === entry.value.family))
const name = item => item?.[props.locale === 'vi' ? 'name_vi' : 'name_en']
</script>

<template>
  <header class="connection-heading" :data-connection-heading="connection">
    <ConnectionThumbnail :connection="entry" :label="name(entry)" aria-hidden="true" />
    <div><small>{{ name(family) }}</small><h2>{{ name(entry) }}</h2></div>
  </header>
</template>

<style scoped>
.connection-heading{display:flex;align-items:center;gap:18px;padding:12px 16px;border-radius:10px;background:#23395d;color:#fff}.connection-heading .connection-thumbnail{flex:0 0 132px;width:132px}.connection-heading div{min-width:0}
small{font-size:14px;opacity:.8}h2{margin:3px 0 0;color:inherit;font-size:22px;line-height:1.3}
@media(max-width:600px){.connection-heading{gap:12px;padding:10px}.connection-heading .connection-thumbnail{flex-basis:88px;width:88px}h2{font-size:18px}}
@media print{.connection-heading{print-color-adjust:exact}}
</style>
