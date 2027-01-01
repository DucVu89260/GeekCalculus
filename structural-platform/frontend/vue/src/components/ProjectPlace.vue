<script setup>
import { computed, ref, watch } from 'vue'
import LocationCombobox from './LocationCombobox.vue'
import tables from '../../../../standards/qcvn02-2022-locations.json' with { type: 'json' }
import { communesOf, districtsOf, newPlace, oldCommunesOf, oldPlace, oldProvinces, provinces, qcvnRows, sourcesOf, targetsOf } from '../../../../standards/project/places/places.mjs'
import { windForm, windValues } from '../projects/summary.js'

/** Lists of old and new place names. Loaded only when a project is open, because the lists are large. */
const props = defineProps({ locale: { type: String, required: true }, data: { type: Object, required: true } })
const m = (a, b) => (props.locale === 'vi' ? a : b)
const names = k => ({ old_province: k?.province.name, old_district: k?.district.name, old_commune: k?.commune.name })
const write = values => { for (const [key, value] of Object.entries(values)) if (value) props.data[key] = value; else delete props.data[key] }

const stored = oldPlace(props.data.old_code); const storedNew = newPlace(props.data.new_code)
const oldProvince = ref(stored?.province.code ?? ''); const oldDistrict = ref(stored?.district.code ?? ''); const newProvince = ref(storedNew?.province.code ?? '')
const options = list => list.map(r => ({ id: r.code, name: r.code.startsWith('d:') ? m('Toàn huyện', 'Whole district') : r.former?.length ? `${r.name} (${m('trước là', 'formerly')} ${r.former.join(', ')})` : r.name }))
const districts = computed(() => options(districtsOf(oldProvince.value))); const oldCommunes = computed(() => options(oldCommunesOf(oldDistrict.value))); const newCommunes = computed(() => options(communesOf(newProvince.value)))

const old = computed(() => oldPlace(props.data.old_code)); const now = computed(() => newPlace(props.data.new_code))
const targets = computed(() => targetsOf(props.data.old_code)); const sources = computed(() => sourcesOf(props.data.new_code))
const differs = computed(() => old.value && now.value && !targets.value.some(t => t.commune.code === now.value.commune.code))
// Names typed by hand are no longer the unit of the code.
watch(() => [props.data.old_province, props.data.old_district, props.data.old_commune], () => { if (old.value && Object.entries(names(old.value)).some(([k, v]) => props.data[k] !== v)) delete props.data.old_code })
watch(() => [props.data.new_province, props.data.new_commune], () => { if (now.value && (props.data.new_province !== now.value.province.name || props.data.new_commune !== now.value.commune.name)) delete props.data.new_code })

function setNew(code) { const k = newPlace(code); write({ new_province: k?.province.name, new_commune: k?.commune.name, new_code: k?.commune.code }); if (k) newProvince.value = k.province.code }
function setOld(code) {
  const k = oldPlace(code); if (!k) return
  write({ ...names(k), old_code: k.commune.code }); oldProvince.value = k.province.code; oldDistrict.value = k.district.code
  const to = targetsOf(code)
  if (to.length === 1) setNew(to[0].commune.code); else if (!to.some(t => t.commune.code === props.data.new_code)) { setNew(''); newProvince.value = to[0].province.code }
}
function chooseNew(code) {
  setNew(code); const list = sourcesOf(code)
  if (list.length === 1) setOld(list[0].commune.code); else if (old.value && !list.some(s => s.commune.code === old.value.commune.code)) write({ old_province: '', old_district: '', old_commune: '', old_code: '' })
}
function changeOldProvince(code) { if (code !== oldProvince.value) { oldProvince.value = code; oldDistrict.value = '' } }

const rows = computed(() => qcvnRows(tables, props.data.old_code))
const WHY = { joined: ['huyện này đã nhập thêm một huyện khác sau năm 2022', 'this district took in another one after 2022'], communes: ['bảng chia huyện này theo từng xã, và không ghi tên xã này', 'the table splits this district by commune and does not name this one'], name: ['bảng năm 2022 không có tên huyện này', 'the table of 2022 does not have this district'] }
const found = computed(() => rows.value && [[m('Gió, Bảng 5.1', 'Wind, Table 5.1'), rows.value.wind, k => `${m('vùng gió', 'wind zone')} ${k.zone}`], [m('Động đất, Bảng 6.1', 'Seismic, Table 6.1'), rows.value.seismic, null]].map(([title, k, extra]) => ({ title, text: k.row ? `${k.row.location}${extra ? ` (${extra(k.row)})` : ''}` : `${m('cần tự chọn, vì', 'choose it yourself, because')} ${WHY[k.why][props.locale === 'vi' ? 0 : 1]}`, ok: Boolean(k.row) })))
const applied = computed(() => rows.value && (!rows.value.wind.row || props.data.wind_place === rows.value.wind.row.id) && (!rows.value.seismic.row || props.data.seismic_place === rows.value.seismic.row.id))
function apply() {
  const { wind, seismic } = rows.value
  if (wind.row) write(windValues({ ...windForm(props.data), on: true, place: wind.row.id }))
  if (seismic.row) props.data.seismic_place = seismic.row.id
}
</script>

