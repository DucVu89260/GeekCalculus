<script setup>
import { ref } from 'vue'
import { CfsImportError, addSection, fileName, modelToForm, neededFiles, readModel, readSection } from '../cfs/cfs-import.js'

const props = defineProps({ locale: { type: String, required: true }, library: { type: Array, required: true } })
const emit = defineEmits(['imported'])
const m = (vi, en) => (props.locale === 'vi' ? vi : en)
const MAX_BYTES = 10e6
const status = ref('')
const problem = ref('')
const notes = ref([])
const missing = ref([])
let pending = null // {name, model} waiting for its section files
let sectionFiles = new Map()

const isSection = name => /\.(cfss|sct)$/i.test(name)
function describe({ code, detail = {} }) {
  return {
    damaged: () => m('Tệp bị hỏng hoặc không đúng cấu trúc đã biết.', 'The file is damaged or has an unknown layout.'),
    version: () => m(`Chưa đọc được tệp lưu từ CFS phiên bản ${detail.version}. Hãy lưu lại bằng CFS 11.`, `Files saved by CFS version ${detail.version} cannot be read. Save the file again with CFS 11.`),
    shape: () => m('chỉ nhận C, Z có mép và hộp, một chi tiết, bán kính góc bằng nhau.', 'only lipped C, lipped Z and box sections with one part and equal corner radii are supported.'),
    holes: () => m('tiết diện có lỗ khoét, chưa hỗ trợ.', 'sections with holes are not supported.'),
    geometry: () => detail.reason,
    section: () => `${detail.file}: ${describe(detail.cause)}`,
    support: () => m(`Loại gối tại x = ${detail.x} mm chưa được hỗ trợ.`, `The support type at x = ${detail.x} mm is not supported.`),
    cantilever: () => m('Dầm có đầu thừa hoặc không bắt đầu tại gối, chưa hỗ trợ.', 'Beams that extend past the end supports are not supported.'),
    spans: () => m(`Dầm có ${detail.count} nhịp, tối đa 15.`, `The beam has ${detail.count} spans; the maximum is 15.`),
    members: () => m('Cách ghép thanh khác sơ đồ mỗi nhịp một thanh, nối chồng tại gối giữa.', 'The members do not follow one member per span with a lap at every interior support.'),
    load: () => m('Có tải tập trung, tải phân bố không đều hoặc hệ số tải khác 1, chưa hỗ trợ.', 'Point loads, non-uniform loads and load multipliers other than 1 are not supported.'),
    product: () => m('Live Load và Product Load có hệ số khác nhau trong tổ hợp, chưa hỗ trợ.', 'Live Load and Product Load have different factors in a combination, which is not supported.'),
  }[code]?.() ?? code
}
const noteText = n => ({
  kFactor: m('Có hệ số K khác 1 trong tệp; hệ số này không dùng ở đây.', 'The file has K factors other than 1; they are not used here.'),
  flange: m('Không nhận ra khai báo giằng cánh nên cả hai cánh chỉ được giằng tại các điểm giằng.', 'The flange bracing setting was not recognised, so both flanges are braced at the brace points only.'),
  memberFactors: m('Tệp có hệ số giảm uốn R hoặc độ cứng xoay kφ; chưa nhập hai giá trị này.', 'The file has an uplift factor R or a rotational stiffness kφ; these were not imported.'),
  supportDetail: m('Kiểm tra lại mục 3: chọn cánh tựa lên gối hay bu lông bản bụng vào bản mã.', 'Check part 3: choose whether the flange bears on the support or the web is bolted to a cleat.'),
  changed: m(`${n.file} đã được lưu lại sau khi lưu mô hình; đang dùng bản mới của tệp tiết diện.`, `${n.file} was saved again after the model; the newer section file is used.`),
  material: m(`Tệp ghi Fy/Fu = ${n.values?.join('; ')} MPa, khác ${n.grade}. Đang dùng giá trị danh nghĩa ${n.Fy}/${n.Fu} MPa; sửa ở mục 2 nếu thép thực tế khác.`, `The files give Fy/Fu = ${n.values?.join('; ')} MPa, which differs from ${n.grade}. The nominal ${n.Fy}/${n.Fu} MPa is used; change it in part 2 if the steel differs.`),
  combinations: m(`Không nhận ra phương pháp của tổ hợp: ${n.names?.join(', ')}. Các tổ hợp này chưa được nhập.`, `The design method of these combinations was not recognised, so they were not imported: ${n.names?.join(', ')}.`),
  selfWeight: m('Hệ số trọng lượng bản thân khác hệ số tĩnh tải trong một số tổ hợp; ở đây dùng chung hệ số D.', 'Self weight and dead load have different factors in some combinations; the D factor is used for both.'),
  deflection: m('Tổ hợp độ võng là giá trị khởi đầu, không lấy từ tệp.', 'The deflection combinations are starting values, not taken from the file.'),
  weakAxis: m('Có tải ngang bản bụng: tính uốn hai phương, các điểm giằng được coi là gối ngang. Xem mục 4.', 'Some load acts across the web: biaxial bending is checked with the brace points as lateral supports. See part 4.'),
  selfWeightAxis: m('CFS đặt trọng lượng bản thân theo phương bản bụng; nếu là dầm tường, hãy chọn phương ngang ở mục 4.', 'CFS applies self weight along the web; for a wall girt, choose the direction across the web in part 4.'),
  grades: m(`Tên tệp ghi nhiều mác thép; đang dùng ${n.grade} cho cả dầm.`, `The file names give several grades; ${n.grade} is used for the whole beam.`),
  thickness: m(`Chiều dày trong tệp khác tên tệp, đang dùng số trong tệp: ${n.list?.map(q => `${q.file} dày ${q.t} mm`).join('; ')}.`, `The thickness in the file differs from the file name; the value in the file is used: ${n.list?.map(q => `${q.file} is ${q.t} mm`).join('; ')}.`),
})[n.code] ?? n.code

