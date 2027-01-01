<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import HssDesign from './HssDesign.vue'
import RichText from './RichText.vue'
import { CONNECTIONS } from '../sap/fit.js'
import { FAMILIES, lengthSourceText, positionMarks } from '../sap/design.js'
import { kindText } from '../sap/joints.js'
import { CHECKS, MARKS, SAP_RATIO, reasonText } from '../sap/words.js'
import { contextOf, copyLink, endOf, forcesAt, itemOf, judgeEnd, openLink, setLink, showReport, state } from '../sap/workspace.js'
import { moduleHref } from '../modules.js'

/** Everything about one calculated member: governing case, combinations, forces, lengths and the connections at both ends. */
const props = defineProps({ frame: { type: String, required: true }, locale: { type: String, required: true }, user: { type: Object, required: true }, /** a new number opens the report */ report: { type: Number, default: 0 } })
const vi = computed(() => props.locale === 'vi'); const m = (a, b) => (vi.value ? a : b); const say = v => (Array.isArray(v) ? v[vi.value ? 0 : 1] : v ?? '')
const n = (v, k = 2) => (Number.isFinite(v) ? v.toLocaleString(vi.value ? 'vi-VN' : 'en-US', { maximumFractionDigits: k, minimumFractionDigits: k }) : '—')
const result = computed(() => state.results[props.frame]); const item = computed(() => (result.value, itemOf(props.frame)))
const combo = ref(''); const shown = computed(() => combo.value || result.value.governing?.row.output_case || result.value.combos[0]?.name || '')
const rows = computed(() => {
  const i = item.value; if (!i || !shown.value) return []
  const base = end => contextOf(i, end).kinds[0].kind === 'base'
  const marks = positionMarks({ ...state.positions[i.role], start: true, offsetI: true, middle: true, offsetJ: true, end: true }, i.length_m, i.ends.faces, { I: base('I'), J: base('J') })
  return forcesAt(props.frame, marks, shown.value)
})
const cb = computed(() => result.value.governing?.cb); const sameCombo = computed(() => result.value.combos.find(c => c.name === result.value.sap?.combo))
const own = key => state.own[props.frame]?.[key] ?? ''
function setOwn(key, value) { const next = { ...state.own[props.frame], [key]: value === '' ? '' : Number(value) }; for (const k of Object.keys(next)) if (next[k] === '') delete next[k]; state.own = { ...state.own, [props.frame]: next } }
const refused = ref({})
const choices = computed(() => Object.fromEntries(['I', 'J'].map(end => { void state.runKey; const list = CONNECTIONS.map(c => ({ ...c, fit: judgeEnd(c.id, props.frame, end) })); return [end, { fits: list.filter(c => c.fit.ok), rest: list.filter(c => !c.fit.ok) }] })))
const link = end => state.links[`${props.frame}:${end}`]
function choose(end, event) { const id = event.target.value; const why = setLink(props.frame, end, id); refused.value = { ...refused.value, [end]: why }; event.target.value = link(end)?.id ?? '' }
const context = end => contextOf(item.value, end); const data = end => (void state.runKey, endOf(props.frame, end))
const meets = end => context(end).neighbours.map(o => `${o.frame} (${o.section})`).join(', ')
function visit(end) { const route = openLink(`${props.frame}:${end}`, props.user); window.location.hash = new URL(moduleHref(route), window.location.href).hash }
const verdict = r => (r.status !== 'COMPUTED' ? ['Thiếu số liệu', 'Input missing'] : { PASS: ['Đạt', 'OK'], FAIL: ['Không đạt, cần chỉnh trong module', 'Not OK, adjust it in the calculator'], REVIEW: ['Còn mục cần kiểm tra riêng', 'Some items need a separate check'] }[r.verdict])
const tone = r => (r.status === 'COMPUTED' ? r.verdict.toLowerCase() : 'review')
const sheet = ref(false); const reportError = ref('')
watch(() => props.report, value => { if (value) report() }); onMounted(() => { if (props.report) report() })
async function report() { reportError.value = ''; if (result.value.detail.kind === 'other') { sheet.value = true; return } try { await showReport(props.frame, props.locale) } catch (error) { reportError.value = error.message } }
</script>

