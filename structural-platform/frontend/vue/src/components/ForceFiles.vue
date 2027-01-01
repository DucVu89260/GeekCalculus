<script setup>
import { ref } from 'vue'
import { readForceBook } from '../sap/excel-forces.js'
import { addBook, book, books, removeBook } from '../sap/force-state.js'

/** Reads SAP2000 Excel exports into the shared force books. */
const props = defineProps({ locale: { type: String, required: true } })
const m = (vi, en) => (props.locale === 'vi' ? vi : en)
const busy = ref(false); const read = ref(0); const problem = ref(null)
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
  <ul v-if="books.length" class="files" data-excel-summary><li v-for="b in books" :key="b.filename">{{ b.filename }} · {{ number(b.frames.length) }} {{ m('thanh', 'frames') }} · {{ number(b.combos.length) }} {{ m('tổ hợp', 'combinations') }} · {{ number(b.count) }} {{ m('dòng', 'rows') }} <button type="button" class="remove" :aria-label="`${m('Bỏ tệp', 'Remove file')} ${b.filename}`" @click="removeBook(b.filename)">×</button></li></ul>
  <p v-if="busy" class="hint" role="status">{{ m('Đang đọc tệp…', 'Reading the file…') }} {{ read ? number(read) : '' }}</p>
  <p v-if="problem" class="alert" role="alert">{{ m(problem[0], problem[1]) }}</p>
  <p v-if="!book" class="hint">{{ m('Cần bảng Element Forces - Frames. Loại cấu kiện được nhận theo tên tiết diện nếu xuất kèm Frame Section Assignments, hoặc theo tên tệp có chữ COL, RAFTER, CANOPY, PARAPET. Xuất kèm Connectivity - Frame và Joint Coordinates thì module kiểm tra thêm chiều vẽ. Tệp chỉ được đọc trong trình duyệt này, không gửi đi đâu.', 'The table Element Forces - Frames is required. The member type is read from the section names when Frame Section Assignments is exported too, or from a file name with COL, RAFTER, CANOPY or PARAPET. With Connectivity - Frame and Joint Coordinates the direction is checked as well. The file is read in this browser only and is not sent anywhere.') }}</p>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.files{margin:8px 0;padding:0;list-style:none;font-size:14px;overflow-wrap:anywhere}.files .remove{margin-left:6px;padding:2px 8px}.file input{font-size:14px}
</style>
