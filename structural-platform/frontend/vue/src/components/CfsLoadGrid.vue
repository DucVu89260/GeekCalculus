<script setup>
import { computed, nextTick, ref } from 'vue'
import { CASES, caseName, toggleCase } from '../cfs/beam-form.js'
import { COLUMNS, actsTowards, beamLength, blankLoad, cellOpen, cellValue, readCells, setCell, writeRows } from '../cfs/load-grid.js'

const props = defineProps({ locale: { type: String, required: true }, form: { type: Object, required: true } })
const m = (vi, en) => (props.locale === 'vi' ? vi : en)
const title = id => caseName(id, props.locale === 'vi')
const active = ref('D')
const loadsOf = id => props.form.loadItems.filter(l => l.case === id)
const used = computed(() => props.form.cases.includes(active.value))
/** The loads of the chosen pattern and one empty row, where typing adds a load. */
const rows = computed(() => [...loadsOf(active.value), null])
const length = computed(() => beamLength(props.form))
const message = ref('')
const table = ref(null)
const heads = computed(() => ({ type: m('Dạng tải', 'Type'), angle: m('Góc (°)', 'Angle (deg)'), x1: m('Từ (m)', 'Location start (m)'), x2: m('Đến (m)', 'Location end (m)'), w1: m('Giá trị đầu', 'Magnitude start'), w2: m('Giá trị cuối', 'Magnitude end'), units: m('Đơn vị', 'Units'), width: m('Bề rộng (mm)', 'Width (mm)') }))
const towards = load => ({ DOWN: ['↓', m('xuống', 'down')], UP: ['↑', m('lên', 'up')], RIGHT: ['→', m('sang phải', 'right')], LEFT: ['←', m('sang trái', 'left')], INCLINED: ['∠', m('nghiêng', 'inclined')], BOTH: ['⇅', m('đổi chiều', 'changes sign')] }[load && actsTowards(load)] ?? ['', ''])
const name = (column, i) => `${active.value} ${i + 1}, ${heads.value[column]}`
const shown = (load, column) => (load ? cellValue(load, column, length.value) : null) ?? ''
const missing = (load, column) => load && ['angle', 'w1', 'w2'].includes(column) && cellOpen(load, column) && cellValue(load, column, length.value) === null

function choose(id) { active.value = id; message.value = '' }
function use(id) { if (!props.form.cases.includes(id)) toggleCase(props.form, id) }
function commit(load, column, event) {
  const { target } = event
  const value = column === 'type' ? target.value : target.value === '' ? null : Number(target.value)
  message.value = ''
  if (!load && value === null && !target.validity?.badInput) return
  if (!load) { use(active.value); props.form.loadItems.push(blankLoad(active.value)); load = props.form.loadItems.at(-1) }
  setCell(load, column, value, props.form)
  // An emptied position shows the end of the beam again.
  nextTick(() => { target.value = shown(load, column) })
}
function remove(load) { props.form.loadItems.splice(props.form.loadItems.indexOf(load), 1) }
function duplicate(load) { props.form.loadItems.splice(props.form.loadItems.indexOf(load) + 1, 0, { ...load }) }
function drop() {
  const id = active.value
  const n = loadsOf(id).length
  if (n && !window.confirm(m(`Bỏ ${title(id)} sẽ xóa ${n} tải đã nhập. Tiếp tục?`, `Removing ${title(id)} deletes its ${n} loads. Continue?`))) return
  toggleCase(props.form, id)
}
/** Enter and the vertical arrows move between rows, as in a spreadsheet; a list keeps its own arrow keys. */
function move(event, i, column) {
  const step = { Enter: event.shiftKey ? -1 : 1, ArrowDown: 1, ArrowUp: -1 }[event.key]
  if (!step || event.altKey || (column === 'type' && event.key !== 'Enter')) return
  event.preventDefault()
  event.target.dispatchEvent(new Event('change'))
  nextTick(() => { const next = table.value?.querySelector(`[data-cell="${i + step}-${column}"]`); if (next && !next.disabled) { next.focus(); next.select?.() } })
}
function paste(event, i, column) {
  const text = event.clipboardData?.getData('text/plain') ?? ''
  // One value goes into the cell itself.
  if (!/[\t\n]/.test(text.replace(/[\r\n]+$/, ''))) return
  event.preventDefault()
  const read = readCells(text, column)
  message.value = read.error
    ? m(`Chưa dán: dòng ${read.row} có "${read.text}" ${read.error === 'units' ? 'không đúng đơn vị; tải phân bố dùng kN/m, tải tập trung dùng kN.' : 'không đọc được.'}`, `Nothing pasted: row ${read.row} has "${read.text}", ${read.error === 'units' ? 'which is not the right unit; use kN/m for distributed and kN for point loads.' : 'which cannot be read.'}`)
    : ''
  if (read.error || !read.rows.length) return
  use(active.value)
  writeRows(props.form, active.value, i, read.rows)
}
</script>

