<script setup>
import { computed, defineAsyncComponent, reactive, ref, watch } from 'vue'
import LocationCombobox from './LocationCombobox.vue'
import ProjectFields from './ProjectFields.vue'
import WindVietnamBasis from './WindVietnamBasis.vue'
import { coordinatesOf, mapLink } from '../../../../standards/project/fields.mjs'
import { provinces } from '../wind/vietnam-places.js'
import { numbers, seismicIn, seismicOf, windForm, windValues } from '../projects/summary.js'

const ProjectPlace = defineAsyncComponent(() => import('./ProjectPlace.vue'))

/** Location, wind and seismic of a project: one of the sections 'site', 'wind' or 'seismic'. */
const props = defineProps({ locale: { type: String, required: true }, section: { type: Object, required: true }, data: { type: Object, required: true }, errors: { type: Object, default: () => ({}) }, number: { type: String, default: '' } })
const m = (a, b) => (props.locale === 'vi' ? a : b); const n = computed(() => numbers(props.locale))

const paste = ref(''); const problem = ref('')
function readMap() {
  const text = paste.value.trim(); if (!text) return
  const point = coordinatesOf(text); const link = /^https:\/\//.test(text)
  if (link) props.data.map_url = text
  if (point) { Object.assign(props.data, point); problem.value = ''; paste.value = '' }
  else problem.value = link ? m('Link rút gọn không chứa tọa độ. Hãy mở link, chép địa chỉ đầy đủ trên thanh địa chỉ hoặc dán tọa độ.', 'A short link holds no coordinates. Open it and copy the full address, or paste the coordinates.') : m('Không đọc được tọa độ. Ví dụ: 10.7769, 106.7009', 'No coordinates found. Example: 10.7769, 106.7009')
}
const located = computed(() => Number.isFinite(props.data.lat) && Number.isFinite(props.data.lng))

const named = f => /^(old|new)_/.test(f.key)

const form = reactive(windForm(props.data))
// The place list of the site section may choose the wind and seismic rows too.
if (props.section.id === 'wind') watch(() => props.data.wind_place, id => { if (id && id !== form.place) Object.assign(form, windForm(props.data)) })
if (props.section.id === 'wind') watch(form, () => { for (const [k, v] of Object.entries(windValues(form))) if (v === undefined) delete props.data[k]; else props.data[k] = v }, { deep: true })
const windExtra = computed(() => props.section.fields.filter(f => !Object.keys(windValues(form)).includes(f.key)))

const provinceId = ref(seismicOf(props.data.seismic_place)?.province_id ?? '')
const places = computed(() => seismicIn(provinceId.value)); const place = computed(() => seismicOf(props.data.seismic_place))
if (props.section.id === 'seismic') watch(place, k => { if (k) provinceId.value = k.province_id })
watch(provinceId, () => { if (place.value?.province_id !== provinceId.value) delete props.data.seismic_place })
function choosePlace(id) {
  if (!id) { delete props.data.seismic_place; return }
  props.data.seismic_place = id; const p = seismicOf(id)
  if (!props.data.old_province && !props.data.old_district) Object.assign(props.data, { old_province: p.province, old_district: p.location })
}
</script>

<template>
  <template v-if="section.id === 'site'">
    <div class="line"><label class="paste">{{ m('Dán link Google Maps hoặc tọa độ', 'Paste a Google Maps link or coordinates') }}<input v-model="paste" type="text" data-map-paste @keydown.enter.prevent="readMap"></label><button type="button" data-map-read @click="readMap">{{ m('Lấy tọa độ', 'Read coordinates') }}</button><a v-if="located" :href="mapLink(data.lat, data.lng)" target="_blank" rel="noopener noreferrer">{{ m('Mở trên Google Maps', 'Open in Google Maps') }} ↗</a></div>
    <p v-if="problem" class="alert" role="alert">{{ problem }}</p>
    <ProjectFields :locale="locale" :fields="section.fields.filter(f => !named(f))" :data="data" :errors="errors" />
    <ProjectPlace :locale="locale" :data="data" />
    <details :open="section.fields.some(f => named(f) && errors[f.key])"><summary>{{ m('Sửa tên bằng tay', 'Edit the names by hand') }}</summary><ProjectFields :locale="locale" :fields="section.fields.filter(named)" :data="data" :errors="errors" /></details>
    <p class="hint">{{ m('Số liệu gió và động đất tra theo địa danh cũ, vì bảng của QCVN 02:2022 dùng tên cũ.', 'Wind and seismic values are looked up by the old names, which the tables of QCVN 02:2022 use.') }}</p>
  </template>
  <template v-else-if="section.id === 'wind'">
    <WindVietnamBasis :locale="locale" :form="form" />
    <ProjectFields :locale="locale" :fields="windExtra" :data="data" :errors="errors" />
  </template>
  <template v-else>
    <div class="place"><LocationCombobox id="project-seismic-province" v-model="provinceId" :options="provinces" :label="m('Tỉnh, thành phố (tên năm 2022)', 'Province or city (2022 names)')" :placeholder="m('Chọn hoặc gõ tên tỉnh', 'Choose or type a province')" :empty-message="m('Không tìm thấy.', 'Not found.')" />
      <label>{{ m('Địa điểm theo Bảng 6.1 và 6.2', 'Place in Tables 6.1 and 6.2') }}<select :value="data.seismic_place ?? ''" :disabled="!provinceId" data-field="seismic_place" @change="choosePlace($event.target.value)"><option value="">{{ m('Chọn địa điểm', 'Choose a place') }}</option><option v-for="p in places" :key="p.id" :value="p.id">{{ p.location }}</option></select></label></div>
    <p v-if="place" class="answer" data-seismic-result><span v-for="([label, v]) in [['a_gR', place.agr], ['S_s', place.ss], ['S_1', place.s1]]" :key="label">{{ label.split('_')[0] }}<sub>{{ label.split('_')[1] }}</sub> = <strong>{{ v?.value_g == null ? m('bảng không cho giá trị', 'no value in the table') : `${n(v.value_g)} g` }}</strong></span><span>{{ m('QCVN 02:2022, trang', 'QCVN 02:2022, page') }} {{ place.agr?.source?.printed_page }}, {{ place.ss?.source?.printed_page }}</span></p>
  </template>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
summary{padding:6px 0;font-size:15px;font-weight:600;cursor:pointer}.paste{flex:1 1 320px!important;max-width:none!important}.line a{padding:9px 4px;color:#12679a;font-weight:600}
.place{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:12px;align-items:end;margin:12px 0}.place>label{display:flex;flex-direction:column;gap:9px;font-size:15px;font-weight:650;min-width:0}.place select{width:100%;padding:12px;font-size:15px}.place :deep(label){font-size:15px;font-weight:650}
.answer{display:flex;flex-wrap:wrap;gap:8px 28px;margin:12px 0;padding:12px 14px;border-radius:8px;background:var(--soft-bg);font-size:15px}.answer strong{font-size:17px}
@media(max-width:700px){.place{grid-template-columns:minmax(0,1fr)}}
</style>
