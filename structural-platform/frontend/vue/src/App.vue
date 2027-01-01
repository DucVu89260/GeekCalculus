<script setup>
import { computed, defineAsyncComponent, onMounted, onUnmounted, ref, watch } from 'vue'
import { request, demoMode, clearSessionToken } from './api'
import { copy } from './i18n'
import LoginView from './components/LoginView.vue'
import InterfaceChooser from './components/InterfaceChooser.vue'
import WorkspaceView from './components/WorkspaceView.vue'
import AdminConsole from './components/AdminConsole.vue'
import ModuleHub from './components/ModuleHub.vue'
import CraneBeamWorkspace from './components/CraneBeamWorkspace.vue'
import { moduleFromHash, projectFromHash } from './modules'
import { setMaterials, setSections, steels } from '../../../materials/library.mjs'

const ProjectWorkspace = defineAsyncComponent(() => import('./components/ProjectWorkspace.vue'))
const locale = ref(localStorage.getItem('geekcalculus-locale') === 'en' ? 'en' : 'vi')
const user = ref(null)
const surface = ref('chooser')
const moduleCode = ref(moduleFromHash())
const projectRoute = ref(projectFromHash())
const craneWorkspace = computed(() => moduleCode.value === 'steel/crane-beam' || (
  moduleCode.value === 'steel'
  && new URLSearchParams(window.location.search).get('component') === 'crane-beam'
  && new URLSearchParams(window.location.search).get('standard') === 'aisc360-10'
))
const authLoading = ref(true)
// Set the variable on the root so dialogs mounted outside #app inherit it too.
watch([surface, user, authLoading], ([view, account, loading]) => {
  const active = account && !loading && ['usage', 'module', 'project'].includes(view)
  document.documentElement.style.setProperty('--user-font-increase', active ? '1px' : '0px')
})
onUnmounted(() => document.documentElement.style.removeProperty('--user-font-increase'))

// Calculators take their grade lists from the material library, so a tool opens once the library is loaded.
const libraryState = ref('loading') // 'loading', 'ready', or 'default' when the server did not answer and the built-in list is used
const inTools = computed(() => Boolean(user.value) && surface.value !== 'admin' && !(surface.value === 'chooser' && isAdmin.value))
let libraryRequest = 0
async function loadMaterials() {
  const id = ++libraryRequest
  const list = path => request(path).then(r => (Array.isArray(r?.data) ? r.data : null), () => null) // null: the built-in list stays
  const [rows, ...sections] = await Promise.all(['/api/materials', '/api/sections', '/api/section-types'].map(list))
  if (id !== libraryRequest) return
  const ok = Array.isArray(rows) && rows.length > 0
  if (sections.every(Boolean)) setSections(...sections)
  if (ok) setMaterials(rows)
  // The I/H page is a separate document and reads its steel grades here.
  try { localStorage.setItem('geekcalculus-steel-grades', JSON.stringify(steels)) } catch { /* it then shows its own short list */ }
  libraryState.value = ok ? 'ready' : 'default'
}

const signingIn = ref(false)
// Pages only: a guest opened the sign-in page, which is optional there.
const signInOpen = ref(false)
const authErrorKey = ref('')
const t = (key) => copy[locale.value]?.[key] ?? copy.en[key] ?? key
const isAdmin = computed(() => user.value?.role === 'admin')

watch(() => inTools.value && user.value.id, id => { if (id) { libraryState.value = 'loading'; loadMaterials() } }, { flush: 'sync' })

function readUser(payload) {
  return payload?.data?.user ?? payload?.data ?? payload?.user ?? null
}

function setSession(sessionUser) {
  const sameAccount = user.value?.id === sessionUser.id
  user.value = sessionUser
  signInOpen.value = false
  authErrorKey.value = ''
  if (moduleCode.value) surface.value = 'module'
  else if (projectRoute.value) surface.value = 'project'
  else if (!sameAccount || (surface.value === 'admin' && sessionUser.role !== 'admin')) surface.value = sessionUser.role === 'admin' ? 'chooser' : 'usage'
}

function authErrorKeyFor(error) {
  if (error?.message === 'Invalid email or password.') return 'authInvalidCredentials'
  if (error?.status === 422) {
    const fields = error.errors ?? {}
    if (fields.email) return 'authInvalidEmail'
    if (fields.password) return 'authInvalidPassword'
    return 'authValidationError'
  }
  if (error?.status === 429) return 'authTooManyAttempts'
  if (error?.status === 401 || error?.status === 403) return 'authInvalidCredentials'
  // Network failures and unknown errors say nothing about the password.
  return 'authServerError'
}

async function restoreSession() {
  try {
    const payload = await request('/api/auth/me')
    const sessionUser = readUser(payload)
    if (sessionUser && typeof sessionUser === 'object' && sessionUser.role) setSession(sessionUser)
    else user.value = null
  } catch {
    user.value = null
  } finally {
    authLoading.value = false
  }
}

function handleSessionExpired() {
  clearSessionToken()
  if (!user.value) return
  user.value = null
  surface.value = 'chooser'
  authErrorKey.value = 'authSessionExpired'
}

async function signIn(credentials) {
  authErrorKey.value = ''
  signingIn.value = true
  try {
    const payload = await request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    })
    let sessionUser = readUser(payload)
    if (!sessionUser) sessionUser = readUser(await request('/api/auth/me'))
    if (!sessionUser || !sessionUser.role) throw new Error('Missing authenticated user')
    setSession(sessionUser)
    localStorage.setItem('geekcalculus-login', String(Date.now()))
  } catch (error) {
    authErrorKey.value = authErrorKeyFor(error)
  } finally {
    signingIn.value = false
  }
}

