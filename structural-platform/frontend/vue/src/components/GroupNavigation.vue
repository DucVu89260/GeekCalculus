<script setup>
import { copy } from '../i18n'
import { moduleGroups, moduleHref, projectHref } from '../modules'

/** The row of main groups on module and project pages: projects first, then the module groups. */
const props = defineProps({ locale: { type: String, required: true }, active: { type: String, required: true } })
const t = key => copy[props.locale][key] ?? copy.en[key] ?? key
const links = [{ code: 'projects', title: 'structureProject', href: projectHref() }, ...moduleGroups.map(g => ({ code: g.code, title: g.title, href: moduleHref(g.code) }))]
</script>

<template>
  <nav class="workspace-group-navigation" :aria-label="t('structureNavigation')">
    <a v-for="link in links" :key="link.code" :href="link.href" :class="{ active: active === link.code }">{{ t(link.title) }}</a>
  </nav>
</template>

<style scoped>
.workspace-group-navigation { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
.workspace-group-navigation a { padding: 7px 14px; border: 1px solid var(--surface-border); border-radius: 7px; background: var(--workspace-bg); color: #4b6a88; font-size: 15px; font-weight: 700; text-decoration: none; transition: background .15s, color .15s; }
.workspace-group-navigation a.active { border-color: #9cb0c6; background: var(--navigation-bg); color: #23395d; }
.workspace-group-navigation a:hover, .workspace-group-navigation a:focus-visible { background: #23395d; color: #fff; }
@media (max-width: 600px) { .workspace-group-navigation { gap: 5px; } .workspace-group-navigation a { padding: 7px 9px; font-size: 14px; } }
</style>
