<script setup>
import { ref, watch } from 'vue'
import { readForceBook } from '../sap/excel-forces.js'
import { addBook, book, books, removeBook } from '../sap/force-state.js'
import { loadItemBook } from '../projects/item-sap.js'
import { activeItem } from '../projects/records.js'

/** Reads SAP2000 Excel exports into the shared force books. */
const props = defineProps({ locale: { type: String, required: true } })
const m = (vi, en) => (props.locale === 'vi' ? vi : en)
const busy = ref(false); const read = ref(0); const problem = ref(null)
// The read stored with the active item is offered without a file.
watch(activeItem, () => loadItemBook().catch(() => { problem.value = ['Không tải được số liệu SAP2000 của hạng mục.', 'The SAP2000 data of the item could not be loaded.'] }), { immediate: true })
const number = v => new Intl.NumberFormat(props.locale === 'vi' ? 'vi-VN' : 'en-US').format(v)
async function load(event) {
  const files = [...event.target.files]; event.target.value = ''; if (!files.length) return
  busy.value = true; problem.value = null; read.value = 0
  for (const file of files) try { addBook(await readForceBook(file, { onProgress: n => { read.value = n } })) } catch (error) { const t = error.text ?? [error.message, error.message]; problem.value = t.map(x => `${file.name}: ${x}`) }
  busy.value = false
}
</script>

<template>
  <div class="line"><label class="file">{{ m('Tệp .xlsx xuất từ SAP2000 (chọn được nhiều tệp)', '.xlsx files exported from SAP2000 (several at once)') }}<input type="file" accept=".xlsx" multiple :disabled="busy" data-excel-file @change="load"></label></div>
  <ul v-if="books.length" class="files" data-excel-summary><li v-for="b in books" :key="b.filename" :data-item-book="b.item">{{ b.item ? m('Hạng mục: ', 'Item: ') : '' }}{{ b.filename }} · {{ number(b.frames.length) }} {{ m('thanh', 'frames') }} · {{ number(b.combos.length) }} {{ m('tổ hợp', 'combinations') }} · {{ number(b.count) }} {{ m('dòng', 'rows') }} <button type="button" class="remove" :aria-label="`${m('Bỏ tệp', 'Remove file')} ${b.filename}`" @click="removeBook(b.filename)">×</button></li></ul>
  <p v-if="busy" class="hint" role="status">{{ m('Đang đọc tệp…', 'Reading the file…') }} {{ read ? number(read) : '' }}</p>
  <p v-if="problem" class="alert" role="alert">{{ m(problem[0], problem[1]) }}</p>
  <p v-if="!book" class="hint">{{ m('Chỉ cần bảng Element Forces - Frames của các thanh cần tính. Đặt tên tệp có chữ COL, RAFTER, CANOPY hoặc PARAPET thì vị trí lấy nội lực được chọn sẵn. Vật liệu và kích thước nhập trong trang này. Tệp chỉ được đọc trong trình duyệt, không gửi đi đâu.', 'Only the table Element Forces - Frames of the frames to check is needed. With COL, RAFTER, CANOPY or PARAPET in the file name the position is preset. Materials and sizes are entered on this page. The file is read in the browser only and is not sent anywhere.') }}</p>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.files{margin:8px 0;padding:0;list-style:none;font-size:14px;overflow-wrap:anywhere}.files .remove{margin-left:6px;padding:2px 8px}.file input{font-size:14px}
</style>