<template>
  <div class="places" data-place-lists>
    <h4>{{ m('Địa danh cũ (trước 1/7/2025)', 'Old place name (before 1 July 2025)') }}</h4>
    <div class="row">
      <LocationCombobox id="old-province" :model-value="oldProvince" :options="options(oldProvinces)" :label="m('Tỉnh, thành phố', 'Province or city')" :placeholder="m('Chọn hoặc gõ tên', 'Choose or type')" :empty-message="m('Không tìm thấy.', 'Not found.')" @update:model-value="changeOldProvince" />
      <LocationCombobox id="old-district" :key="`d${oldProvince}`" v-model="oldDistrict" :options="districts" :label="m('Quận, huyện', 'District')" :placeholder="m('Chọn hoặc gõ tên', 'Choose or type')" :empty-message="oldProvince ? m('Không tìm thấy.', 'Not found.') : m('Hãy chọn tỉnh trước.', 'Choose the province first.')" />
      <LocationCombobox id="old-commune" :key="`c${oldDistrict}`" :model-value="data.old_code ?? ''" :options="oldCommunes" :label="m('Xã, phường', 'Commune or ward')" :placeholder="m('Chọn hoặc gõ tên', 'Choose or type')" :empty-message="oldDistrict ? m('Không tìm thấy.', 'Not found.') : m('Hãy chọn huyện trước.', 'Choose the district first.')" @update:model-value="setOld" />
    </div>
    <div v-if="old && targets.length > 1" class="choose" data-place-split><p>{{ m('Xã này được chia cho nhiều xã mới. Hãy chọn xã mới theo vị trí công trình:', 'This commune was split between several new ones. Choose the one the site lies in:') }}</p><div class="choices"><button v-for="t in targets" :key="t.commune.code" type="button" :class="{ active: data.new_code === t.commune.code }" :aria-pressed="data.new_code === t.commune.code" @click="setNew(t.commune.code)">{{ t.commune.name }}{{ t.sure ? '' : ` (${m('cần kiểm tra', 'to check')})` }}</button></div></div>
    <h4>{{ m('Địa danh mới (từ 1/7/2025)', 'New place name (from 1 July 2025)') }}</h4>
    <div class="row">
      <LocationCombobox id="new-province" v-model="newProvince" :options="options(provinces)" :label="m('Tỉnh, thành phố', 'Province or city')" :placeholder="m('Chọn hoặc gõ tên', 'Choose or type')" :empty-message="m('Không tìm thấy.', 'Not found.')" />
      <LocationCombobox id="new-commune" :key="`n${newProvince}`" :model-value="data.new_code ?? ''" :options="newCommunes" :label="m('Xã, phường, đặc khu', 'Commune, ward or special zone')" :placeholder="m('Chọn hoặc gõ tên', 'Choose or type')" :empty-message="newProvince ? m('Không tìm thấy.', 'Not found.') : m('Hãy chọn tỉnh trước.', 'Choose the province first.')" @update:model-value="chooseNew" />
    </div>
    <div v-if="now && !old && sources.length" class="choose" data-place-sources><p>{{ m('Xã mới này gồm các xã cũ sau. Hãy chọn xã cũ của công trình để tra QCVN 02:2022:', 'This new commune was formed from these old ones. Choose the old one of the site to look up QCVN 02:2022:') }}</p><div class="choices"><button v-for="s in sources" :key="s.commune.code" type="button" @click="setOld(s.commune.code)">{{ s.commune.code.startsWith('d:') ? '' : `${s.commune.name}, ` }}{{ s.district.name }}{{ s.whole ? '' : ` (${m('một phần', 'part')})` }}</button></div></div>
    <p v-if="differs" class="alert" role="alert">{{ m('Xã mới đang chọn không được lập từ xã cũ đang chọn.', 'The chosen new commune was not formed from the chosen old one.') }}</p>
    <div v-if="found" class="qcvn" data-place-qcvn><p v-for="k in found" :key="k.title"><strong>{{ k.title }}:</strong> <span :class="{ open: !k.ok }">{{ k.text }}</span></p>
      <div class="line"><button type="button" class="primary" :disabled="applied || (!rows.wind.row && !rows.seismic.row)" data-place-apply @click="apply">{{ applied && (rows.wind.row || rows.seismic.row) ? m('Đã dùng cho gió và động đất', 'Used for wind and seismic') : m('Dùng cho gió và động đất', 'Use for wind and seismic') }}</button></div>
      <p class="hint">{{ m('QCVN 02:2022 dùng tên năm 2022. Hãy kiểm tra lại nếu xã hoặc huyện đã đổi tên hay sáp nhập từ 2022 đến 6/2025.', 'QCVN 02:2022 uses the names of 2022. Check again if the commune or district was renamed or joined between 2022 and June 2025.') }}</p></div>
  </div>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
h4{margin:18px 0 10px;font-size:16px}.row{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}.row :deep(label){font-size:14px;font-weight:400;color:var(--muted-ink);margin-bottom:5px}.row :deep(input){padding:9px 34px 9px 10px;font-size:15px}.row :deep(li){padding:7px 10px;font-size:15px}
.choose,.qcvn{margin:12px 0;padding:12px 14px;border-radius:8px;background:var(--soft-bg);font-size:15px}.choose p,.qcvn p{margin:0 0 8px}.open{color:#7a3414}.qcvn .line{margin:10px 0}.qcvn .hint{margin:0}
</style>