async function signOut() {
  if (user.value?.guest) { signInOpen.value = true; return }
  try {
    await request('/api/auth/logout', { method: 'POST' })
  } catch (error) {
    if (error?.status !== 401) { authErrorKey.value = 'authServerError'; return }
  }
  user.value = null
  surface.value = 'chooser'
  authErrorKey.value = ''
  localStorage.setItem('geekcalculus-logout', String(Date.now()))
  if (demoMode) await restoreSession()
}

function continueAsGuest() {
  signInOpen.value = false
  authErrorKey.value = ''
}

function syncModuleRoute() {
  moduleCode.value = moduleFromHash(); projectRoute.value = projectFromHash()
  if (user.value) {
    if (moduleCode.value) surface.value = 'module'
    else if (projectRoute.value) surface.value = 'project'
    else if (['module', 'project'].includes(surface.value)) surface.value = 'usage'
  }
}

function handleStorage(event) {
  if (event.key === 'geekcalculus-logout') { clearSessionToken(); user.value = null; surface.value = 'chooser'; authErrorKey.value = ''; if (demoMode) restoreSession() }
  else if (event.key === 'geekcalculus-login' || (demoMode && event.key === 'geekcalculus-demo-session-v1')) { clearSessionToken(); restoreSession() }
}

function selectInterface(selected) {
  if (selected === 'admin' && !isAdmin.value) return
  window.location.hash = ''
  moduleCode.value = null; projectRoute.value = null
  surface.value = selected
}

function changeLocale(nextLocale) {
  if (nextLocale === 'vi' || nextLocale === 'en') locale.value = nextLocale
}

watch(locale, (nextLocale) => {
  localStorage.setItem('geekcalculus-locale', nextLocale)
  document.documentElement.lang = nextLocale
  document.title = nextLocale === 'vi' ? 'GeekCalculus — Không gian kết cấu' : 'GeekCalculus — Structural workspace'
})

onMounted(() => {
  window.addEventListener('geekcalculus-session-expired', handleSessionExpired)
  window.addEventListener('geekcalculus-materials-changed', loadMaterials)
  window.addEventListener('hashchange', syncModuleRoute)
  window.addEventListener('storage', handleStorage)
  document.documentElement.lang = locale.value
  document.title = locale.value === 'vi' ? 'GeekCalculus — Không gian kết cấu' : 'GeekCalculus — Structural workspace'
  restoreSession()
})

onUnmounted(() => {
  window.removeEventListener('geekcalculus-session-expired', handleSessionExpired)
  window.removeEventListener('geekcalculus-materials-changed', loadMaterials)
  window.removeEventListener('hashchange', syncModuleRoute)
  window.removeEventListener('storage', handleStorage)
})
</script>

<template>
  <p v-if="user && !signInOpen && authErrorKey" class="auth-error" role="alert">{{ t(authErrorKey) }}</p>
  <p v-if="inTools && libraryState === 'default'" class="auth-error" role="status">{{ t('materialsDefault') }}</p>
  <main v-if="authLoading || (inTools && !signInOpen && libraryState === 'loading')" class="auth-loading" role="status" :aria-label="t('loading')">
    <span class="auth-spinner"></span><span>{{ t('loading') }}</span>
  </main>
  <!-- :key="user.id" remounts a view for another account, so it never saves one user's data as another's. -->
  <LoginView
    v-else-if="!user || signInOpen"
    :locale="locale"
    :demo-mode="demoMode"
    :loading="signingIn"
    :error-key="authErrorKey"
    :guest="Boolean(user?.guest)"
    @continue-as-guest="continueAsGuest"
    @change-locale="changeLocale"
    @submit="signIn"
  />
  <InterfaceChooser
    v-else-if="surface === 'chooser' && isAdmin"
    :locale="locale"
    :user="user"
    @change-locale="changeLocale"
    @select="selectInterface"
    @sign-out="signOut"
  />
  <AdminConsole
    v-else-if="surface === 'admin' && isAdmin"
    :key="user.id"
    v-model:locale="locale"
    :user="user"
    @usage="selectInterface('usage')"
    @choose-interface="selectInterface('chooser')"
    @sign-out="signOut"
  />
  <CraneBeamWorkspace
    v-else-if="surface === 'module' && craneWorkspace"
    :key="user.id"
    v-model:locale="locale"
    :user="user"
    @sign-out="signOut"
  />
  <ModuleHub
    v-else-if="surface === 'module' && moduleCode"
    :key="user.id"
    v-model:locale="locale"
    :module-code="moduleCode"
    :user="user"
    :is-admin="isAdmin"
    @home="selectInterface('usage')"
    @open-admin="selectInterface('admin')"
    @sign-out="signOut"
  />
  <ProjectWorkspace
    v-else-if="surface === 'project' && projectRoute"
    :key="`project-${user.id}`"
    v-model:locale="locale"
    :route="projectRoute"
    :user="user"
    @home="selectInterface('usage')"
    @sign-out="signOut"
  />
  <WorkspaceView
    v-else
    :key="user.id"
    v-model:locale="locale"
    :user="user"
    :is-admin="isAdmin"
    @open-admin="selectInterface('admin')"
    @sign-out="signOut"
  />
</template>
