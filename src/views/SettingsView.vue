<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { api, errorMessage } from '@/api/client'
import type { AppSettings, Connection, ConnectionTestResult } from '@/api/types'
import { useActivateConnection, useConnections } from '@/stores/connections'
import { useTheme } from '@/stores/theme'
import { useAuth } from '@/stores/auth'
import { useToasts } from '@/stores/toast'
import { formatBytes, formatNumber, timeAgo } from '@/lib/format'
import PageHeader from '@/components/PageHeader.vue'
import ConnectionModal from '@/components/settings/ConnectionModal.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import EmptyState from '@/components/ui/EmptyState.vue'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const connections = useConnections()
const activate = useActivateConnection()
const theme = useTheme()
const toasts = useToasts()
const qc = useQueryClient()
const auth = useAuth()

const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings.get })

// ---- connections
const modalOpen = ref(route.query.new === '1' && auth.isAdmin)
const editing = ref<Connection | null>(null)
watch(
  () => route.query.new,
  (v) => {
    if (v === '1') {
      editing.value = null
      modalOpen.value = true
    }
  },
)
function closeModal() {
  modalOpen.value = false
  if (route.query.new) router.replace({ query: {} })
}
function openNew() {
  editing.value = null
  modalOpen.value = true
}
function openEdit(c: Connection) {
  editing.value = c
  modalOpen.value = true
}
async function onSaved(c: Connection) {
  const wasNew = !editing.value
  closeModal()
  await connections.load()
  qc.invalidateQueries()
  toasts.success(wasNew ? t('connections.created', { name: c.name }) : t('connections.updated', { name: c.name }), wasNew && c.is_active ? t('connections.createdHint') : undefined)
}

const testResults = reactive<Record<number, ConnectionTestResult & { loading?: boolean }>>({})
async function test(c: Connection) {
  testResults[c.id] = { ok: false, loading: true }
  try {
    testResults[c.id] = await api.connections.test(c.id)
  } catch (e) {
    testResults[c.id] = { ok: false, error: errorMessage(e) }
  }
}
async function makeActive(c: Connection) {
  try {
    await activate(c.id)
    toasts.success(t('connections.switched', { name: c.name }))
  } catch (e) {
    toasts.error(t('connections.switchFailed'), errorMessage(e))
  }
}
const toDelete = ref<Connection | null>(null)
const deleteConfirm = ref('')
async function doDelete() {
  const c = toDelete.value
  if (!c) return
  try {
    await api.connections.remove(c.id)
    toDelete.value = null
    await connections.load()
    qc.invalidateQueries()
    toasts.success(t('connections.deleted', { name: c.name }))
  } catch (e) {
    toasts.error(t('common.error'), errorMessage(e))
  }
}

// ---- global settings
type Editable = Omit<AppSettings, 'limits'>
const form = reactive<Editable>({
  wp_rate_limit: 10,
  auto_sync_interval_hours: 0,
  backup_before_delete: true,
  theme: 'system',
  category_taxonomy: 'categories',
  category_image_strategy: 'auto',
  category_image_meta_key: 'thumbnail_id',
  allow_registration: true,
})
watch(
  () => settings.data.value,
  (s) => {
    if (s) {
      const { limits: _limits, ...rest } = s
      Object.assign(form, rest)
      form.theme = theme.theme
    }
  },
  { immediate: true },
)
const saving = ref(false)
async function saveSettings() {
  saving.value = true
  try {
    const updated = await api.settings.update({ ...form })
    qc.setQueryData(['settings'], updated)
    theme.theme = form.theme
    toasts.success(t('settings.saved'))
  } catch (e) {
    toasts.error(t('settings.saveFailed'), errorMessage(e))
  } finally {
    saving.value = false
  }
}
const limits = computed(() => settings.data.value?.limits)
</script>