<template>
  <div v-if="item" class="detail" :data-member-detail="frame">
    <p v-if="result.reason" class="alert">{{ reasonText(say(result.reason), vi) }}</p>
    <template v-if="result.governing">
      <div class="top"><p><strong>{{ m('Trường hợp nguy hiểm nhất', 'Most dangerous case') }}:</strong> {{ [result.governing.row.output_case, result.governing.row.step_type].filter(Boolean).join(' ') }}, x = {{ n(result.governing.row.station_m) }} m.
        {{ say(CHECKS[result.governing.check]) || result.governing.check }}<template v-if="result.governing.clause"> ({{ result.governing.clause }})</template>, D/C = <strong>{{ n(result.governing.ratio, 3) }}</strong>.</p>
        <button type="button" data-action="report" @click="report">{{ result.detail.kind === 'i' ? m('Thuyết minh trường hợp này', 'Report of this case') : m('Mở module tính, thuyết minh', 'Open the calculator, report') }}</button></div>
      <p v-if="reportError" class="alert" role="alert">{{ reportError }}</p>
    </template>
    <p v-if="result.sap" class="compare" data-sap-compare><strong>{{ m('SAP2000 Steel Design', 'SAP2000 Steel Design') }}:</strong> D/C = <strong>{{ n(result.sap.ratio, 3) }}</strong>, {{ result.sap.combo }}<template v-if="Number.isFinite(result.sap.station)">, x = {{ n(result.sap.station) }} m</template><template v-if="SAP_RATIO[result.sap.type]">, {{ say(SAP_RATIO[result.sap.type]) }}</template><template v-if="result.sap.code">, {{ result.sap.code }}</template>.
      <template v-if="sameCombo">{{ m('Web, cùng tổ hợp', 'Here, same combination') }}: {{ n(sameCombo.ratio, 3) }}, x = {{ n(sameCombo.station) }} m.</template><template v-else>{{ m('Tổ hợp này chưa được chọn trên web.', 'This combination is not picked here.') }}</template> <template v-if="result.sap.message">{{ result.sap.message }}</template></p>
    <p v-else class="hint">{{ m('SAP2000 chưa có kết quả Steel Design cho thanh này nên chưa đối chiếu được.', 'SAP2000 has no Steel Design result for this frame, so there is nothing to compare with.') }}</p>
    <ul v-if="result.blockedReasons.length || result.reference || result.notes.length" class="alert" data-notes>
      <li v-for="t in result.notes" :key="t[0]">{{ say(t) }}.</li>
      <li v-if="result.reference">{{ m('Cấu kiện vát: kiểm tra theo tiết diện tại từng station, chưa kiểm tra ổn định của cả thanh vát.', 'Tapered member: checked with the section at each station; stability of the tapered member as a whole is not verified.') }}</li>
      <li v-for="r in result.blockedReasons" :key="r.text">{{ reasonText(r.text, vi) }} ({{ r.count }} {{ m('dòng nội lực', 'force rows') }})</li></ul>

    <div class="pair">
      <section v-if="result.combos.length"><h4>{{ m('D/C theo tổ hợp', 'D/C by combination') }}</h4><div class="scroll"><table><thead><tr><th>{{ m('Tổ hợp', 'Combination') }}</th><th>D/C</th><th>{{ m('Kiểm tra', 'Check') }}</th><th>x (m)</th></tr></thead>
        <tbody><tr v-for="c in result.combos" :key="c.name" :class="{ picked: c.name === shown, bad: c.ratio > 1 }"><td><button type="button" class="link" @click="combo = c.name">{{ c.name }}</button></td><td class="num">{{ n(c.ratio, 3) }}</td><td>{{ say(CHECKS[c.check]) || c.check || '—' }}</td><td class="num">{{ n(c.station) }}</td></tr></tbody></table></div></section>
      <section><h4>{{ m('Nội lực', 'Forces') }} · {{ shown }} (kN, kN·m)</h4><div class="scroll"><table class="forces"><thead><tr><th>{{ m('Vị trí', 'Position') }}</th><th>x (m)</th><th v-for="k in ['P', 'V2', 'V3', 'T', 'M2', 'M3']" :key="k">{{ k }}</th></tr></thead>
        <tbody><tr v-for="(r, i) in rows" :key="i"><td>{{ say(MARKS[r.mark]) }}<small v-if="r.provenance?.method === 'linear'">{{ m('nội suy', 'interpolated') }}</small></td><td class="num">{{ n(r.station_m) }}</td><td v-for="k in ['P', 'V2', 'V3', 'T', 'M2', 'M3']" :key="k" class="num">{{ n(r.forces[k]) }}</td></tr></tbody></table></div></section>
    </div>

    <h4>{{ m('Chiều dài tính toán (m)', 'Design lengths (m)') }}</h4>
    <div class="fields"><label v-for="k in ['Lx', 'Ly', 'Lb', 'Lz']" :key="k">{{ k }}: {{ n(item.lengths[k].value) }} ({{ say(lengthSourceText[item.lengths[k].source]) }}<template v-if="item.lengths[k].ratio"> {{ n(item.lengths[k].ratio, 3) }} × {{ n(item.lengths[k].of, 3) }}</template>)<input :value="own(k)" type="number" min="0" step="any" :placeholder="m('nhập riêng', 'own value')" :data-own="k" @change="setOwn(k, $event.target.value)"></label></div>
    <p v-if="cb" class="hint" data-cb>K = 1. Cb = {{ n(cb.value, 3) }} {{ cb.basis === 'F11' ? m(`theo F1-1 từ biểu đồ M3 của tổ hợp, đoạn giằng x = ${n(cb.start)} đến ${n(cb.start + cb.lb)} m`, `by F1-1 from the M3 diagram of the combination, brace interval x = ${n(cb.start)} to ${n(cb.start + cb.lb)} m`) : m('(thiên về an toàn)', '(conservative)') }}<template v-if="cb.reason">: {{ reasonText(say(cb.reason), vi) }}</template>.</p>

    <div class="pair ends"><section v-for="end in ['I', 'J']" :key="end" :data-end="end"><h4>{{ m('Liên kết đầu', 'Connection at end') }} {{ end }} · {{ [...new Set(context(end).kinds.map(k => say(kindText[k.kind])))].join(', ') }}</h4>
      <p class="hint"><template v-if="meets(end)">{{ m('Nối với', 'Meets') }} {{ meets(end) }}. </template><template v-if="data(end)?.rows.length">{{ m('Lớn nhất tại', 'Largest at') }} x = {{ n(data(end).station) }} m: P {{ n(data(end).peak.P, 1) }}, V2 {{ n(data(end).peak.V2, 1) }} kN, M3 {{ n(data(end).peak.M3, 1) }} kN·m.</template></p>
      <label class="choice">{{ m('Module liên kết', 'Connection calculator') }}<select :value="link(end)?.id ?? ''" @change="choose(end, $event)"><option value="">{{ choices[end].fits.length ? m('Chọn module…', 'Choose a calculator…') : m('Chưa có module phù hợp', 'No suitable calculator') }}</option>
        <optgroup :label="m('Phù hợp', 'Suitable')"><option v-for="c in choices[end].fits" :key="c.id" :value="c.id">{{ say(c.title) }}</option></optgroup>
        <optgroup :label="m('Không phù hợp', 'Not suitable')"><option v-for="c in choices[end].rest" :key="c.id" :value="c.id">{{ say(c.title) }}</option></optgroup></select></label>
      <p v-if="refused[end]" class="alert" role="alert" data-refused>{{ m('Không thiết lập được', 'Not set up') }}: {{ say(refused[end]) }}.</p>
      <template v-if="link(end)"><p class="badge" :class="tone(link(end).result)">{{ say(verdict(link(end).result)) }}<template v-if="link(end).result.status === 'COMPUTED'"> · D/C {{ n(link(end).result.ratio, 3) }}</template></p>
        <p v-if="link(end).result.check" class="hint"><RichText :value="say(link(end).result.check)" /> ({{ link(end).result.clause }}, {{ link(end).result.case }})</p>
        <p v-if="link(end).result.missing?.length" class="hint">{{ m('Thiếu', 'Missing') }}: {{ link(end).result.missing.join(', ') }}</p>
        <ul class="hint"><li v-if="link(end).result.failedRules?.length">{{ m('Cấu tạo chưa đạt', 'Detailing not met') }}: <template v-for="(d, i) in link(end).result.failedRules" :key="i">{{ i ? '; ' : '' }}<RichText :value="say(d)" /></template></li>
          <li v-for="(t, i) in link(end).notes" :key="i">{{ say(t) }}.</li><li v-if="link(end).left.length">{{ m('Module không xét', 'Not covered by the calculator') }}: {{ link(end).left.join(', ') }}.</li><li v-if="link(end).moved !== null">{{ m('Nội lực lấy tại station gần nhất', 'Forces taken at the nearest station') }}, x = {{ n(link(end).moved) }} m.</li><li>{{ m('Kích thước bu lông, neo, bản và đường hàn là giá trị ban đầu do web đề xuất; mở module để chỉnh và in thuyết minh.', 'Bolt, anchor, plate and weld sizes are starting values proposed here; open the calculator to adjust them and print the report.') }}</li></ul>
        <div class="line"><button type="button" class="primary" data-action="open-link" @click="visit(end)">{{ m('Mở module', 'Open the calculator') }}</button><button type="button" data-action="copy-link" @click="copyLink(frame, end)">{{ m('Gán cho mọi thanh cùng tiết diện', 'Apply to all with this section') }}</button><button type="button" @click="setLink(frame, end, null)">{{ m('Gỡ', 'Remove') }}</button></div></template>
      <details><summary>{{ m('Vì sao các module khác không dùng được', 'Why the other calculators do not suit') }} ({{ choices[end].rest.length }})</summary><ul class="hint"><li v-for="c in choices[end].rest" :key="c.id"><b>{{ say(c.title) }}</b>: {{ say(c.fit.reason) }}</li></ul></details>
    </section></div>

    <Teleport to="body"><div v-if="sheet" class="sap-sheet" role="dialog" aria-modal="true" :aria-label="say(FAMILIES[item.shape.family].label)"><div class="bar"><strong>{{ m('Cấu kiện', 'Member') }} {{ frame }} · {{ result.governing.row.output_case }} · x = {{ n(result.governing.row.station_m) }} m</strong><button type="button" @click="sheet = false">{{ m('Đóng', 'Close') }}</button></div><HssDesign :profile="item.shape.family" :locale="locale" :initial="result.detail.input" /></div></Teleport>
  </div>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.detail{padding:6px 4px 14px;color:#23395d}.detail h4{margin:18px 0 8px;font-size:15px}.top{display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between;align-items:center}.top p{margin:6px 0;font-size:15px;line-height:1.6}
.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}.scroll{max-height:290px;overflow:auto;border:1px solid var(--surface-border);border-radius:7px}.scroll thead th{position:sticky;top:0;background:var(--navigation-bg)}
.num{text-align:right;font-variant-numeric:tabular-nums}.forces th:nth-child(n+2){text-align:right}td small{display:block;color:var(--muted-ink)}tr.picked td{background:#e4edf6}tr.bad .num:nth-child(2){color:#b3261e;font-weight:700}
.detail .link{padding:0;border:0!important;background:none;color:#23527c;text-decoration:underline;font-size:14px;text-align:left}.fields{margin:4px 0}
.ends{margin-top:16px}.ends section{padding:12px 14px;border:1px solid var(--surface-border);border-radius:8px;background:var(--field-bg)}.ends h4{margin-top:0}.choice{display:flex;flex-direction:column;gap:5px;font-size:14px;color:var(--muted-ink)}.choice select{padding:8px 10px;font-size:15px}
.badge{display:inline-block;margin:12px 0 0;padding:5px 12px;border-radius:7px;font-size:15px;font-weight:700}.badge.pass{background:#dcefe2;color:#1d5b34}.badge.fail{background:#f8dcd9;color:#8f1d16}.badge.review{background:#f6ead0;color:#6b4b07}
details{margin-top:10px;font-size:14px}summary{cursor:pointer;color:#355e86}ul.hint li{margin:3px 0}
.sap-sheet{position:fixed;inset:0;z-index:60;overflow:auto;padding:0 24px 30px;background:var(--workspace-bg)}.sap-sheet .bar{position:sticky;top:0;z-index:2;display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 0;background:var(--workspace-bg);color:#23395d}
@media(max-width:900px){.detail{position:sticky;left:8px;width:calc(100vw - 112px)}.pair{grid-template-columns:minmax(0,1fr)}}@media print{.sap-sheet .bar{display:none}.sap-sheet{position:static}}
</style>
