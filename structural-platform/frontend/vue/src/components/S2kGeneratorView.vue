<script setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { demoMode, request } from '../api'
import { steels } from '../../../../materials/library.mjs'
import { checkModel } from '../../../../s2k/writer.mjs'
import { basisKey, fromPayload, readLocal, regenerate, startMaterials, toPayload, writeLocal } from '../s2k/model.js'
import S2kPatterns from './S2kPatterns.vue'
import S2kCombos from './S2kCombos.vue'
import S2kMaterials from './S2kMaterials.vue'
import S2kSections from './S2kSections.vue'
import S2kExport from './S2kExport.vue'

/** s2k generator: load patterns, combinations, materials and sections of a new SAP2000 model, written as an .s2k text file. */
const props = defineProps({ locale: { type: String, required: true }, user: { type: Object, required: true } })
const m = (vi, en) => (props.locale === 'vi' ? vi : en)
const start = readLocal(props.user.id); if (start.first) start.model.materials = startMaterials(steels)
const model = shallowRef(start.model); const tab = ref('patterns'); const message = ref(''); const problem = ref(''); const busy = ref(false); const file = ref(null)
const TABS = [['patterns', 'Load pattern', 'Load patterns'], ['combos', 'Tổ hợp', 'Combinations'], ['materials', 'Vật liệu', 'Materials'], ['sections', 'Tiết diện', 'Sections'], ['export', 'Xuất .s2k', 'Export .s2k']]
const count = key => ({ patterns: model.value.patterns.length, combos: model.value.combos.length, materials: model.value.materials.length, sections: model.value.sections.length })[key]
const problems = computed(() => checkModel(model.value))
const stale = computed(() => model.value.combos.some(c => c.auto) && model.value.made !== basisKey(model.value))
const result = shallowRef(null)

let timer = 0
const store = () => { clearTimeout(timer); timer = 0; if (!writeLocal(props.user.id, model.value)) problem.value = m('Bộ nhớ trình duyệt đã đầy, thay đổi mới chưa được giữ. Hãy lưu ra tệp.', 'The browser storage is full and the latest change is not kept. Save to a file.') }
function update(next) { model.value = next; message.value = ''; problem.value = ''; clearTimeout(timer); timer = setTimeout(store, 400) }
const leave = () => { if (timer) store() }
window.addEventListener('pagehide', leave)
onBeforeUnmount(() => { window.removeEventListener('pagehide', leave); leave() })
watch(tab, () => { message.value = '' })