<template>
  <div class="space-y-10">
    <section>
      <PageHeader :eyebrow="t('settings.connectionsEyebrow')" :title="t('settings.connectionsTitle')">
        <template v-if="auth.isAdmin" #actions>
          <button class="btn-primary" @click="openNew"><span class="icon">add</span>{{ t('connections.new') }}</button>
        </template>
      </PageHeader>
      <div v-if="connections.loaded && !connections.items.length" class="card">
        <EmptyState icon="link_off" :title="t('settings.noConnections')" :text="t('settings.noConnectionsText')">
          <button v-if="auth.isAdmin" class="btn-primary" @click="openNew"><span class="icon">add_link</span>{{ t('noConnection.cta') }}</button>
        </EmptyState>
      </div>
      <div v-else class="grid gap-4 lg:grid-cols-2">
        <article v-for="c in connections.items" :key="c.id" class="card card-pad" :class="c.is_active && 'border-success/50'">
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-2">
              <span class="h-2.5 w-2.5 rounded-full" :class="c.is_active ? 'bg-success' : 'bg-border'" />
              <h2 class="text-title-lg">{{ c.name }}</h2>
              <span :class="c.is_active ? 'badge-success' : 'badge-neutral'">{{ c.is_active ? t('connections.active') : t('connections.standby') }}</span>
            </div>
            <span class="mono text-muted">ID #{{ String(c.id).padStart(2, '0') }}</span>
          </div>
          <dl class="mt-4 space-y-2 rounded-lg bg-surface-low p-4 text-body-sm">
            <div class="flex justify-between gap-3"><dt class="eyebrow">URL</dt><dd class="mono truncate"><a :href="c.site_url" target="_blank" rel="noopener" class="text-accent hover:underline">{{ c.site_url }}</a></dd></div>
            <div class="flex justify-between"><dt class="eyebrow">{{ t('connections.user') }}</dt><dd class="mono">{{ c.username }}</dd></div>
            <div class="flex justify-between"><dt class="eyebrow">{{ t('connections.synced') }}</dt><dd>{{ timeAgo(c.last_synced_at) }}</dd></div>
            <div class="flex justify-between"><dt class="eyebrow">{{ t('connections.media') }}</dt><dd class="mono">{{ formatNumber(c.stats?.media ?? 0) }}</dd></div>
          </dl>
          <p v-if="testResults[c.id] && !testResults[c.id].loading" class="mt-3 flex items-start gap-2 text-body-sm" :class="testResults[c.id].ok ? 'text-success' : 'text-danger'" aria-live="polite">
            <span class="icon icon-fill text-[18px]">{{ testResults[c.id].ok ? 'check_circle' : 'error' }}</span>
            <span v-if="testResults[c.id].ok">{{ t('connections.testOk', { site: testResults[c.id].site_name, media: formatNumber(testResults[c.id].media_total ?? 0), ms: testResults[c.id].latency_ms }) }}</span>
            <span v-else>{{ testResults[c.id].error }}</span>
          </p>
          <div class="mt-4 flex flex-wrap gap-2">
            <button class="btn-soft btn-sm" :disabled="testResults[c.id]?.loading" @click="test(c)"><span class="icon text-[18px]" :class="{ 'animate-spin': testResults[c.id]?.loading }">bolt</span>{{ t('connections.test') }}</button>
            <button v-if="!c.is_active" class="btn-sm btn bg-accent-soft text-accent hover:bg-surface-container" @click="makeActive(c)"><span class="icon text-[18px]">check_circle</span>{{ t('connections.setActive') }}</button>
            <button v-if="auth.isAdmin" class="btn-soft btn-sm" @click="openEdit(c)"><span class="icon text-[18px]">edit</span>{{ t('common.edit') }}</button>
            <button v-if="auth.isAdmin" class="btn-danger-soft btn-sm ml-auto" @click="toDelete = c; deleteConfirm = ''"><span class="icon text-[18px]">delete</span>{{ t('common.delete') }}</button>
          </div>
        </article>
      </div>
    </section>

    <section>
      <PageHeader :eyebrow="t('settings.systemEyebrow')" :title="t('settings.globalTitle')" />
      <div class="grid gap-6 xl:grid-cols-3">
        <form class="card card-pad xl:col-span-2" @submit.prevent="saveSettings">
          <p v-if="!auth.isAdmin" class="callout mb-4 flex items-center gap-2 border-l-accent text-body-sm text-ink-variant"><span class="icon text-accent">lock</span>{{ t('settings.adminOnly') }}</p>
          <fieldset :disabled="!auth.isAdmin" class="space-y-4">
          <div class="flex flex-wrap items-center gap-4 rounded-lg bg-surface-low p-4">
            <div class="min-w-0 flex-1"><p class="text-title-md">{{ t('settings.rateLimit') }}</p><p class="text-body-sm text-ink-variant">{{ t('settings.rateLimitHint') }}</p></div>
            <label class="flex items-center gap-2"><span class="sr-only">{{ t('settings.rateLimit') }}</span><input v-model.number="form.wp_rate_limit" type="number" min="0.5" max="100" step="0.5" class="input mono w-24" /><span class="mono text-muted">req/s</span></label>
          </div>
          <div class="flex flex-wrap items-center gap-4 rounded-lg bg-surface-low p-4">
            <div class="min-w-0 flex-1"><p class="text-title-md">{{ t('settings.autoSync') }}</p><p class="text-body-sm text-ink-variant">{{ t('settings.autoSyncHint') }}</p></div>
            <select v-model.number="form.auto_sync_interval_hours" class="select w-44" :aria-label="t('settings.autoSync')">
              <option :value="0">{{ t('settings.never') }}</option><option :value="6">{{ t('settings.everyH', { h: 6 }) }}</option><option :value="12">{{ t('settings.everyH', { h: 12 }) }}</option><option :value="24">{{ t('settings.everyH', { h: 24 }) }}</option>
            </select>
          </div>
          <label class="flex cursor-pointer flex-wrap items-center gap-4 rounded-lg bg-surface-low p-4">
            <span class="min-w-0 flex-1"><span class="block text-title-md">{{ t('settings.backup') }}</span><span class="text-body-sm text-ink-variant">{{ t('settings.backupHint') }}</span></span>
            <span class="relative inline-flex">
              <input v-model="form.backup_before_delete" type="checkbox" class="peer sr-only" role="switch" />
              <span class="h-7 w-12 rounded-full bg-border transition-colors peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent" />
              <span class="absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
            </span>
          </label>
          <div class="flex flex-wrap items-center gap-4 rounded-lg bg-surface-low p-4">
            <div class="min-w-0 flex-1"><p class="text-title-md">{{ t('settings.theme') }}</p><p class="text-body-sm text-ink-variant">{{ t('settings.themeHint') }}</p></div>
            <div class="flex rounded-lg border border-border bg-surface p-0.5" role="radiogroup" :aria-label="t('settings.theme')">
              <button v-for="m in (['light', 'dark', 'system'] as const)" :key="m" type="button" role="radio" :aria-checked="form.theme === m" class="flex items-center gap-1 rounded-md px-3 py-1.5 text-body-sm" :class="form.theme === m ? 'bg-surface-low font-semibold' : 'text-ink-variant'" @click="form.theme = m">
                <span class="icon text-[16px]">{{ { light: 'light_mode', dark: 'dark_mode', system: 'contrast' }[m] }}</span>{{ t(`theme.${m}`) }}
              </button>
            </div>
          </div>

          <fieldset class="rounded-lg border border-border p-4">
            <legend class="px-1 text-title-md">{{ t('settings.csvSection') }}</legend>
            <div class="grid gap-4 md:grid-cols-3">
              <label><span class="field-label">{{ t('settings.taxonomy') }}</span>
                <input v-model="form.category_taxonomy" class="input mono" list="taxonomies" pattern="[a-z0-9_\-]+" />
                <datalist id="taxonomies"><option value="categories" /><option value="product_cat" /></datalist>
              </label>
              <label><span class="field-label">{{ t('settings.strategy') }}</span>
                <select v-model="form.category_image_strategy" class="select">
                  <option value="auto">{{ t('settings.strategyAuto') }}</option><option value="plugin_endpoint">{{ t('settings.strategyPlugin') }}</option><option value="term_meta">{{ t('settings.strategyMeta') }}</option>
                </select>
              </label>
              <label><span class="field-label">{{ t('settings.metaKey') }}</span><input v-model="form.category_image_meta_key" class="input mono" :disabled="form.category_image_strategy === 'plugin_endpoint'" /></label>
            </div>
            <p class="mt-3 text-body-sm text-muted">{{ t('settings.csvHint') }}</p>
          </fieldset>

          <div class="flex items-center gap-3 rounded-lg bg-surface-low p-4">
            <span class="icon text-accent">info</span>
            <div class="min-w-0 flex-1"><p class="text-title-md">{{ t('settings.csvLimits') }}</p><p class="text-body-sm text-ink-variant">{{ t('settings.csvLimitsHint') }}</p></div>
            <span v-if="limits" class="mono rounded-lg border border-border bg-surface px-3 py-2">{{ formatBytes(limits.csv_max_bytes) }} / {{ formatNumber(limits.csv_max_rows) }} {{ t('settings.rows') }}</span>
          </div>
          <div v-if="auth.isAdmin" class="flex justify-end"><button type="submit" class="btn-primary" :disabled="saving"><span class="icon">save</span>{{ t('settings.save') }}</button></div>
          </fieldset>
        </form>

        <aside class="card card-pad space-y-4 self-start">
          <div class="flex items-center justify-between"><p class="eyebrow">{{ t('settings.environment') }}</p><span v-if="limits?.mock_wp_enabled" class="badge-warning">{{ t('settings.mockOn') }}</span></div>
          <p class="text-body-sm text-ink-variant">{{ t('settings.rateExplain', { n: form.wp_rate_limit }) }}</p>
          <div v-if="limits">
            <p class="field-label">{{ t('settings.allowedPrefixes') }}</p>
            <ul class="mono space-y-1 text-ink-variant"><li v-for="p in limits.allowed_image_url_prefixes" :key="p" class="break-all">{{ p }}</li></ul>
          </div>
          <p class="text-body-sm text-muted">{{ t('settings.envNote') }}</p>
          <a href="/api/docs" target="_blank" rel="noopener" class="btn-secondary btn-sm w-full"><span class="icon text-[18px]">api</span>{{ t('settings.apiDocs') }}</a>
        </aside>
      </div>
    </section>

    <ConnectionModal :open="modalOpen" :connection="editing" :mock-enabled="limits?.mock_wp_enabled" @close="closeModal" @saved="onSaved" />
    <BaseModal :open="!!toDelete" :title="t('connections.deleteTitle')" icon="link_off" tone="danger" size="sm" @close="toDelete = null">
      <p class="text-body-md">{{ t('connections.deleteText', { name: toDelete?.name }) }}</p>
      <label class="mt-4 block"><span class="field-label">{{ t('connections.typeName') }}</span><input v-model="deleteConfirm" class="input" :placeholder="toDelete?.name" /></label>
      <template #footer>
        <button class="btn-secondary" @click="toDelete = null">{{ t('common.cancel') }}</button>
        <button class="btn-danger" :disabled="deleteConfirm !== toDelete?.name" @click="doDelete">{{ t('common.delete') }}</button>
      </template>
    </BaseModal>
  </div>
</template>
