<script setup>
import { computed, ref } from 'vue'
import { METHODS } from '../../../../s2k/combos.mjs'
import { STEEL_CODES, writeS2k } from '../../../../s2k/writer.mjs'

const props = defineProps({ locale: { type: String, required: true }, model: { type: Object, required: true }, problems: { type: Array, required: true }, stale: { type: Boolean, default: false } })
const emit = defineEmits(['update', 'go'])
const m = (vi, en) => (props.locale === 'vi' ? vi : en); const say = pair => pair[props.locale === 'vi' ? 0 : 1]
const output = computed(() => props.model.output); const set = values => emit('update', { ...props.model, output: { ...output.value, ...values } })
const WHERE = { pattern: ['Load pattern', 'Load pattern'], combo: ['Tổ hợp', 'Combination'], material: ['Vật liệu', 'Material'], section: ['Tiết diện', 'Section'] }; const TAB = { pattern: 'patterns', combo: 'combos', material: 'materials', section: 'sections' }
const WHY = { NAME: ['tên không hợp lệ', 'the name is not valid'], name: ['tên không hợp lệ', 'the name is not valid'], DUPLICATE: ['trùng tên', 'the name is used twice'], TYPE: ['loại không hợp lệ', 'the type is not valid'], WEIGHT: ['hệ số trọng lượng bản thân không hợp lệ', 'the self weight multiplier is not valid'], EMPTY: ['trống', 'is empty'], TERM: ['dùng load pattern không còn', 'uses a load pattern that is gone'], FACTOR: ['hệ số không hợp lệ', 'a factor is not valid'], CLASH: ['trùng tên với load pattern', 'has the name of a load pattern'], material: ['chưa chọn vật liệu', 'has no material'] }
const text = p => `${say(WHERE[p.where])} ${p.name}: ${WHY[p.code] ? say(WHY[p.code]) : m(`giá trị ${p.code} không hợp lệ`, `the value ${p.code} is not valid`)}`
const empty = computed(() => [['materials', 'vật liệu', 'materials'], ['sections', 'tiết diện', 'sections'], ['combos', 'tổ hợp', 'combinations']].filter(([k]) => !props.model[k].length))
const version = computed(() => /^\d+(\.\d+){0,2}$/.test(output.value.version)); const ready = computed(() => !props.problems.length && version.value)
const write = () => writeS2k(props.model, { version: output.value.version, edition: props.model.settings.edition, design: output.value.design, envelope: output.value.envelope })
const preview = ref(false); const content = computed(() => (preview.value && ready.value ? write() : '')); const LINES = 200; const head = computed(() => content.value.split('\r\n').slice(0, LINES).join('\n'))
const fileName = computed(() => `${(output.value.fileName || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim() || 'GeekCalculus'}.s2k`)
function download() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([write()], { type: 'text/plain' })); a.download = fileName.value; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }
const counts = computed(() => [[m('Load pattern', 'Load patterns'), props.model.patterns.length], [m('Tổ hợp', 'Combinations'), props.model.combos.length], [m('Vật liệu', 'Materials'), props.model.materials.length], [m('Tiết diện', 'Sections'), props.model.sections.length]])
</script>

