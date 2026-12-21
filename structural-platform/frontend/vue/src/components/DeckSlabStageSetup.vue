<script setup>
import { computed, reactive, ref } from 'vue'
const props = defineProps({
  locale: { type: String, default: 'vi' },
  dead: { type: Object, required: true },
  validDead: { type: Boolean, default: true },
})
const stage = ref('construction')
const count = ref(1)
const spans = reactive([2.5, 2.5, 2.5, 2.5, 2.5, 2.5])
const supportWidth = ref(150)
const constructionShored = ref(false)
const stages = reactive({
  construction: {
    col: 0, mell: 0, constructionLive: 1, equipment: 0,
    otherDead: 0, point: 0, line: 0,
  },
  service: {
    col: 1, mell: 3, constructionLive: 0, equipment: 0,
    otherDead: 0, point: 0, line: 0,
  },
})
const labels = {
 vi: {
   title: '03 · Sơ đồ tính toán', loadTitle: '04 · Tải trọng theo giai đoạn',
   count: 'Số nhịp', width: 'Bề rộng gối (mm)', shores: 'Chống tạm khi thi công',
   construction: 'Thi công', service: 'Sử dụng',
   dead: 'D — Tĩnh tải tự tính (chỉ đọc)', steel: 'Tôn deck',
   concrete: 'Bê tông', reinforcement: 'Lưới thép / phụ tải theo %',
   col: 'COL — Tải treo sàn', mell: 'MELL — Hoạt tải sàn',
   constructionLive: 'L_CONST — Hoạt tải thi công', equipment: 'E_CONST — Tải thiết bị thi công',
   otherDead: 'D_EXTRA — Tĩnh tải bổ sung', point: 'CONCEN — Tải tập trung điểm',
   line: 'CONCEN — Tải đường', loading: 'Tải trọng phân bố đều',
   deferred: 'Point/line loads: chỉ nhập và lưu thông số, chưa phân phối tải hoặc tính nội lực.',
   noSolver: 'Sơ đồ 1–6 nhịp đã sẵn sàng nhập liệu. Solver và D/C của sơ đồ liên tục chưa kích hoạt.',
   invalid: 'Kiểm tra chiều dài các nhịp (> 0) và bề rộng gối.',
   notes: 'Lưu ý: tải trọng hai giai đoạn độc lập. Không tự cộng hoạt tải thi công vào hoạt tải sử dụng.',
   copy: 'Sao chép JSON đầu vào', copied: 'Đã sao chép JSON', copyFail: 'Không thể sao chép — kiểm tra trình duyệt.',
 },
 en: {
   title: '03 · Structural span model', loadTitle: '04 · Stage-specific loads',
   count: 'Span count', width: 'Support bearing width (mm)', shores: 'Temporary construction shoring',
   construction: 'Construction', service: 'Service',
   dead: 'D — Calculated dead load (read only)', steel: 'Steel deck',
   concrete: 'Concrete', reinforcement: 'Mesh / percentage allowance',
   col: 'COL — Suspended dead load', mell: 'MELL — Floor live load',
   constructionLive: 'L_CONST — Construction live load', equipment: 'E_CONST — Construction equipment load',
   otherDead: 'D_EXTRA — Additional dead load', point: 'CONCEN — Point load',
   line: 'CONCEN — Line load', loading: 'Uniform loading',
   deferred: 'Point/line loads are recorded only; no distribution or analysis yet.',
   noSolver: 'The 1–6 span layout is for input/review; the continuous solver and D/C are not activated.',
   invalid: 'Provide positive span lengths and nonnegative support width.',
   notes: 'Construction and service loads remain separate; do not carry construction live loads into service automatically.',
   copy: 'Copy input JSON', copied: 'Input JSON copied', copyFail: 'Clipboard unavailable.',
 },
}
const t = key => labels[props.locale]?.[key] || labels.en[key] || key
const rows = [
 { key: 'col', unit: 'kN/m²' }, { key: 'mell', unit: 'kN/m²' },
 { key: 'constructionLive', unit: 'kN/m²' }, { key: 'equipment', unit: 'kN/m²' },
 { key: 'otherDead', unit: 'kN/m²' }, { key: 'point', unit: 'kN' }, { key: 'line', unit: 'kN/m' },
]
const current = computed(() => stages[stage.value])
const visibleSpans = computed(() => spans.slice(0, Number(count.value)))
const validSpans = computed(() => visibleSpans.value.every(v => Number.isFinite(v) && v > 0) && Number.isFinite(supportWidth.value) && supportWidth.value >= 0)
const spanTotal = computed(() => visibleSpans.value.reduce((sum,v) => sum + (Number(v) || 0),0))
const xPositions = computed(() => {
  if (!validSpans.value || spanTotal.value <= 0) return []
  const points = [32]
  for (const L of visibleSpans.value) points.push(points.at(-1) + Number(L)/spanTotal.value * 636)
  return points
})
const pointBetween = i => (xPositions.value[i] + xPositions.value[i+1]) / 2
const dTotal = computed(() => Number(props.dead.steel || 0) + Number(props.dead.concrete || 0) + Number(props.dead.reinforcement || 0))
function setSpan(index, raw) { spans[index] = raw === '' ? NaN : Number(raw) }
function setLoad(key, raw) { stages[stage.value][key] = raw === '' ? 0 : Number(raw) }
const loadsValid = computed(() => Object.values(stages).every(data => Object.values(data).every(v => Number.isFinite(v) && v >= 0)))
const copyStatus = ref('')
async function copyInput() {
  const snapshot = {
    version: 'deckslab-input-v1',
    spansM: visibleSpans.value,
    supportWidthMm: supportWidth.value,
    shoredDuringConstruction: constructionShored.value,
    deadAutoKnM2: props.validDead ? { ...props.dead, total: dTotal.value } : null,
    loads: JSON.parse(JSON.stringify(stages)),
    solverStatus: 'NOT_IMPLEMENTED',
  }
  if (!validSpans.value || !loadsValid.value || !props.validDead) { copyStatus.value = t('invalid'); return }
  try {
    await navigator.clipboard.writeText(JSON.stringify(snapshot,null,2))
    copyStatus.value = t('copied')
  } catch { copyStatus.value = t('copyFail') }
}
</script>
<template>
  <section class="deck-stage-setup">
    <section class="stage-panel">
      <div class="header-line"><h3>{{ t('title') }}</h3><span class="muted">1–6 SPANS · UI ONLY</span></div>
      <div class="span-fields">
        <label>{{ t('count') }}
          <select v-model.number="count"><option v-for="n in 6" :key="n" :value="n">{{ n }}</option></select>
        </label>
        <label>{{ t('width') }} <input v-model.number="supportWidth" type="number" min="0" step="1" /></label>
        <label class="shores"><input v-model="constructionShored" type="checkbox" /> {{ t('shores') }}</label>
        <label v-for="n in count" :key="n">L{{ n }} (m)
          <input :value="spans[n-1]" type="number" min="0.01" step="any" @input="setSpan(n-1,$event.target.value)" />
        </label>
      </div>
      <div class="diagram">
        <svg v-if="validSpans" viewBox="0 0 700 140" role="img" :aria-label="String(count)+' spans'">
          <line x1="32" y1="58" x2="668" y2="58" stroke="#234e76" stroke-width="5" stroke-linecap="round" />
          <template v-for="(x,i) in xPositions" :key="'support-'+i">
            <path :d="`M${x} 65 l-11 17 h22 Z`" fill="#adc0d1" stroke="#285778" stroke-width="1.4" />
            <line :x1="x-13" y1="86" :x2="x+13" y2="86" stroke="#637f98" stroke-width="2"/>
            <text :x="x" y="109" font-size="11" fill="#53728a" text-anchor="middle">S{{i+1}}</text>
          </template>
          <text v-for="(L,i) in visibleSpans" :key="'span-'+i" :x="pointBetween(i)" y="38" fill="#21435f" font-size="13" text-anchor="middle">L{{i+1}} = {{L}} m</text>
          <text x="350" y="132" font-size="12" text-anchor="middle" fill="#697f95">ΣL = {{spanTotal.toFixed(3)}} m</text>
        </svg>
        <p v-else role="alert" class="danger">{{t('invalid')}}</p>
      </div>
      <p class="notice">{{t('noSolver')}}</p>
    </section>
    <section class="stage-panel">
      <div class="header-line"><h3>{{t('loadTitle')}}</h3><span class="muted">kN/m² · kN · kN/m</span></div>
      <div class="tabs"><button v-for="s in ['construction','service']" :key="s" type="button"
        :class="{active:stage===s}" :aria-pressed="stage===s" @click="stage=s">{{t(s)}}</button></div>
      <h4>{{t('dead')}}</h4>
      <div class="dead-grid">
        <div><small>{{t('steel')}}</small><strong>{{validDead ? Number(dead.steel || 0).toFixed(3) : '—'}}</strong></div>
        <div><small>{{t('concrete')}}</small><strong>{{validDead ? Number(dead.concrete || 0).toFixed(3) : '—'}}</strong></div>
        <div><small>{{t('reinforcement')}}</small><strong>{{validDead ? Number(dead.reinforcement || 0).toFixed(3) : '—'}}</strong></div>
        <div><small>Σ D (kN/m²)</small><strong>{{validDead ? dTotal.toFixed(3) : '—'}}</strong></div>
      </div>
      <h4>{{t('loading')}}</h4>
      <div class="load-grid">
        <label v-for="row in rows" :key="row.key">
          <span>{{t(row.key)}}</span><span class="unit">{{row.unit}}</span>
          <input :value="current[row.key]" type="number" min="0" step="any" :aria-label="t(row.key)"
            @input="setLoad(row.key,$event.target.value)" />
        </label>
      </div>
      <p v-if="!validDead" class="danger" role="alert">Invalid deck profile — calculated dead load unavailable.</p>
      <p v-if="!loadsValid" class="danger" role="alert">Load inputs must be nonnegative finite numbers.</p>
      <p class="notice">{{t('deferred')}}</p>
      <p class="notice">{{t('notes')}}</p>
      <div class="footer-actions"><button type="button" :disabled="!validDead || !validSpans || !loadsValid" @click="copyInput">{{t('copy')}}</button><span role="status">{{copyStatus}}</span></div>
    </section>
  </section>
