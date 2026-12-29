<script setup>
import { computed, ref, watch } from 'vue'
import data from '../../../../standards/qcvn02-2022-locations.json'

const props = defineProps({ locale: { type: String, default: 'vi' }, basisId: { type: String, required: true }, enteredMps: { type: Number, default: NaN } })
const emit = defineEmits(['pick'])
const t = (vi, en) => props.locale === 'en' ? en : vi
const provinceId = ref(''), windId = ref('')
const rows = computed(() => data.wind.filter(row => row.province_id === provinceId.value))
const row = computed(() => rows.value.find(item => item.id === windId.value))
const speed = computed(() => row.value?.[props.basisId === 'qcvn02-v10m50' ? 'v10min_50_m_s' : 'v3s_50_m_s'])
watch(provinceId, () => { windId.value = rows.value.length === 1 ? rows.value[0].id : '' })
watch([speed, windId], ([value]) => { if (Number.isFinite(value)) emit('pick', value) })
</script>

<template>
  <div class="picker">
    <label><span>{{ t('Tỉnh / thành phố (tên năm 2022)', 'Province / city (2022 names)') }}</span>
      <select v-model="provinceId" name="province"><option value="">{{ t('Chọn để lấy vận tốc theo Bảng 5.1', 'Choose to use the Table 5.1 speed') }}</option><option v-for="item in data.provinces" :key="item.id" :value="item.id">{{ item.name }}</option></select></label>
    <label v-if="provinceId"><span>{{ t('Khu vực', 'Area') }}</span>
      <select v-model="windId" name="wind-area"><option value="">{{ t('Chọn khu vực', 'Choose an area') }}</option><option v-for="item in rows" :key="item.id" :value="item.id">{{ item.location }}</option></select></label>
    <p v-if="row" data-result="location">{{ row.location }}<br />{{ t('Vùng gió', 'Wind zone') }} {{ row.zone }} · {{ speed }} m/s · {{ t('Bảng 5.1, trang', 'Table 5.1, p.') }} {{ row.source.printed_page }} (PDF {{ row.source.pdf_page }})<template v-if="Math.abs(enteredMps - speed) > 1e-6"><br /><strong>{{ t('Vận tốc đang nhập khác giá trị trong bảng.', 'The entered speed differs from the table value.') }}</strong></template></p>
    <p v-else-if="provinceId"><strong>{{ t('Chưa chọn khu vực: vận tốc đang nhập chưa lấy theo tỉnh này.', 'No area chosen: the entered speed is not from this province.') }}</strong></p>
  </div>
</template>

<style scoped>
.picker{display:grid;gap:12px;margin:14px 0 0}label{display:flex;flex-direction:column;gap:7px;font-size:13px;font-weight:650;color:#526b84;min-width:0}
select{border:1px solid #bdccdd;border-radius:7px;background:#fff;color:#24415d;padding:10px;font:inherit;width:100%;box-sizing:border-box;text-overflow:ellipsis}p{margin:0;font-size:13px;line-height:1.6;color:#526b84;overflow-wrap:anywhere}
</style>