function make() {
  const r = regenerate(model.value); result.value = r.result
  if (!r.result.problems.length && !r.result.truncated) { update(r.model); message.value = m(`Đã tạo ${r.result.combos.length} tổ hợp.`, `${r.result.combos.length} combinations made.`) } else tab.value = 'combos'
}
const WHY = { PATTERNS: ['danh sách load pattern không hợp lệ', 'the load patterns are not valid'], COMBOS: ['thiếu danh sách tổ hợp', 'the combinations are missing'], NAMES: ['có load pattern trùng tên', 'two load patterns have the same name'], TERMS: ['tổ hợp có load pattern hoặc hệ số không hợp lệ', 'a combination has an unknown pattern or an invalid factor'] }
const why = error => (WHY[error?.message] ? m(...WHY[error.message]) : error instanceof SyntaxError ? m('tệp không phải JSON', 'the file is not JSON') : error?.message ?? '')
function open(payload, text) { const next = fromPayload(payload); if (!next.materials.length && payload.materials === undefined) next.materials = startMaterials(steels); update(next); result.value = null; message.value = text }
async function readFile(event) {
  const f = event.target.files?.[0]; event.target.value = ''; if (!f) return
  try { const payload = JSON.parse(await f.text()); if (!window.confirm(m('Thay toàn bộ dữ liệu đang mở bằng dữ liệu trong tệp?', 'Replace everything on this page with the file?'))) return; open(payload, m(`Đã mở ${f.name}.`, `${f.name} opened.`)) } catch (error) { problem.value = m(`Không mở được tệp: ${why(error)}.`, `The file could not be opened: ${why(error)}.`) }
}
function saveFile() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(toPayload(model.value), null, 1)], { type: 'application/json' })); a.download = `${model.value.output.fileName.trim() || 'GeekCalculus'}-s2k-generator.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }
async function server(work) { if (busy.value) return; busy.value = true; problem.value = ''; message.value = ''; try { await work() } catch (error) { problem.value = `${m('Không thực hiện được', 'This did not work')}: ${why(error)}` } finally { busy.value = false } }
const saveServer = () => server(async () => { await request('/api/v1/combo-generator/workspace', { method: 'PUT', body: JSON.stringify({ payload: toPayload(model.value) }) }); message.value = m('Đã lưu vào tài khoản.', 'Saved to the account.') })
const loadServer = () => server(async () => {
  const { data } = await request('/api/v1/combo-generator/workspace'); if (!data) { message.value = m('Tài khoản chưa có dữ liệu đã lưu.', 'Nothing is saved in the account yet.'); return }
  if (window.confirm(m('Thay toàn bộ dữ liệu đang mở bằng bản đã lưu trong tài khoản?', 'Replace everything on this page with the copy in the account?'))) open(data, m('Đã mở bản lưu trong tài khoản.', 'The copy in the account is open.'))
})
const oldPage = `${import.meta.env.BASE_URL}combo-generator-v5.html?scope=${encodeURIComponent(props.user.id)}`
</script>

<template>
  <section class="s2k" data-s2k>
    <div class="bar">
      <p class="hint">{{ m('Khai báo một lần rồi mở bằng SAP2000 như một model mới. Trang tự giữ dữ liệu trong trình duyệt này.', 'Define once, then open it in SAP2000 as a new model. The page keeps its data in this browser.') }}</p>
      <div class="choices">
        <template v-if="!demoMode"><button type="button" :disabled="busy" data-s2k-save @click="saveServer">{{ m('Lưu vào tài khoản', 'Save to account') }}</button><button type="button" :disabled="busy" data-s2k-load @click="loadServer">{{ m('Mở từ tài khoản', 'Open from account') }}</button></template>
        <button type="button" data-s2k-file @click="saveFile">{{ m('Lưu ra tệp', 'Save to file') }}</button><button type="button" @click="file.click()">{{ m('Mở tệp', 'Open file') }}</button><input ref="file" type="file" accept=".json,application/json" hidden @change="readFile">
      </div>
    </div>
    <nav class="choices tabs" :aria-label="m('Các phần của s2k generator', 'Parts of the s2k generator')"><button v-for="[key, vi, en] in TABS" :key="key" type="button" :class="{ active: tab === key }" :aria-current="tab === key ? 'page' : undefined" :data-s2k-tab="key" @click="tab = key">{{ m(vi, en) }}<span v-if="count(key) !== undefined" class="count">{{ count(key) }}</span><span v-if="key === 'export' && problems.length" class="count bad">{{ problems.length }}</span></button></nav>
    <p v-if="problem" class="alert" role="alert">{{ problem }}</p><p v-if="message" class="note" role="status">{{ message }}</p>
    <p v-if="stale" class="alert" data-s2k-stale>{{ m('Load pattern hoặc lựa chọn tổ hợp đã đổi sau lần tạo gần nhất.', 'The load patterns or the choices changed after the combinations were made.') }} <button type="button" data-s2k-remake @click="make">{{ m('Tạo lại tổ hợp', 'Make them again') }}</button></p>
    <S2kPatterns v-if="tab === 'patterns'" :locale="locale" :model="model" @update="update" />
    <S2kCombos v-else-if="tab === 'combos'" :locale="locale" :model="model" :result="result" @update="update" @make="make" />
    <S2kMaterials v-else-if="tab === 'materials'" :locale="locale" :model="model" @update="update" />
    <S2kSections v-else-if="tab === 'sections'" :locale="locale" :model="model" @update="update" />
    <S2kExport v-else :locale="locale" :model="model" :problems="problems" :stale="stale" @update="update" @go="tab = $event" />
    <p class="hint"><a :href="oldPage" target="_blank" rel="noopener">{{ m('Mở bảng Combo generator cũ', 'Open the earlier Combo generator') }}</a></p>
  </section>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.s2k{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;margin-top:16px;color:#23395d}.s2k>p{margin:0}
.bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px}.bar .hint{margin:0;flex:1 1 320px}
.tabs{border-bottom:1px solid var(--surface-border);padding-bottom:12px}.count{margin-left:8px;padding:1px 7px;border-radius:9px;background:#e4edf6;color:#23395d;font-size:13px;font-variant-numeric:tabular-nums}.count.bad{background:#f8dcd9;color:#8f1d16}
.note{padding:10px 14px;border-radius:7px;background:#e4edf6;font-size:15px}.alert button{margin-left:6px;padding:4px 10px}
</style>