</template>
<style scoped>
.deck-stage-setup{display:grid;gap:16px;color:#26425c}.stage-panel{padding:18px;border:1px solid #c8d4df;border-radius:11px;background:white}.header-line{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.header-line h3{font-size:18px;margin:0 0 12px}.muted{font-size:11px;letter-spacing:.06em;color:#7991a4}.span-fields{display:flex;gap:12px;flex-wrap:wrap;align-items:end}.span-fields label{display:flex;flex-direction:column;gap:6px;font-size:12px;color:#57738a;min-width:106px}.span-fields label.shores{flex-direction:row;align-items:center;min-height:38px}.span-fields input:not([type=checkbox]),.span-fields select{width:115px;max-width:100%;box-sizing:border-box;border:1px solid #b4c5d4;padding:9px;border-radius:6px;color:#23445e;background:#f9fbfd}.span-fields input[type=checkbox]{accent-color:#234e76}.diagram{margin-top:17px;background:#f6f9fc;border:1px solid #dee6ed;border-radius:8px;padding:9px}.diagram svg{display:block;width:100%;max-height:180px}.notice{margin:12px 0 0;font-size:12px;line-height:1.6;color:#7b6334}.danger{color:#a72d2d;font-size:13px}.tabs{display:inline-flex;gap:5px;padding:4px;border-radius:8px;background:#e8eef3;margin:6px 0 16px}.tabs button{cursor:pointer;padding:9px 15px;border:0;border-radius:6px;background:transparent;color:#466684}.tabs button.active{background:#23395d;color:white}.stage-panel h4{margin:10px 0;font-size:15px}.dead-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px}.dead-grid div{background:#eff4f8;padding:12px;border-radius:7px}.dead-grid small,.dead-grid strong{display:block}.dead-grid small{font-size:11px;color:#54718a;min-height:28px}.dead-grid strong{font-size:18px;margin-top:6px}.load-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.load-grid label{display:grid;grid-template-columns:1fr auto;gap:5px;align-items:center;font-size:13px;color:#4b6780}.load-grid label input{grid-column:1/3;width:100%;box-sizing:border-box;padding:10px;border-radius:6px;border:1px solid #b7c9d8;color:#223f5a;background:#fbfdff}.unit{font-size:11px;color:#8295a7}.footer-actions{display:flex;align-items:center;gap:15px;margin-top:17px;flex-wrap:wrap;font-size:12px;color:#55748d}.footer-actions button{border:none;border-radius:7px;padding:10px 15px;background:#244769;color:white;cursor:pointer}@media(max-width:680px){.load-grid{grid-template-columns:1fr}.dead-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style>