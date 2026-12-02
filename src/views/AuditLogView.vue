<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { api, download } from '@/api/client'
import { copyText, formatDateTime, formatNumber } from '@/lib/format'
import { actionIcon, statusBadge } from '@/lib/logs'
import { useToasts } from '@/stores/toast'
import PageHeader from '@/components/PageHeader.vue'
import BaseDrawer from '@/components/ui/BaseDrawer.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PaginationBar from '@/components/ui/PaginationBar.vue'
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue'

const { t, te } = useI18n()
const route = useRoute()
const router = useRouter()
const toasts = useToasts()

const filters = reactive({ action: '', status: '', date_from: '', date_to: '', search: '' })
const page = ref(1)
const perPage = ref(25)
const search = ref('')
let timer: number | undefined
watch(search, (v) => {
  window.clearTimeout(timer)
  timer = window.setTimeout(() => (filters.search = v.trim()), 300)
})
watch(filters, () => (page.value = 1))

const apiFilters = computed(() => ({
  ...filters,
  date_from: filters.date_from ? `${filters.date_from}T00:00:00` : '',
  date_to: filters.date_to ? `${filters.date_to}T23:59:59` : '',
}))
const params = computed(() => ({ ...apiFilters.value, page: page.value, per_page: perPage.value }))
const logs = useQuery({ queryKey: ['logs', params], queryFn: () => api.logs.list(params.value), placeholderData: keepPreviousData, refetchInterval: 15_000 })

const openId = ref<number | null>(route.query.id ? Number(route.query.id) : null)
watch(openId, (id) => router.replace({ query: id ? { id: String(id) } : {} }))
const entry = useQuery({ queryKey: ['log', openId], queryFn: () => api.logs.get(openId.value!), enabled: computed(() => openId.value !== null) })

const actionLabel = (a: string) => (te(`logs.action.${a}`) ? t(`logs.action.${a}`) : a)
const json = computed(() => JSON.stringify(entry.data.value?.details ?? {}, null, 2))
async function copyJson() {
  if (await copyText(json.value)) toasts.info(t('common.copied'))
}
function reset() {
  search.value = ''
  Object.assign(filters, { action: '', status: '', date_from: '', date_to: '', search: '' })
}

// export modal
const exportOpen = ref(false)
const exportFormat = ref<'csv' | 'json'>('csv')
const includeDetails = ref(true)
const exportFiltered = ref(true)
function doExport() {
  download(api.logs.exportUrl(exportFormat.value, { ...(exportFiltered.value ? apiFilters.value : {}), include_details: String(includeDetails.value) }))
  exportOpen.value = false
}

// Highlights for well-known detail fields
const d = computed(() => entry.data.value?.details ?? {})
</script>