async function pick(event, sectionsOnly = false) {
  // A SECTIONS folder may hold other models; choosing it must not replace the model being imported.
  const files = [...event.target.files].filter(f => !sectionsOnly || isSection(f.name))
  event.target.value = ''
  problem.value = ''
  try {
    const wanted = pending ? new Set(neededFiles(pending.model)) : null
    const models = files.filter(f => /\.cfsa$/i.test(f.name))
    if (models.length > 1) { problem.value = m('Chỉ chọn một tệp .cfsa mỗi lần.', 'Choose one .cfsa file at a time.'); return }
    const sections = files.filter(f => isSection(f.name) && (models.length || !wanted || wanted.has(f.name.toLowerCase())))
    if ([...models, ...sections].reduce((a, f) => a + f.size, 0) > MAX_BYTES) { problem.value = m('Tổng dung lượng vượt 10 MB.', 'The files exceed 10 MB in total.'); return }
    if (models.length) { pending = null; missing.value = []; sectionFiles = new Map(); notes.value = []; status.value = ''; pending = { name: models[0].name, model: readModel(await models[0].arrayBuffer()) } }
    if (pending) {
      for (const f of sections) sectionFiles.set(f.name.toLowerCase(), await f.arrayBuffer())
      finish()
    } else if (sections.length) await addSections(sections)
    else problem.value = m('Không có tệp .cfsa, .cfss hoặc .sct.', 'No .cfsa, .cfss or .sct file was chosen.')
  } catch (error) { show(error) }
}
function finish() {
  try {
    const out = modelToForm(pending.model, sectionFiles, props.library)
    status.value = m(`Đã nhập ${pending.name}.`, `Imported ${pending.name}.`)
    notes.value = out.notes; missing.value = []; pending = null; sectionFiles = new Map()
    emit('imported', out)
  } catch (error) {
    if (error instanceof CfsImportError && error.code === 'missing') { const known = new Map(pending.model.members.map(x => [fileName(x.file).toLowerCase(), fileName(x.file)])); missing.value = error.detail.files.map(f => known.get(f)); return }
    pending = null; missing.value = []
    throw error
  }
}
async function addSections(files) {
  let rows = props.library
  const failed = []
  for (const f of files) { try { rows = addSection(rows, f.name.replace(/\.(cfss|sct)$/i, ''), readSection(await f.arrayBuffer()).section).rows } catch (error) { if (!(error instanceof CfsImportError)) throw error; failed.push(`${f.name}: ${describe(error)}`) } }
  notes.value = []
  status.value = m(`Đã đọc ${files.length - failed.length} trên ${files.length} tiết diện vào thư viện.`, `Read ${files.length - failed.length} of ${files.length} sections into the library.`)
  problem.value = failed.join(' ')
  emit('imported', { library: rows })
}
function show(error) {
  if (!(error instanceof CfsImportError)) throw error
  status.value = ''; notes.value = []
  problem.value = `${m('Chưa nhập được.', 'Not imported.')} ${describe(error)}`
}
</script>

<template>
  <section class="panel import"><h3>{{ m('Nhập từ tệp CFS', 'Import CFS files') }}</h3>
    <p class="hint">{{ m('Chọn tệp .cfsa cùng các tệp tiết diện .cfss, .sct, hoặc chỉ chọn tệp tiết diện để thêm vào thư viện. Tệp được đọc ngay trong trình duyệt, không tải lên máy chủ. Dữ liệu dầm đang nhập sẽ được thay bằng dữ liệu trong tệp.', 'Choose a .cfsa file with its .cfss or .sct section files, or only section files to add them to the library. Files are read in the browser and are not uploaded. A model replaces the beam entered below.') }}</p>
    <div class="pickers"><label class="file">{{ m('Chọn tệp CFS', 'Choose CFS files') }}<input type="file" multiple accept=".cfsa,.cfss,.sct" @change="pick($event)"></label></div>
    <div v-if="missing.length" class="alert" role="alert"><p>{{ m('Còn thiếu tệp tiết diện:', 'Section files still needed:') }} {{ missing.join(', ') }}.</p>
      <label class="file">{{ m('Chọn thư mục SECTIONS', 'Choose the SECTIONS folder') }}<input type="file" webkitdirectory @change="pick($event, true)"></label></div>
    <p v-if="problem" class="alert" role="alert">{{ problem }}</p>
    <p v-if="status" role="status">{{ status }}</p>
    <ul v-if="notes.length" class="hint"><li v-for="n in notes" :key="n.code">{{ noteText(n) }}</li></ul>
  </section>
</template>

<style scoped>
.panel{padding:18px;border:1px solid var(--surface-border);border-radius:10px;background:var(--workspace-bg);min-width:0;color:#23395d}
h3{margin:0 0 10px;font-size:19px}.hint{margin:8px 0;color:var(--muted-ink);font-size:14px;line-height:1.6}ul.hint{padding-left:18px}
.pickers{margin-top:12px}.file{display:inline-block;position:relative;overflow:hidden;padding:8px 14px;border:1px solid #9cb0c6;border-radius:7px;background:var(--field-bg);color:#23395d;font-size:15px;cursor:pointer}
.file input{position:absolute;inset:0;opacity:0;cursor:pointer}.file:focus-within{outline:3px solid #8bb6df;outline-offset:2px}
.alert{margin:10px 0;padding:10px 14px;border:1px solid #d9a48a;border-radius:7px;background:#fbefe8;color:#7a3414;font-size:15px;line-height:1.6;overflow-wrap:anywhere}.alert p{margin:0 0 10px}
</style>
