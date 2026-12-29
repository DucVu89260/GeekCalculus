<script setup>
import { ref } from 'vue'
import { makeProject, openProject, parseProject, readProjects, saveProject, writeProjects } from '../cfs/beam-projects.js'

const props = defineProps({ locale: { type: String, required: true }, user: { type: Object, required: true }, form: { type: Object, required: true }, library: { type: Array, required: true }, method: { type: String, required: true } })
const emit = defineEmits(['opened'])
const name = defineModel('name', { type: String, required: true })
const m = (vi, en) => (props.locale === 'vi' ? vi : en)
const rows = ref(readProjects(localStorage, props.user))
const message = ref('')
const problem = ref('')

const current = () => makeProject({ name: name.value, form: props.form, library: props.library, method: props.method, savedAt: new Date().toISOString() })
const say = (text, bad = '') => { message.value = text; problem.value = bad }
function store(list, text) {
  try { writeProjects(localStorage, props.user, list); rows.value = list; say(text) } catch { say('', m('Trình duyệt không cho lưu dữ liệu. Hãy tải tệp dự án về máy.', 'The browser refused to store the data. Download the project file instead.')) }
}
function save() {
  const project = current()
  if (!project.name) { say('', m('Hãy nhập tên dự án.', 'Enter a project name.')); return }
  if (rows.value.some(r => r.name === project.name) && !window.confirm(m(`Ghi đè dự án ${project.name}?`, `Replace the saved project ${project.name}?`))) return
  store(saveProject(rows.value, project), m(`Đã lưu ${project.name}.`, `Saved ${project.name}.`))
}
function use(project) {
  if (!project) { say('', m('Không đọc được dự án này.', 'This project cannot be read.')); return }
  name.value = project.name
  emit('opened', project)
  say(m(`Đã mở ${project.name}.`, `Opened ${project.name}.`))
}
function remove(row) { if (window.confirm(m(`Xóa dự án ${row.name}?`, `Delete the project ${row.name}?`))) store(rows.value.filter(r => r !== row), m(`Đã xóa ${row.name}.`, `Deleted ${row.name}.`)) }
function download() {
  const project = current()
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(project, null, 1)], { type: 'application/json' }))
  link.download = `${(project.name || 'cfs-beam').replace(/[\\/:*?"<>|]+/g, '-')}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
async function pick(event) {
  const [file] = event.target.files
  event.target.value = ''
  if (file) use(file.size > 5e6 ? null : parseProject(await file.text(), props.library))
}
const when = iso => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(props.locale === 'vi' ? 'vi-VN' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' }) }
</script>

<template>
  <section class="panel projects"><h3>{{ m('Dự án đã lưu', 'Saved projects') }}</h3>
    <div class="row"><label>{{ m('Tên dự án, cấu kiện', 'Project and member') }}<input v-model="name" type="text" maxlength="120"></label>
      <button type="button" @click="save">{{ m('Lưu dự án', 'Save project') }}</button><button type="button" @click="download">{{ m('Tải tệp về máy', 'Download file') }}</button>
      <span class="file">{{ m('Mở tệp dự án', 'Open project file') }}<input type="file" accept=".json,application/json" :aria-label="m('Mở tệp dự án', 'Open project file')" @change="pick"></span></div>
    <p v-if="problem" class="alert" role="alert">{{ problem }}</p>
    <p class="hint" role="status">{{ message || m('Lưu trên trình duyệt này, theo tài khoản. Tải tệp về để dùng ở máy khác. Mở dự án sẽ thay dữ liệu dầm đang nhập.', 'Stored in this browser, per account. Download the file to use it on another computer. Opening a project replaces the beam entered below.') }}</p>
    <ul v-if="rows.length"><li v-for="row in rows" :key="row.name"><button type="button" @click="use(openProject(row, library))">{{ row.name }}</button><small>{{ when(row.savedAt) }}</small><button type="button" class="remove" :aria-label="`${m('Xóa dự án', 'Delete project')} ${row.name}`" @click="remove(row)">×</button></li></ul>
  </section>
</template>

<style scoped>
.panel{padding:18px;border:1px solid var(--surface-border);border-radius:10px;background:var(--workspace-bg);min-width:0;color:#23395d}h3{margin:0 0 10px;font-size:19px}.hint{margin:8px 0;color:var(--muted-ink);font-size:14px;line-height:1.6}
.row{display:flex;flex-wrap:wrap;align-items:flex-end;gap:10px}.row label{display:flex;flex-direction:column;gap:5px;flex:1 1 220px;max-width:420px;font-size:14px;color:var(--muted-ink)}.row label input{padding:8px 10px;font-size:15px}
button,.file{padding:8px 14px;border:1px solid #9cb0c6;border-radius:7px;background:var(--field-bg);color:#23395d;font-size:15px;cursor:pointer}button:focus-visible,.file:focus-within{outline:3px solid #8bb6df;outline-offset:2px}.file{position:relative;overflow:hidden}.file input{position:absolute;inset:0;opacity:0;cursor:pointer}
ul{display:grid;gap:6px;margin:10px 0 0;padding:0;list-style:none}li{display:flex;flex-wrap:wrap;align-items:center;gap:10px}li button:first-child{overflow-wrap:anywhere;text-align:left}small{color:var(--muted-ink);font-size:13px}.remove{padding:6px 11px}
.alert{margin:10px 0;padding:10px 14px;border:1px solid #d9a48a;border-radius:7px;background:#fbefe8;color:#7a3414;font-size:15px}
</style>