<template>
  <div>
    <PageHeader :eyebrow="t('logs.eyebrow')" :title="t('nav.logs')" :subtitle="t('logs.subtitle')">
      <template #actions>
        <button class="btn-secondary" @click="exportOpen = true"><span class="icon">download</span>{{ t('logs.export') }}</button>
      </template>
    </PageHeader>

    <section class="card mb-4 grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 xl:grid-cols-6">
      <label class="relative xl:col-span-2">
        <span class="sr-only">{{ t('logs.search') }}</span>
        <span class="icon pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-muted">search</span>
        <input v-model="search" type="search" class="input pl-9" :placeholder="t('logs.search')" />
      </label>
      <select v-model="filters.action" class="select" :aria-label="t('logs.action.label')">
        <option value="">{{ t('logs.action.label') }}: {{ t('common.all') }}</option>
        <option v-for="a in logs.data.value?.actions ?? []" :key="a" :value="a">{{ actionLabel(a) }}</option>
      </select>
      <select v-model="filters.status" class="select" :aria-label="t('logs.statusLabel')">
        <option value="">{{ t('logs.statusLabel') }}: {{ t('common.all') }}</option>
        <option v-for="s in ['success', 'partial', 'failed', 'running']" :key="s" :value="s">{{ t(`logs.status.${s}`) }}</option>
      </select>
      <div class="flex items-center gap-2 xl:col-span-2">
        <input v-model="filters.date_from" type="date" class="input py-1.5" :aria-label="t('media.dateFrom')" />
        <span class="text-muted">–</span>
        <input v-model="filters.date_to" type="date" class="input py-1.5" :aria-label="t('media.dateTo')" />
        <button class="icon-btn shrink-0" :aria-label="t('common.reset')" :title="t('common.reset')" @click="reset"><span class="icon">restart_alt</span></button>
      </div>
    </section>

    <section class="card overflow-hidden">
      <div class="overflow-x-auto">
        <table class="table min-w-[800px]">
          <thead><tr><th class="w-20">ID</th><th class="w-44">{{ t('logs.col.date') }}</th><th class="w-48">{{ t('logs.col.action') }}</th><th class="w-56">{{ t('logs.col.user') }}</th><th>{{ t('logs.col.details') }}</th><th class="w-28">{{ t('logs.col.status') }}</th></tr></thead>
          <tbody v-if="logs.isLoading.value"><tr v-for="i in 8" :key="i"><td colspan="6"><SkeletonBlock class="h-8" /></td></tr></tbody>
          <tbody v-else>
            <tr v-for="l in logs.data.value?.items" :key="l.id" class="cursor-pointer" :class="openId === l.id && '!bg-accent-soft/50'" tabindex="0" @click="openId = l.id" @keydown.enter="openId = l.id">
              <td class="mono text-muted">#{{ l.id }}</td>
              <td class="mono">{{ formatDateTime(l.created_at) }}</td>
              <td><span class="flex items-center gap-2"><span class="icon text-[18px] text-ink-variant">{{ actionIcon(l.action) }}</span>{{ actionLabel(l.action) }}</span></td>
              <td class="mono max-w-[220px] truncate text-ink-variant" :title="l.actor ?? ''">{{ l.actor ?? '—' }}</td>
              <td class="max-w-[480px] truncate">{{ l.summary }}</td>
              <td><span :class="statusBadge(l.status)">{{ t(`logs.status.${l.status}`) }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
      <EmptyState v-if="!logs.isLoading.value && !logs.data.value?.items.length" icon="receipt_long" :title="t('logs.empty')" :text="t('logs.emptyText')" />
      <PaginationBar v-if="logs.data.value?.total" v-model:page="page" v-model:per-page="perPage" class="border-t border-border" :pages="logs.data.value.pages" :total="logs.data.value.total" @update:per-page="page = 1" />
    </section>

    <BaseDrawer :open="openId !== null" :title="t('logs.entry', { id: openId })" @close="openId = null">
      <template #header>
        <div v-if="entry.data.value" class="space-y-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="badge-neutral mono normal-case">#{{ entry.data.value.id }}</span>
            <span :class="statusBadge(entry.data.value.status)">{{ t(`logs.status.${entry.data.value.status}`) }}</span>
          </div>
          <h2 class="flex items-center gap-2 text-headline-sm"><span class="icon">{{ actionIcon(entry.data.value.action) }}</span>{{ actionLabel(entry.data.value.action) }}</h2>
          <p class="text-body-sm text-ink-variant">{{ formatDateTime(entry.data.value.created_at) }}<template v-if="entry.data.value.actor"> · <span class="mono">{{ entry.data.value.actor }}</span></template></p>
        </div>
      </template>
      <div v-if="entry.data.value" class="space-y-5 p-6">
        <p class="text-body-lg">{{ entry.data.value.summary }}</p>
        <dl class="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-surface-low p-4 text-body-sm">
          <dt class="text-ink-variant">{{ t('logs.entity') }}</dt><dd class="mono text-right">{{ entry.data.value.entity_type ?? '—' }} {{ entry.data.value.entity_id ? `#${entry.data.value.entity_id}` : '' }}</dd>
          <dt class="text-ink-variant">{{ t('logs.connection') }}</dt><dd class="mono text-right">{{ entry.data.value.connection_id ? `#${entry.data.value.connection_id}` : '—' }}</dd>
          <template v-if="d.requested !== undefined"><dt class="text-ink-variant">{{ t('logs.requested') }}</dt><dd class="mono text-right">{{ formatNumber(d.requested) }}</dd></template>
          <template v-if="d.deleted_ids"><dt class="text-ink-variant">{{ t('logs.deleted') }}</dt><dd class="mono text-right text-success">{{ formatNumber(d.deleted_ids.length) }}</dd></template>
          <template v-if="d.failed && Array.isArray(d.failed)"><dt class="text-ink-variant">{{ t('logs.failedCount') }}</dt><dd class="mono text-right text-danger">{{ d.failed.length }}</dd></template>
          <template v-if="d.backup_file"><dt class="text-ink-variant">{{ t('logs.backup') }}</dt><dd class="mono break-all text-right">{{ d.backup_file }}</dd></template>
          <template v-if="d.endpoint"><dt class="text-ink-variant">Endpoint</dt><dd class="mono text-right">{{ d.endpoint }}</dd></template>
          <template v-if="d.password_storage"><dt class="text-ink-variant">{{ t('logs.passwordStorage') }}</dt><dd class="text-right text-success">{{ d.password_storage }}</dd></template>
        </dl>
        <div v-if="d.before && d.after" class="grid grid-cols-2 gap-3">
          <div class="rounded-lg bg-danger-soft/60 p-3"><p class="eyebrow mb-1 text-danger">{{ t('logs.before') }}</p><p v-for="(v, k) in d.before" :key="k" class="text-body-sm"><span class="mono text-muted">{{ k }}:</span> {{ v || '∅' }}</p></div>
          <div class="rounded-lg bg-success-soft/60 p-3"><p class="eyebrow mb-1 text-success">{{ t('logs.after') }}</p><p v-for="(v, k) in d.after" :key="k" class="text-body-sm"><span class="mono text-muted">{{ k }}:</span> {{ v || '∅' }}</p></div>
        </div>
        <div>
          <div class="mb-2 flex items-center justify-between"><p class="eyebrow">{{ t('logs.json') }}</p><button class="btn-ghost btn-sm" @click="copyJson"><span class="icon text-[16px]">content_copy</span>{{ t('common.copy') }}</button></div>
          <pre class="code-block max-h-[50vh]">{{ json }}</pre>
        </div>
        <RouterLink v-if="entry.data.value.entity_type === 'media' && entry.data.value.entity_id" :to="{ path: '/media', query: { id: entry.data.value.entity_id } }" class="btn-secondary btn-sm">
          <span class="icon text-[18px]">perm_media</span>{{ t('logs.openMedia') }}
        </RouterLink>
      </div>
    </BaseDrawer>

    <BaseModal :open="exportOpen" :title="t('logs.exportTitle')" icon="download" @close="exportOpen = false">
      <fieldset>
        <legend class="field-label">{{ t('csv.report.format') }}</legend>
        <div class="grid grid-cols-2 gap-3">
          <label v-for="f in (['csv', 'json'] as const)" :key="f" class="flex cursor-pointer items-center gap-3 rounded-lg border p-3" :class="exportFormat === f ? 'border-accent bg-accent-soft/60' : 'border-border'">
            <input v-model="exportFormat" type="radio" :value="f" class="accent-[rgb(var(--c-accent))]" />
            <span class="icon text-accent">{{ f === 'csv' ? 'table_view' : 'data_object' }}</span><span class="text-title-md uppercase">{{ f }}</span>
          </label>
        </div>
      </fieldset>
      <label class="mt-4 flex items-center gap-2"><input v-model="exportFiltered" type="checkbox" class="checkbox" />{{ t('logs.exportFiltered', { count: formatNumber(logs.data.value?.total ?? 0) }) }}</label>
      <label class="mt-2 flex items-center gap-2"><input v-model="includeDetails" type="checkbox" class="checkbox" />{{ t('logs.includeDetails') }}</label>
      <p class="mt-3 text-body-sm text-muted">{{ t('logs.exportNote') }}</p>
      <template #footer>
        <button class="btn-secondary" @click="exportOpen = false">{{ t('common.cancel') }}</button>
        <button class="btn-primary" @click="doExport"><span class="icon text-[18px]">download</span>{{ t('logs.export') }}</button>
      </template>
    </BaseModal>
  </div>
</template>
