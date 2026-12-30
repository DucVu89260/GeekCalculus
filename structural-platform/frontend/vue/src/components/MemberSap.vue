<script setup>
import { computed, ref, shallowRef, watch, onMounted, onBeforeUnmount } from 'vue'
import {
  acceptsPanelMessage,
  memberReview,
  memberInput,
  sapRowMethod,
  sapStationTag,
  sapSeriesKey,
  canUse,
  axes,
  sapOrderedPair,
} from './memberSap'
const props = defineProps({ profile: String, locale: String, method: String })
const emit = defineEmits(['apply', 'manual'])
const tr = (en, vi) => (props.locale === 'vi' ? vi : en)
const dialog = ref(),
  panel = ref(),
  url = ref(''),
  error = ref(''),
  ready = ref(false)
const messages = {
  'SAP2000 · Model / PID / Frame mismatch.': 'SAP2000 · Không khớp mô hình / PID / thanh.',
  'SAP2000 · Invalid station / duplicate record': 'SAP2000 · Mặt cắt không hợp lệ hoặc bản ghi bị trùng',
  'SAP2000 · No matching Frame': 'SAP2000 · Không có thanh phù hợp',
  'SAP2000 · Invalid record / section / method': 'SAP2000 · Bản ghi / tiết diện / phương pháp không hợp lệ',
  'SAP2000 · Combination / design method mismatch': 'SAP2000 · Tổ hợp không khớp phương pháp thiết kế',
  'tf ≠ tw · Uniform thickness required': 'tf ≠ tw · Yêu cầu chiều dày đều',
}
const message = (text) => {
  const key = Object.keys(messages).find((k) => text.startsWith(k))
  return props.locale === 'vi' && key ? messages[key] + text.slice(key.length) : text
}
const review = shallowRef(),
  index = ref(0),
  confirmed = ref(false)
const base = new URL('sap2000-api/26.2.0/', new URL(import.meta.env.BASE_URL, location.href))
let nonce = ''
function launch() {
  error.value = ''
  ready.value = false
  nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join(
    '',
  )
  url.value = new URL('index.html?lang=' + props.locale + '&ih_session=' + nonce, base).href
  dialog.value.showModal()
}
function close() {
  nonce = ''
  url.value = ''
  dialog.value.close()
}
async function receive(event) {
  const valid = () => acceptsPanelMessage(event, panel.value, nonce, dialog.value?.open, location.origin)
  if (!valid()) return
  ready.value = true
  if (event.data.type === 'gc-ih-v2-ready') return
  try {
    const { prepareDesignJob } = await import(/* @vite-ignore */ new URL('design_handoff.mjs', base).href)
    if (!valid()) return
    const data = memberReview(event.data, props.profile, prepareDesignJob)
    review.value = data
    index.value = Math.max(0, data.rows.findIndex(canUse))
    error.value = ''
    close()
  } catch (e) {
    if (valid()) error.value = e.message
  }
}
onMounted(() => window.addEventListener('message', receive))
onBeforeUnmount(() => {
  nonce = ''
  window.removeEventListener('message', receive)
})
const row = computed(() => review.value?.rows[index.value])
const member = computed(() => review.value?.members.get(row.value?.frame))
const label = (r) =>
  [
    r.frame,
    r.output_case,
    sapStationTag(r.station_m, review.value.members.get(r.frame)),
    r.step_type,
    r.step_num,
    r.element,
    r.record_id,
    canUse(r) ? r.provenance.method : '×',
  ].join(' · ')
