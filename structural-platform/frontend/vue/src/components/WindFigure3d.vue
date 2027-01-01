<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import RichText from './RichText.vue'
import { VIEW, render } from '../../../../standards/wind/scene.mjs'

/** To-scale 3D figures of the entered dimensions. Drag, arrow keys or the buttons turn them; `view` is shared with the report. `draw` replaces the wind renderer on other pages. */
const props = defineProps({ models: { type: Array, required: true }, view: { type: Object, required: true }, locale: { type: String, required: true }, stale: { type: Boolean, default: false }, draw: { type: Function, default: render } })
const m = (vi, en) => (props.locale === 'vi' ? vi : en)
const tab = ref(0); const drag = shallowRef(null)
const current = computed(() => Math.min(tab.value, props.models.length - 1))
const model = computed(() => props.models[current.value])
const camera = computed(() => ({ ...VIEW, ...model.value.view, ...props.view }))
const root = ref(null); const narrow = ref(false); let observer
onMounted(() => { observer = new ResizeObserver(([entry]) => { narrow.value = entry.contentRect.width < 520 }); observer.observe(root.value) })
onBeforeUnmount(() => observer?.disconnect())
const figure = computed(() => props.draw(model.value.scene, camera.value, narrow.value ? { width: 400, height: model.value.size ? 400 : 300 } : model.value.size ?? {}))
const clean = text => text.replace(/[_^]\{([^}]*)\}/g, '$1')
const turn = (az, el) => { props.view.az = ((az + 540) % 360) - 180; props.view.el = Math.min(89, Math.max(Math.min(4, camera.value.el), el)) }
const reset = () => { delete props.view.az; delete props.view.el }
const PRESETS = [['front', -90, 6, 'Trước', 'Front'], ['side', 0, 6, 'Bên', 'Side'], ['top', -90, 89, 'Trên', 'Top'], ['back', 125, 24, 'Sau', 'Back']]
function down(event) { if (event.button) return; drag.value = { x: event.clientX, y: event.clientY, ...camera.value }; event.currentTarget.setPointerCapture(event.pointerId) }
function move(event) { const d = drag.value; if (d) turn(d.az - (event.clientX - d.x) * 0.4, d.el + (event.clientY - d.y) * 0.3) }
function key(event) { const step = { ArrowLeft: [5, 0], ArrowRight: [-5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[event.key]; if (!step) return; event.preventDefault(); turn(camera.value.az + step[0], camera.value.el + step[1]) }
</script>

<template>
  <div ref="root" class="figure3d" :class="{ stale }">
    <div class="tools"><span v-if="models.length > 1" role="group" :aria-label="m('Trường hợp', 'Case')"><button v-for="(k, i) in models" :key="i" type="button" :aria-pressed="i === current" @click="tab = i">{{ k.tab }}</button></span>
      <span role="group" :aria-label="m('Góc nhìn', 'View')"><button type="button" data-view="3d" @click="reset">3D</button><button v-for="p in PRESETS" :key="p[0]" type="button" :data-view="p[0]" @click="turn(p[1], p[2])">{{ m(p[3], p[4]) }}</button></span></div>
    <figure><svg :viewBox="`0 0 ${figure.width} ${figure.height}`" role="img" tabindex="0" :class="{ dragging: drag }" :aria-label="`${clean(model.title)}. ${m('Dùng phím mũi tên để xoay', 'Use the arrow keys to turn')}`" @pointerdown="down" @pointermove="move" @pointerup="drag = null" @pointercancel="drag = null" @keydown="key"><component :is="tag" v-for="([tag, attributes, content], k) in figure.shapes" :key="k" v-bind="attributes">{{ content }}</component></svg>
      <figcaption><RichText :value="model.title" />. {{ stale ? m('Hình của số liệu hợp lệ gần nhất.', 'Drawn for the last valid input.') : model.free ? m('Kéo để xoay.', 'Drag to turn.') : m('Đúng tỉ lệ kích thước nhập; kéo để xoay.', 'To scale; drag to turn.') }}</figcaption></figure>
  </div>
</template>

<style scoped>
.tools{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px}.tools span{display:flex;flex-wrap:wrap;gap:4px}.tools button{padding:6px 12px;border:1px solid #bdccdd;border-radius:7px;background:#fff;color:#23395d;font-size:14px;cursor:pointer}.tools button[aria-pressed=true]{background:#23395d;color:#fff}
figure{margin:0}svg{display:block;width:100%;height:auto;cursor:grab;touch-action:pan-y;user-select:none}svg.dragging{cursor:grabbing}svg:focus-visible,button:focus-visible{outline:2px solid #4e91bc;outline-offset:2px}figcaption{color:var(--muted-ink);font-size:13px;text-align:center}.stale svg{opacity:.45}@media print{.tools{display:none}}
</style>