<template>
  <div class="patterns" role="group" aria-label="Load Pattern"><button v-for="id in CASES" :key="id" type="button" :class="{ active: active === id, off: !form.cases.includes(id) }" :aria-pressed="active === id" @click="choose(id)">{{ title(id) }}<span v-if="loadsOf(id).length" class="count" :aria-label="m(`${loadsOf(id).length} tải`, `${loadsOf(id).length} loads`)">{{ loadsOf(id).length }}</span></button></div>
  <template v-if="active === 'D'"><label class="check"><input v-model="form.selfWeight" type="checkbox">{{ m('Tự cộng trọng lượng bản thân', 'Add self weight') }}</label>
    <label v-if="form.selfWeight" class="check"><input v-model="form.selfWeightAcross" type="checkbox">{{ m('Trọng lượng bản thân tác dụng ngang bản bụng (dầm tường)', 'Self weight acts across the web (wall girts)') }}</label></template>
  <div class="table-wrap"><table ref="table" class="grid"><thead><tr><th></th><th v-for="c in COLUMNS" :key="c" :class="c">{{ heads[c] }}</th><th>{{ m('Tác dụng', 'Acts') }}</th><th></th></tr></thead>
    <tbody :key="active"><tr v-for="(load, i) in rows" :key="i" :class="{ blank: !load }"><th scope="row">{{ load ? i + 1 : '+' }}</th>
      <td v-for="c in COLUMNS" :key="c" :class="[c, { closed: !cellOpen(load, c), missing: missing(load, c) }]">
        <select v-if="c === 'type'" :value="shown(load, c)" :data-cell="`${i}-${c}`" :aria-label="name(c, i)" @change="commit(load, c, $event)" @keydown="move($event, i, c)" @paste="paste($event, i, c)"><option v-if="!load" value="" disabled>{{ m('Thêm tải…', 'Add a load…') }}</option><option value="LINE">{{ m('Phân bố', 'Distributed') }}</option><option value="POINT">{{ m('Tập trung', 'Concentrated') }}</option></select>
        <template v-else-if="c === 'units'">{{ shown(load, c) }}</template>
        <input v-else :value="shown(load, c)" :disabled="!cellOpen(load, c)" :data-cell="`${i}-${c}`" type="number" step="any" :placeholder="c === 'width' && load?.type === 'POINT' ? m('vào bụng', 'to web') : ''" :aria-label="name(c, i)" :aria-invalid="missing(load, c) || undefined" @focus="$event.target.select()" @change="commit(load, c, $event)" @keydown="move($event, i, c)" @paste="paste($event, i, c)"></td>
      <td class="acts">{{ towards(load)[0] }} {{ towards(load)[1] }}</td>
      <td class="tools"><template v-if="load"><button type="button" :aria-label="`${m('Nhân đôi tải', 'Duplicate load')} ${i + 1}`" :title="m('Nhân đôi', 'Duplicate')" @click="duplicate(load)">⧉</button><button type="button" :aria-label="`${m('Xóa tải', 'Delete load')} ${i + 1}`" :title="m('Xóa', 'Delete')" @click="remove(load)">×</button></template></td></tr></tbody></table></div>
  <p v-if="message" class="alert" role="alert">{{ message }}</p>
  <p class="hint">{{ m('Góc như CFS: 270 xuống, 90 lên, 0 sang phải, 180 sang trái; giá trị âm đổi ngược chiều (270 với 0,3 giống 90 với −0,3). Gió bốc: góc 270, giá trị âm. Cột Tác dụng cho biết chiều thật. Có thể dán nhiều ô từ Excel.', 'Angles as in CFS: 270 down, 90 up, 0 right, 180 left; a negative value reverses it (270 with 0.3 equals 90 with −0.3). Uplift: angle 270, negative value. The Acts column shows the real direction. Several cells can be pasted from a spreadsheet.') }}</p>
  <button v-if="used && active !== 'D'" type="button" @click="drop">{{ m(`Bỏ ${active} khỏi tổ hợp`, `Remove ${active} from the combinations`) }}</button>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.patterns{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}.patterns .off:not(.active){color:var(--muted-ink);border-style:dashed}.count{display:inline-block;min-width:20px;margin-left:8px;padding:0 6px;border-radius:10px;background:#dbe5ef;color:#23395d;font-size:13px;line-height:20px;text-align:center}
.grid{border:1px solid #9cb0c6}.grid th,.grid td{padding:0;border:1px solid var(--surface-border)}.grid thead th{padding:7px 8px;background:#e6edf4;color:#23395d;line-height:1.3;vertical-align:bottom}
.grid tbody th{width:32px;background:#e6edf4;text-align:center}.grid input,.grid select{width:100%;min-width:72px;height:36px;padding:4px 8px;border:0!important;border-radius:0!important;background:transparent!important;font-size:15px}.grid select{min-width:122px}.grid input{text-align:right;appearance:textfield;-moz-appearance:textfield}.grid input::-webkit-inner-spin-button{appearance:none;margin:0}
.grid input:focus,.grid select:focus{outline:2px solid #23395d;outline-offset:-2px;background:#fff!important}.grid .closed{background:#eef1f4}.grid td.units,.grid td.acts{padding:0 8px;white-space:nowrap}.grid td.units{background:transparent}.grid .missing{background:#fbefe8;box-shadow:inset 0 0 0 1px #d9a48a}
.grid td.tools{white-space:nowrap;width:1px}.tools button{padding:5px 9px;border:0!important;background:transparent}
</style>