<template>
  <section class="panel">
    <h3>{{ m('Xuất tệp .s2k', 'Export the .s2k file') }}</h3>
    <dl class="counts"><div v-for="[name, n] in counts" :key="name"><dt>{{ name }}</dt><dd>{{ n.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US') }}</dd></div></dl>
    <div class="fields"><label>{{ m('Tên tệp', 'File name') }}<input :value="output.fileName" data-output="fileName" @change="set({ fileName: $event.target.value })"></label>
      <label>{{ m('Phiên bản SAP2000', 'SAP2000 version') }}<input :value="output.version" :aria-invalid="!version" data-output="version" @change="set({ version: $event.target.value.trim() })"></label>
      <label>{{ m('Tổ hợp dùng cho thiết kế thép', 'Combinations for steel design') }}<select :value="output.design" data-output="design" @change="set({ design: $event.target.value })"><option v-for="k in METHODS" :key="k" :value="k">{{ k }}</option><option value="">{{ m('Không gán', 'None') }}</option></select></label></div>
    <label class="check"><input type="checkbox" :checked="output.envelope" data-output="envelope" @change="set({ envelope: $event.target.checked })">{{ m('Thêm tổ hợp bao ENV-LRFD, ENV-ASD', 'Add the envelopes ENV-LRFD and ENV-ASD') }}</label>
    <p v-if="!version" class="alert">{{ m('Phiên bản ghi dạng 26.2.0.', 'Write the version as 26.2.0.') }}</p>
    <p v-if="empty.length" class="alert">{{ m(`Chưa có ${empty.map(e => e[1]).join(', ')}. Tệp vẫn xuất được nhưng thiếu phần này.`, `There are no ${empty.map(e => e[2]).join(', ')}. The file can be written, without that part.`) }}</p>
    <div v-if="problems.length" class="alert" data-s2k-problems><b>{{ m(`${problems.length} điểm cần sửa trước khi xuất`, `${problems.length} points to fix before the export`) }}</b><ul><li v-for="(p, i) in problems.slice(0, 20)" :key="i"><button type="button" class="link" @click="emit('go', TAB[p.where])">{{ text(p) }}</button></li></ul></div>
    <div class="line"><button type="button" class="primary" :disabled="!ready" data-s2k-download @click="download">{{ m('Tải', 'Download') }} {{ fileName }}</button><button type="button" :disabled="!ready" :aria-expanded="preview" data-s2k-preview @click="preview = !preview">{{ preview ? m('Ẩn nội dung', 'Hide the content') : m('Xem nội dung', 'Show the content') }}</button></div>
    <pre v-if="content" data-s2k-content>{{ head }}<template v-if="content.split('\r\n').length > LINES">{{ `\n… ${m('chỉ hiện', 'only the first')} ${LINES} ${m('dòng đầu', 'lines are shown')}` }}</template></pre>
  </section>
  <section class="panel">
    <h3>{{ m('Mở trong SAP2000', 'Open it in SAP2000') }}</h3>
    <ol class="hint steps"><li>{{ m('File > Import > SAP2000 .s2k Text File, chọn New Model rồi chọn tệp.', 'File > Import > SAP2000 .s2k Text File, choose New Model, then the file.') }}</li><li>{{ m('Xem thông báo nhập: số lỗi phải bằng 0.', 'Read the import log: it must show no errors.') }}</li><li>{{ m('Lưu model thành .sdb, sau đó vẽ hình và gán tải.', 'Save the model as .sdb, then draw it and assign the loads.') }}</li><li>{{ output.design ? m(`Tiêu chuẩn thép đặt sẵn là ${STEEL_CODES[model.settings.edition]}, ${output.design}. Các thông số còn lại (loại khung, SDC, SDS, R…) là mặc định của SAP2000, cần xem lại trong View/Revise Preferences.`, `The steel code is set to ${STEEL_CODES[model.settings.edition]}, ${output.design}. The other settings (frame type, SDC, SDS, R…) are SAP2000 defaults; review them in View/Revise Preferences.`) : m(`Tiêu chuẩn thép đặt sẵn là ${STEEL_CODES[model.settings.edition]}. SAP2000 mặc định LRFD, đổi sang ASD trong View/Revise Preferences nếu bạn chọn tổ hợp ASD.`, `The steel code is set to ${STEEL_CODES[model.settings.edition]}. SAP2000 starts with LRFD; switch to ASD in View/Revise Preferences if you choose ASD combinations.`) }}</li><li>{{ m('Trước khi chạy thiết kế thép: vào Design > Steel Frame Design > Select Design Combos, tắt Automatically Generate Code-Based Design Load Combinations. Nếu không, SAP2000 thêm các tổ hợp DSTL của nó.', 'Before the steel design: in Design > Steel Frame Design > Select Design Combos, turn off Automatically Generate Code-Based Design Load Combinations. Otherwise SAP2000 adds its own DSTL combinations.') }}</li></ol>
    <p class="hint">{{ m('Tệp dành cho model mới. Không nhập đè lên model đang làm.', 'The file is for a new model. Do not import it over a model in use.') }}</p>
  </section>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.counts{display:flex;flex-wrap:wrap;gap:8px 32px;margin:0 0 6px}.counts dt{font-size:14px;color:var(--muted-ink)}.counts dd{margin:0;font-size:22px;font-weight:600;font-variant-numeric:tabular-nums}.steps{padding-left:20px}
pre{max-height:420px;overflow:auto;padding:14px;border:1px solid var(--surface-border);border-radius:7px;background:var(--field-bg);font:13px/1.55 ui-monospace,Consolas,monospace}.link{padding:2px 0;border:0;background:none;color:inherit;text-align:left;text-decoration:underline}.alert ul{margin:6px 0 0;padding-left:18px}input[aria-invalid=true]{border-color:#b3261e}
</style>
