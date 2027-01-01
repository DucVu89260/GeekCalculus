<script setup>
import { useWorkspace } from '../composables/useWorkspace'
import { moduleGroups as groups, moduleHref, projectHref } from '../modules'
import StructureIllustration from './StructureIllustration.vue'

defineProps({ user: { type: Object, required: true }, isAdmin: { type: Boolean, default: false } })
const emit = defineEmits(['sign-out', 'open-admin'])
const locale = defineModel('locale', { type: String, required: true })
const { demoMode, t, apiStatus } = useWorkspace(locale)

</script>

<template>
  <main class="platform-page">
    <header class="topbar">
      <a class="wordmark" href="#home"><span class="beam-mark" aria-hidden="true"></span>Geek<span class="brand-accent">Calculus</span></a>
      <div class="topbar-actions">
        <a class="quiet-button project-link" :href="projectHref()">{{ t('projects') }}</a>
        <button v-if="isAdmin" class="quiet-button admin-switch-button" type="button" @click="emit('open-admin')">{{ t('openAdmin') }}</button>
        <div class="language-switch" role="group" :aria-label="t('language')">
          <button type="button" :aria-pressed="locale === 'vi'" @click="locale = 'vi'">VI</button>
          <button type="button" :aria-pressed="locale === 'en'" @click="locale = 'en'">EN</button>
        </div>
        <span v-if="!user.guest" class="signed-in-label">{{ user.name || user.email }}</span>
        <button class="quiet-button sign-out-button" type="button" @click="emit('sign-out')">{{ t(user.guest ? 'authSignIn' : 'signOut') }}</button>
      </div>
    </header>

    <section id="home" class="platform-card" :aria-label="t('modulesLabel')">
      <div class="platform-heading">
        <h1>Geek<span class="brand-accent">Calculus</span></h1>
        <p>{{ t('structureIntro') }}</p>
        <h2 class="structure-heading">{{ t('structureChoose') }}</h2>
      </div>
      <div class="structure-grid">
        <a v-for="(group, index) in groups" :key="group.code" class="module-card structure-card" :href="moduleHref(group.code)" target="_blank" rel="noopener noreferrer">
          <span class="structure-number" aria-hidden="true">0{{ index + 1 }} / GEEKCALCULUS</span>
          <StructureIllustration :group="group.code" :label="t(group.title)" />
          <span class="module-copy"><strong>{{ t(group.title) }}</strong><span>{{ t(group.description) }}</span></span>
          <span class="structure-enter">{{ t('structureEnter') }}<svg class="module-arrow" aria-hidden="true" viewBox="0 0 24 24"><path d="M5 12h14m-5-5 5 5-5 5"/></svg></span>
        </a>
      </div>
    </section>

    <div class="platform-footer">
      <p>{{ t('selectGroup') }}</p>
      <a class="primary-button project-link" :href="projectHref()">{{ t('newProject') }}</a>
    </div>
    <p v-if="!demoMode" class="service-status" :class="apiStatus" role="status"><span class="status-dot"></span>{{ t(apiStatus === 'online' ? 'apiOnline' : apiStatus === 'offline' ? 'apiOffline' : 'apiChecking') }}</p>

    <footer class="page-footer">{{ t('footerBrand') }}</footer>
  </main>
</template>

<style scoped>
.wordmark, .platform-heading {
  font-family: "Segoe UI", system-ui, sans-serif;
  color: #163653;
}
.wordmark {
  display: inline-flex;
  align-items: center;
  font-size: 22px;
  font-weight: 750;
  letter-spacing: -.045em;
}
.beam-mark {
  width: 1.12em;
  height: 1.12em;
  margin-right: .38em;
  border-radius: 2px;
  background: linear-gradient(135deg, #146ca4 0 40%, #173c5e 40%);
  clip-path: polygon(0 0,100% 0,100% 21%,63% 21%,63% 79%,100% 79%,100% 100%,0 100%,0 79%,37% 79%,37% 21%,0 21%);
}
.brand-accent { color: #12679a; }
.project-link { text-decoration: none; }
.platform-heading h1 {
  margin: 0;
  font-size: clamp(2rem, 4vw, 3.25rem);
  line-height: 1.1;
  font-weight: 800;
  letter-spacing: -.055em;
  color: inherit;
}
.platform-heading p {
  margin: 10px auto 22px;
  font-size: clamp(.98rem, 1.4vw, 1.125rem);
  line-height: 1.55;
  color: #45596b;
  text-wrap: balance;
}
.structure-heading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
  margin: 0;
  font-size: clamp(1.06rem, 1.6vw, 1.3rem);
  font-weight: 650;
  letter-spacing: -.015em;
  line-height: 1.35;
  text-wrap: balance;
}
@media (min-width: 640px) {
  .structure-heading::before, .structure-heading::after {
    content: "";
    width: 64px;
    height: 1px;
    background: #8ca3b5;
  }
}
.structure-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; margin-top: 28px; }
.structure-card { position: relative; display: flex; flex-direction: column; align-items: stretch; gap: 18px; min-width: 0; padding: 22px; background: var(--workspace-bg); border-radius: 16px; box-shadow: 0 3px 12px #23395d08; transition: transform .22s ease, box-shadow .22s ease, background .18s ease, color .18s ease; }
.structure-number { color: var(--muted-ink); font-size: 12px; font-weight: 700; letter-spacing: .1em; }
.structure-card .structure-illustration { transition: transform .25s ease; }
.structure-card .module-copy { flex: 1; gap: 8px; }
.structure-card .module-copy strong { font-size: 25px; color: #23395d; }
.structure-card .module-copy > span { font-size: 16px; line-height: 1.65; }
.structure-enter { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding-top: 14px; border-top: 1px solid var(--surface-border); color: #365579; font-size: 15px; font-weight: 700; }
.structure-enter .module-arrow { transition: transform .2s ease; }
.structure-card:hover, .structure-card:focus-visible { transform: translateY(-6px); background: #23395d; color: #fff; box-shadow: 0 16px 30px #23395d26; }
.structure-card:hover .structure-illustration, .structure-card:focus-visible .structure-illustration { transform: scale(1.025); }
.structure-card:is(:hover, :focus-visible) :is(.structure-number, .structure-enter) { color: #fff; }
.structure-card:is(:hover, :focus-visible) .structure-enter { border-color: #ffffff30; }
.structure-card:is(:hover, :focus-visible) .module-arrow { transform: translateX(4px); stroke: #fff; }
@media (max-width: 950px) { .structure-grid { gap: 12px; }.structure-card { padding: 15px; }.structure-card .module-copy strong { font-size: 22px; } }
@media (max-width: 760px) { .structure-grid { grid-template-columns: 1fr; gap: 16px; }.structure-card { padding: 20px; gap: 14px; }.structure-card .structure-illustration { max-width: 340px; margin: 0 auto; } }
@media (prefers-reduced-motion: reduce) { .structure-card, .structure-card .structure-illustration, .structure-enter .module-arrow { transition: none; }.structure-card:is(:hover, :focus-visible), .structure-card:is(:hover, :focus-visible) .structure-illustration, .structure-card:is(:hover, :focus-visible) .module-arrow { transform: none; } }
</style>
