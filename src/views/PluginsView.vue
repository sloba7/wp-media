<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/vue-query'
import { api, errorMessage } from '@/api/client'
import { useConnections } from '@/stores/connections'
import { useToasts } from '@/stores/toast'
import { useJob } from '@/composables/useJob'
import { copyText, timeAgo } from '@/lib/format'
import PageHeader from '@/components/PageHeader.vue'
import NoConnection from '@/components/NoConnection.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue'

const { t } = useI18n()
const connections = useConnections()
const toasts = useToasts()
const qc = useQueryClient()
const activeId = computed(() => connections.active?.id)

const search = ref('')
const status = ref<'active' | 'inactive' | 'all'>('active')
const sort = ref<'name' | 'version' | 'author'>('name')
const order = ref<'asc' | 'desc'>('asc')
const params = computed(() => ({ search: search.value, status: status.value, sort: sort.value, order: order.value }))

const plugins = useQuery({
  queryKey: ['plugins', activeId, params],
  queryFn: () => api.plugins.list(params.value),
  enabled: computed(() => !!activeId.value),
  placeholderData: keepPreviousData,
})

const { job, follow } = useJob((j) => {
  qc.invalidateQueries({ queryKey: ['plugins'] })
  qc.invalidateQueries({ queryKey: ['stats'] })
  j.status === 'done'
    ? toasts.success(t('plugins.refreshed', { count: j.result.plugins }))
    : toasts.error(t('plugins.refreshFailed'), j.message)
})
const refreshing = computed(() => job.value?.status === 'running' || job.value?.status === 'queued')
async function refresh() {
  try {
    follow(await api.plugins.sync())
  } catch (e) {
    toasts.error(t('plugins.refreshFailed'), errorMessage(e))
  }
}
async function copy(slug: string) {
  if (await copyText(slug)) toasts.info(t('plugins.slugCopied'), slug)
}
const initials = (name: string | null) => (name ?? '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
</script>

<template>
  <div>
    <PageHeader :eyebrow="t('plugins.eyebrow')" :title="t('plugins.title')">
      <template v-if="plugins.data.value" #subtitle>
        {{ t('plugins.summary', { active: plugins.data.value.counts.active, total: plugins.data.value.counts.total }) }} ·
        {{ t('plugins.lastSync', { when: timeAgo(plugins.data.value.last_synced_at) }) }}
      </template>
      <template v-if="connections.active" #actions>
        <button class="btn-primary" :disabled="refreshing" @click="refresh"><span class="icon" :class="{ 'animate-spin': refreshing }">sync</span>{{ t('plugins.refresh') }}</button>
      </template>
    </PageHeader>

    <NoConnection v-if="connections.loaded && !connections.active" />
    <template v-else-if="connections.active">
      <div class="callout mb-4 flex items-start gap-3 border-l-accent">
        <span class="icon text-accent">info</span>
        <p class="text-body-sm text-ink-variant">{{ t('plugins.readOnly') }}</p>
      </div>

      <div class="card mb-4 flex flex-wrap items-center gap-3 p-4">
        <label class="relative min-w-[240px] flex-1">
          <span class="sr-only">{{ t('plugins.search') }}</span>
          <span class="icon pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-muted">search</span>
          <input v-model="search" type="search" class="input pl-9" :placeholder="t('plugins.search')" />
        </label>
        <div class="flex rounded-lg border border-border p-0.5" role="group" :aria-label="t('plugins.statusFilter')">
          <button v-for="s in (['active', 'inactive', 'all'] as const)" :key="s" class="rounded-md px-3 py-1.5 text-body-sm" :class="status === s ? 'bg-surface-low font-semibold text-ink' : 'text-ink-variant'" :aria-pressed="status === s" @click="status = s">
            {{ t(`plugins.status.${s}`) }}<template v-if="plugins.data.value && s !== 'all'"> ({{ plugins.data.value.counts[s] }})</template>
          </button>
        </div>
        <label class="flex items-center gap-2 text-body-sm text-ink-variant">{{ t('plugins.sortBy') }}
          <select v-model="sort" class="select w-36 py-1.5"><option value="name">{{ t('plugins.sort.name') }}</option><option value="version">{{ t('plugins.sort.version') }}</option><option value="author">{{ t('plugins.sort.author') }}</option></select>
        </label>
        <button class="icon-btn border border-border" :aria-label="t('plugins.toggleOrder')" @click="order = order === 'asc' ? 'desc' : 'asc'"><span class="icon text-[18px]">{{ order === 'asc' ? 'arrow_upward' : 'arrow_downward' }}</span></button>
      </div>

      <div v-if="plugins.isLoading.value" class="grid gap-3 lg:grid-cols-2"><SkeletonBlock v-for="i in 6" :key="i" class="h-28" /></div>
      <div v-else-if="plugins.isError.value" class="card"><EmptyState icon="error" :title="t('plugins.loadFailed')" :text="errorMessage(plugins.error.value)" /></div>
      <div v-else-if="!plugins.data.value?.items.length" class="card">
        <EmptyState icon="extension_off" :title="plugins.data.value?.counts.total ? t('plugins.noMatch') : t('plugins.empty')" :text="plugins.data.value?.counts.total ? '' : t('plugins.emptyText')">
          <button v-if="!plugins.data.value?.counts.total" class="btn-primary" @click="refresh"><span class="icon">sync</span>{{ t('plugins.refresh') }}</button>
        </EmptyState>
      </div>
      <ul v-else class="grid gap-3 lg:grid-cols-2">
        <li v-for="p in plugins.data.value.items" :key="p.id" class="card flex gap-4 p-5">
          <span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-title-md text-accent">{{ initials(p.name) }}</span>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="text-title-lg">{{ p.name }}</h3>
              <span class="mono text-muted">{{ p.version }}</span>
              <span :class="p.status === 'active' ? 'badge-success' : 'badge-neutral'" class="ml-auto">{{ t(`plugins.status.${p.status ?? 'inactive'}`) }}</span>
            </div>
            <p class="text-body-sm text-ink-variant">{{ p.author }}</p>
            <p class="mt-1 line-clamp-2 text-body-sm">{{ p.description }}</p>
            <div class="mt-3 flex flex-wrap items-center gap-3">
              <button class="mono flex items-center gap-1 rounded bg-surface-low px-2 py-0.5 text-ink-variant hover:text-ink" :title="t('plugins.copySlug')" @click="copy(p.plugin_slug)">
                {{ p.plugin_slug }}<span class="icon text-[14px]">content_copy</span>
              </button>
              <a v-if="p.wordpress_org_url" :href="p.wordpress_org_url" target="_blank" rel="noopener" class="flex items-center gap-1 text-body-sm font-semibold text-accent hover:underline">
                wordpress.org<span class="icon text-[14px]">open_in_new</span>
              </a>
            </div>
          </div>
        </li>
      </ul>
    </template>
  </div>
</template>