const draft = computed(() => {
  try {
    return memberInput(review.value, props.profile, index.value, props.method)
  } catch (e) {
    return { error: e.message }
  }
})
watch([review, index, () => props.method], () => (confirmed.value = false), { flush: 'sync' })
function apply() {
  if (confirmed.value && draft.value.values) emit('apply', draft.value)
}
const series = computed(() =>
  review.value.rows
    .filter(
      (r) =>
        canUse(r) && sapSeriesKey(r) === sapSeriesKey(row.value) && review.value.originals.has(r.record_id),
    )
    .sort((a, b) => a.station_m - b.station_m),
)
function plot(field) {
  const rows = series.value
  const limit = rows.reduce((a, r) => Math.max(a, Math.abs(r.forces[field])), 0) || 1
  const L = member.value.length.value || rows.at(-1)?.station_m || 1
  const x = (r) => 60 + (490 * r.station_m) / L,
    y = (r) => 86 - (60 * r.forces[field]) / limit
  const raw = (r) => review.value.originals.get(r?.record_id)
  return {
    field,
    L,
    limit,
    points: rows.map((r) => [x(r), y(r)]),
    cx: x(row.value),
    cy: y(row.value),
    d: rows
      .map((r, i) => (sapOrderedPair(raw(rows[i - 1]), raw(r)) ? 'L' : 'M') + x(r) + ' ' + y(r))
      .join(' '),
  }
}
const plots = computed(() => (row.value && canUse(row.value) ? [plot('M3'), plot('P')] : []))
function switchToManual() {
  review.value = null
  emit("manual")
}
</script>
<template>
  <div class="transfer">
    <button type="button" @click="launch">SAP2000 API · V2 ↗</button>
    <button
      type="button"
      @click="switchToManual"
    >
      {{ tr('Manual input', 'Nhập thủ công') }}
    </button>
    <dialog ref="dialog" @cancel.prevent="close">
      <div class="toolbar">
        <b>SAP2000 · {{ profile }} · {{ ready ? 'V2' : '…' }}</b>
        <a :href="'geekcalculus-sap2000://launch/26.2.0/?lang=' + locale + '&view=embedded'">{{
          tr('Launch connector', 'Mở kết nối')
        }}</a>
        <button @click="launch">{{ tr('Reload', 'Tải lại') }}</button>
        <button @click="close">{{ tr('Close', 'Đóng') }}</button>
      </div>
      <p v-if="error" role="alert">{{ message(error) }}</p>
      <iframe v-if="url" id="sap-v2-frame" ref="panel" title="SAP2000 API V2" :src="url" />
    </dialog>
    <template v-if="review">
      <p>
        {{ review.model }} · PID {{ review.pid }} · {{ tr('Excluded frames', 'Số thanh đã loại') }}
        {{ review.excluded }}
      </p>
      <label
        >{{ tr('Frame · Case/Combo · Station · Step · Element · Record', 'Thanh · Trường hợp/tổ hợp · Mặt cắt · Bước · Phần tử · Bản ghi') }}
        <select v-model="index">
          <option v-for="(r, i) in review.rows" :key="i" :value="i" :disabled="!canUse(r)">
            {{ label(r) }}
          </option>
        </select>
      </label>
      <p v-if="draft.error" role="alert">{{ message(draft.error) }}</p>
      <template v-else>
        <p>
          {{ tr('Preview only until applied', 'Dữ liệu xem trước, cần áp dụng để cập nhật đầu vào') }} ·
          {{ method }}
        </p>
        <p v-if="sapRowMethod(review, row) === 'UNCONFIRMED'" role="alert">
          {{
            tr(
              'This combination is not confirmed as LRFD or ASD',
              'Chưa xác nhận tổ hợp này là LRFD hay ASD',
            )
          }}
        </p>
        <b>{{ member.section }} · {{ member.material_name }} · L = {{ member.length.value ?? '—' }} m</b>
        <p>
          {{ tr('Unbraced length ratio', 'Tỷ số chiều dài không giằng') }} ·
          {{
            Object.entries(member.unbraced_lengths)
              .map(([k, v]) => k + ' = ' + (v.sap_status === 'provided' ? v.sap_ratio : '—'))
              .join(' · ')
          }}
        </p>
        <p>
          {{
            Object.entries(draft.values)
              .map(([k, v]) => k + ' = ' + (v === '' ? '—' : v))
              .join(' · ')
          }}
          (mm, MPa, kN, kN·m)
        </p>
        <p v-if="row.provenance.method === 'linear'">
          ≈ {{ tr('Interpolated', 'Nội suy') }} · {{ row.provenance.source_record_ids.join(' → ') }}
        </p>
        <div class="plots">
          <svg v-for="g in plots" :key="g.field" viewBox="0 0 590 190" role="img" :aria-label="g.field">
            <text x="60" y="15">{{ g.field === 'M3' ? 'M33 (kN·m)' : 'P (kN)' }}</text>
            <path stroke="#92a6b5" d="M60 22V150 M60 86H550" />
            <text x="54" text-anchor="end" y="32">{{ +g.limit.toPrecision(3) }}</text>
            <text x="54" text-anchor="end" y="150">{{ -g.limit.toPrecision(3) }}</text>
            <text v-for="n in [0, 1, 2, 3, 4]" :key="n" :x="60 + n * 122.5" y="167" text-anchor="middle">
              {{ ((g.L * n) / 4).toFixed(3) }}
            </text>
            <text x="290" y="184">x (m)</text>
            <path :d="g.d" fill="none" stroke="#147587" stroke-width="2" />
            <circle v-for="([x, y], i) in g.points" :key="i" :cx="x" :cy="y" r="3" fill="#147587">
              <title>{{ label(series[i]) }} · {{ series[i].forces[g.field] }}</title>
            </circle>
            <circle :cx="g.cx" :cy="g.cy" r="5" fill="#c44c12" />
          </svg>
        </div>
        <label
          ><input v-model="confirmed" type="checkbox" />
          {{
            tr(
              'Confirm this combination, local axes, signs, section, material and lengths',
              'Xác nhận tổ hợp, trục, dấu, tiết diện, vật liệu và chiều dài',
            )
          }}
          · {{ method }} ·
          {{
            Object.entries(axes)
              .map(([k, v]) => k + '=' + v)
              .join(', ')
          }}
          · DAM K=1</label
        >
        <p>
          {{
            tr(
              'Check nominal thickness, fabrication and restraints. Fill missing fields after applying.',
              'Kiểm tra chiều dày danh nghĩa, chế tạo và giằng. Bổ sung ô thiếu sau khi áp dụng.',
            )
          }}
        </p>
        <button class="apply" :disabled="!confirmed" @click="apply">
          {{ tr('Apply selected station', 'Áp dụng mặt cắt đã chọn') }}
        </button>
      </template>
    </template>
  </div>
</template>
<style scoped>
.transfer {
  padding: 14px;
  background: #eff6fa;
  overflow-wrap: anywhere;
  margin-bottom: 16px;
}
button,
select {
  background: white;
  color: #164667;
  border: 1px solid #acc4d3;
  padding: 9px;
  border-radius: 6px;
  cursor: pointer;
  margin: 3px;
}
select {
  display: block;
  width: 99%;
}
.apply {
  background: #126773;
  color: white;
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
dialog {
  width: 94vw;
  height: 90vh;
  border: 0;
  border-radius: 12px;
  padding: 12px;
}
dialog::backdrop {
  background: #132b44a6;
}
.toolbar,
.plots {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
iframe {
  width: 100%;
  height: calc(100% - 60px);
  border: 0;
}
svg {
  flex: 1 1 340px;
  min-width: 0;
  background: white;
  font: 13px system-ui;
  fill: #22435b;
}
[role='alert'] {
  color: #993514;
}
</style>
