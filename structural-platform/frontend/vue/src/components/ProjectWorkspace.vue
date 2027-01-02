<script setup>
import { computed, ref, watch } from 'vue'
import GroupNavigation from './GroupNavigation.vue'
import ItemResults from './ItemResults.vue'
import ProjectEditor from './ProjectEditor.vue'
import { STATUSES, TYPES, fieldsOf, itemSections, projectSections } from '../../../../standards/project/fields.mjs'
import { demoMode, request } from '../api'
import { copy } from '../i18n'
import { projectHref } from '../modules'

/** Projects, one project, or one item of it, by the address (see projectHref). */
const props = defineProps({ route: { type: Object, required: true }, user: { type: Object, required: true } })
const emit = defineEmits(['home', 'sign-out'])
const locale = defineModel('locale', { type: String, required: true })
const m = (a, b) => (locale.value === 'vi' ? a : b); const t = key => copy[locale.value][key] ?? copy.en[key] ?? key
const API = '/api/v1/projects'
const list = ref([]); const meta = ref({ current_page: 1, last_page: 1, total: 0 }); const project = ref(null); const log = ref(null)
const busy = ref(false); const loading = ref(false); const problem = ref(''); const message = ref(''); const errors = ref({}); const conflict = ref(false); const revision = ref(0)
const name = ref(''); const itemName = ref(''); const itemKind = ref('steel')
const drafts = new Map()
const item = computed(() => project.value?.items.find(i => String(i.id) === props.route.item) ?? null)
const label = (pairs, code) => { const p = pairs.find(k => k[0] === code); return p ? m(p[1], p[2]) : code }
const date = v => (v ? new Date(/Z|[+-]\d\d:\d\d$/.test(v) ? v : `${v.replace(' ', 'T')}Z`).toLocaleString(locale.value === 'vi' ? 'vi-VN' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' }) : '—')
const go = (...path) => { window.location.hash = projectHref(...path).split('#')[1] }

const tell = error => {
  errors.value = error?.errors ?? {}; conflict.value = error?.status === 409
  const places = Object.keys(errors.value)
  problem.value = error?.status === 409 ? m('Dữ liệu đã được lưu từ nơi khác sau khi bạn mở trang. Tải lại để xem bản mới; phần bạn sửa chưa được lưu.', 'The record was saved elsewhere after you opened it. Reload to see the new version; your edits were not saved.')
    : error?.status === 404 ? m('Không tìm thấy dự án hoặc hạng mục này.', 'This project or item was not found.') : error?.status === 413 ? m('Tệp quá lớn.', 'The file is too large.') : error?.status === 507 ? m('Bộ nhớ trình duyệt đã đầy.', 'The browser storage is full.')
      : error?.status === 422 ? `${m('Chưa lưu. Giá trị không hợp lệ', 'Not saved. Invalid value')}: ${places.slice(0, 6).map(fieldName).join('; ') || m('tệp không đúng định dạng', 'wrong file format')}.` : m('Máy chủ chưa phản hồi. Thử lại sau.', 'The server did not answer. Try again.')
}
const allFields = [...fieldsOf(projectSections), ...TYPES.flatMap(k => fieldsOf(itemSections(k[0])))]
const fieldName = path => { const key = path.split('.').pop().replace(/^\$/, ''); const f = allFields.find(k => k.key === key); if (/_lines$/.test(key)) return { D: 'RDL', COL1: 'COL-S' }[key.replace('_lines', '')] ?? key.replace('_lines', ''); return f ? m(...f.label) : { name: m('Tên', 'Name'), status: m('Trạng thái', 'Status') }[key] ?? key }
async function run(work, done = '') {
  if (busy.value) return false
  busy.value = true; problem.value = ''; message.value = ''; errors.value = {}; conflict.value = false
  try { await work(); message.value = done; return true } catch (error) { tell(error); return false } finally { busy.value = false }
}
let asked = 0
async function load(page = 1) {
  const mine = ++asked; loading.value = true; problem.value = ''; message.value = ''; log.value = null
  try {
    if (props.route.id) { const found = (await request(`${API}/${props.route.id}`)).data; if (mine === asked) project.value = found }
    else { const found = await request(`${API}?page=${page}`); if (mine === asked) { list.value = found.data; meta.value = found.meta; project.value = null } }
  } catch (error) { if (mine === asked) { project.value = null; tell(error) } } finally { if (mine === asked) loading.value = false }
}
watch(() => props.route.id, () => load(), { immediate: true })
watch(() => props.route.item, () => { problem.value = ''; message.value = ''; errors.value = {}; log.value = null })
const send = (method, path, body) => request(`${API}${path}`, { method, ...(body ? { body: JSON.stringify(body) } : {}) })

const create = () => run(async () => { const made = (await send('POST', '', { name: name.value })).data; name.value = ''; go(made.id) })
const addItem = () => run(async () => { project.value = (await send('POST', `/${project.value.id}/items`, { name: itemName.value, kind: itemKind.value })).data; itemName.value = ''; go(project.value.id, project.value.items.at(-1).id) })
const save = body => run(async () => { const path = `/${project.value.id}${item.value ? `/items/${item.value.id}` : ''}`; const found = (await send('PATCH', path, body)).data; drafts.delete(`${project.value.id}/${item.value?.id ?? ''}`); project.value = found; revision.value++ }, m('Đã lưu.', 'Saved.'))
function reload() { drafts.delete(`${project.value.id}/${item.value?.id ?? ''}`); conflict.value = false; load().then(() => revision.value++) }
function removeItem(row) { if (window.confirm(m(`Xóa hạng mục ${row.name}?`, `Delete item ${row.name}?`))) run(async () => { project.value = (await send('DELETE', `/${project.value.id}/items/${row.id}`)).data; drafts.delete(`${project.value.id}/${row.id}`) }, m(`Đã xóa ${row.name}.`, `Deleted ${row.name}.`)) }
function removeProject(row) { if (window.confirm(m(`Xóa dự án ${row.name} và các hạng mục của nó?`, `Delete project ${row.name} and its items?`))) run(async () => { await send('DELETE', `/${row.id}`); for (const key of drafts.keys()) if (key.startsWith(`${row.id}/`)) drafts.delete(key); const page = meta.value.current_page; await load(page) }) }
const showLog = () => run(async () => { log.value = log.value ? null : (await request(`${API}/${project.value.id}/changes`)).data })
const download = row => run(async () => {
  const file = (await request(`${API}/${row.id}/export`)).data; const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' })); link.download = `${row.name.replace(/[\\/:*?"<>|]+/g, '-')}.geekcalculus-project.json`; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000)
})
async function upload(event) {
  const [file] = event.target.files; event.target.value = ''; if (!file) return
  await run(async () => { if (file.size > 5 * 1024 * 1024) throw Object.assign(Error(), { status: 413 }); let body; try { body = JSON.parse(await file.text()) } catch { throw Object.assign(Error(), { status: 422 }) } go((await send('POST', '/import', body)).data.id) })
}
const ACTIONS = { created: ['Tạo', 'Created'], updated: ['Sửa', 'Changed'], deleted: ['Xóa', 'Deleted'], imported: ['Nạp từ tệp', 'Imported'], stored: ['Lưu kết quả', 'Result stored'], removed: ['Xóa kết quả', 'Result deleted'] }
const brief = v => (v === null ? '—' : Array.isArray(v) ? m(`${v.length} dòng`, `${v.length} lines`) : typeof v === 'boolean' ? m(v ? 'có' : 'không', v ? 'yes' : 'no') : String(v).slice(0, 60))
</script>

<template>
  <main class="module-page project-page">
    <header class="module-topbar"><a class="wordmark" href="#home" @click.prevent="emit('home')">GeekCalculus<span class="brand-dot">.</span></a>
      <div class="module-actions"><button type="button" class="quiet-button" @click="emit('home')">{{ m('Trang chính', 'Home') }}</button>
        <div class="language-switch" role="group" :aria-label="t('language')"><button type="button" :aria-pressed="locale === 'vi'" @click="locale = 'vi'">VI</button><button type="button" :aria-pressed="locale === 'en'" @click="locale = 'en'">EN</button></div>
        <button type="button" class="quiet-button" @click="emit('sign-out')">{{ t(user.guest ? 'authSignIn' : 'signOut') }}</button></div></header>
    <GroupNavigation :locale="locale" active="projects" />
    <nav class="crumbs" :aria-label="m('Đường dẫn', 'Path')"><a :href="projectHref()">{{ m('Dự án', 'Projects') }}</a><template v-if="project"> / <a :href="projectHref(project.id)">{{ project.name }}</a></template><template v-if="item"> / <span>{{ item.name }}</span></template></nav>
    <p v-if="problem" class="alert" role="alert">{{ problem }} <button v-if="conflict" type="button" @click="reload">{{ m('Tải lại', 'Reload') }}</button></p>
    <p v-if="message" class="done" role="status">{{ message }}</p>
    <p v-if="loading" class="hint">{{ t('loading') }}</p>

    <template v-else-if="!route.id">
      <section class="panel"><h3>{{ m('Tạo dự án mới', 'New project') }}</h3><form class="line" @submit.prevent="create"><label>{{ m('Tên dự án', 'Project name') }}<input v-model="name" type="text" maxlength="160" required data-new-project></label><button class="primary" :disabled="busy || !name.trim()">{{ m('Tạo dự án', 'Create project') }}</button><label class="file">{{ m('Nạp dự án từ tệp', 'Load a project file') }}<input type="file" accept=".json,application/json" data-project-import @change="upload"></label></form>
        <p v-if="demoMode" class="hint">{{ t('localProjectStorage') }}</p></section>
      <section class="panel"><h3>{{ m('Dự án', 'Projects') }} ({{ meta.total }})</h3><p v-if="!list.length" class="hint">{{ m('Chưa có dự án.', 'No projects yet.') }}</p>
        <div v-else class="table-wrap"><table data-projects><thead><tr><th>{{ m('Mã', 'Code') }}</th><th>{{ m('Tên', 'Name') }}</th><th>{{ m('Hạng mục', 'Items') }}</th><th>{{ m('Trạng thái', 'Status') }}</th><th>{{ m('Cập nhật', 'Updated') }}</th><th></th></tr></thead><tbody><tr v-for="row in list" :key="row.id"><td>{{ row.code ?? '—' }}</td><td><a :href="projectHref(row.id)">{{ row.name }}</a></td><td>{{ row.item_count }}</td><td>{{ label(STATUSES, row.status) }}</td><td>{{ date(row.updated_at) }}</td><td class="actions"><button type="button" :disabled="busy" @click="download(row)">{{ m('Tải tệp', 'Download') }}</button><button type="button" class="remove" :disabled="busy" :aria-label="`${m('Xóa', 'Delete')} ${row.name}`" @click="removeProject(row)">×</button></td></tr></tbody></table></div>
        <div v-if="meta.last_page > 1" class="line"><button type="button" :disabled="meta.current_page <= 1" @click="load(meta.current_page - 1)">{{ t('previousPage') }}</button><span>{{ meta.current_page }} / {{ meta.last_page }}</span><button type="button" :disabled="meta.current_page >= meta.last_page" @click="load(meta.current_page + 1)">{{ t('nextPage') }}</button></div></section>
    </template>

    <template v-else-if="project">
      <section v-if="!route.item" class="panel items"><h3>{{ m('Hạng mục', 'Items') }} ({{ project.items.length }})</h3>
        <div v-if="project.items.length" class="table-wrap"><table data-items><thead><tr><th>{{ m('Mã', 'Code') }}</th><th>{{ m('Tên', 'Name') }}</th><th>{{ m('Loại', 'Type') }}</th><th>{{ m('Trạng thái', 'Status') }}</th><th></th></tr></thead><tbody><tr v-for="row in project.items" :key="row.id"><td>{{ row.data.code ?? '—' }}</td><td><a :href="projectHref(project.id, row.id)">{{ row.name }}</a></td><td>{{ label(TYPES, row.kind) }}</td><td>{{ label(STATUSES, row.status) }}</td><td class="actions"><button type="button" class="remove" :disabled="busy" :aria-label="`${m('Xóa', 'Delete')} ${row.name}`" @click="removeItem(row)">×</button></td></tr></tbody></table></div>
        <form class="line" @submit.prevent="addItem"><label>{{ m('Tên hạng mục', 'Item name') }}<input v-model="itemName" type="text" maxlength="160" required data-new-item></label><label class="short">{{ m('Loại', 'Type') }}<select v-model="itemKind" data-new-kind><option v-for="k in TYPES" :key="k[0]" :value="k[0]">{{ m(k[1], k[2]) }}</option></select></label><button class="primary" :disabled="busy || !itemName.trim()">{{ m('Thêm hạng mục', 'Add item') }}</button></form>
        <p class="hint">{{ m('Hạng mục bê tông cốt thép hiện chỉ có thông tin nhận dạng; phần tính sẽ phát triển sau.', 'Reinforced concrete items hold only their description for now; the calculations come later.') }}</p></section>
      <p v-if="route.item && !item" class="alert" role="alert">{{ m('Không tìm thấy hạng mục này.', 'This item was not found.') }}</p>
      <ProjectEditor v-else :key="`${project.id}/${route.item}/${revision}`" :locale="locale" :project="project" :item="item" :drafts="drafts" :saving="busy" :errors="errors" @save="save"><template #default="{ dirty }">
        <ItemResults v-if="item?.kind === 'steel'" :locale="locale" :project="project" :item="item" :dirty="dirty" />
        <section v-if="!route.item" class="panel"><div class="line"><button type="button" :disabled="busy" data-project-log @click="showLog">{{ log ? m('Ẩn nhật ký sửa', 'Hide change log') : m('Xem nhật ký sửa', 'Show change log') }}</button><button type="button" :disabled="busy" @click="download(project)">{{ m('Tải tệp dự án', 'Download project file') }}</button></div>
          <div v-if="log" class="table-wrap"><table data-log><thead><tr><th>{{ m('Lúc', 'Time') }}</th><th>{{ m('Người sửa', 'By') }}</th><th>{{ m('Việc', 'Action') }}</th><th>{{ m('Thay đổi', 'Changes') }}</th></tr></thead><tbody><tr v-for="row in log" :key="row.id"><td>{{ date(row.created_at) }}</td><td>{{ row.user_name ?? '—' }}</td><td>{{ m(...(ACTIONS[row.action] ?? [row.action, row.action])) }}: {{ row.subject }}</td><td><div v-for="(pair, key) in row.changes" :key="key">{{ fieldName(key) }}: {{ brief(pair[0]) }} → {{ brief(pair[1]) }}</div></td></tr></tbody></table></div></section></template>
      </ProjectEditor>
    </template>
  </main>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
/* The same page frame as ModuleHub.vue, whose styles are scoped to it. */
.module-page{width:calc(100% - 32px);max-width:1280px;min-height:calc(100vh - 40px);padding:0 28px 40px;margin:16px auto 24px;border:1px solid var(--surface-border);border-radius:16px;background:var(--workspace-bg);box-shadow:0 8px 24px #243b570a}
.module-topbar{min-height:84px;display:flex;align-items:center;justify-content:space-between;gap:20px}.module-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
@media(max-width:600px){.module-page{width:calc(100% - 16px);padding:0 12px 30px;margin:8px auto 12px;border-radius:12px}.module-topbar{align-items:flex-start;flex-direction:column;padding:16px 0;gap:12px}}
.crumbs{margin:4px 0 14px;font-size:16px}.crumbs a,td a{color:#12679a;font-weight:600}.project-page>.panel{margin-bottom:16px}.panel .line label{max-width:460px}.file{font-size:14px}.actions{white-space:nowrap;text-align:right}.actions button{margin-left:6px}.done{margin:10px 0;color:#1f6b45;font-weight:600}
</style>
