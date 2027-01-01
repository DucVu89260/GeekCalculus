import { onMounted, ref, watch } from 'vue'
import { request, demoMode } from '../api'
import { copy } from '../i18n'

/** Words, page title and server state of the start page. Projects have their own page (ProjectWorkspace.vue). */
export function useWorkspace(locale) {
  const t = key => {
    const resolved = demoMode && ['apiOnline', 'apiHint'].includes(key) ? 'localProjectStorage' : key
    return copy[locale.value][resolved] ?? copy.en[resolved] ?? resolved
  }
  const apiStatus = ref('checking')
  async function loadHealth() {
    try { await request('/api/health'); apiStatus.value = 'online' } catch { apiStatus.value = 'offline' }
  }
  const nameDocument = () => {
    document.documentElement.lang = locale.value
    document.title = locale.value === 'vi' ? 'GeekCalculus — Không gian kết cấu' : 'GeekCalculus — Structural workspace'
  }
  watch(locale, next => { localStorage.setItem('geekcalculus-locale', next); nameDocument() })
  onMounted(() => { nameDocument(); loadHealth() })
  return { demoMode, t, apiStatus }
}
