<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { api, errorMessage } from '@/api/client'
import type { JobSnapshot } from '@/api/types'
import { useConnections } from '@/stores/connections'
import { useToasts } from '@/stores/toast'
import { useJob } from '@/composables/useJob'
import { formatBytes, formatDateTime, formatNumber, hostOf, timeAgo } from '@/lib/format'
import { actionIcon, statusBadge } from '@/lib/logs'
import PageHeader from '@/components/PageHeader.vue'
import NoConnection from '@/components/NoConnection.vue'
import JobProgressCard from '@/components/JobProgressCard.vue'
import DonutChart from '@/components/ui/DonutChart.vue'
import ProgressBar from '@/components/ui/ProgressBar.vue'
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue'
import EmptyState from '@/components/ui/EmptyState.vue'

const { t } = useI18n()
const connections = useConnections()
const toasts = useToasts()
const qc = useQueryClient()
const enabled = computed(() => !!connections.active)

const stats = useQuery({ queryKey: ['stats', computed(() => connections.active?.id)], queryFn: api.media.stats, enabled })
const logs = useQuery({ queryKey: ['logs', 'recent'], queryFn: () => api.logs.list({ per_page: 6 }), enabled })

const { job, follow, cancel } = useJob((j: JobSnapshot) => {
  qc.invalidateQueries()
  connections.load()
  if (j.status === 'done') toasts.success(t('dashboard.syncDone', { count: formatNumber(j.result.fetched ?? j.total) }))
  else if (j.status === 'failed') toasts.error(t('dashboard.syncFailed'), j.message)
})

// Resume following a sync that is already running (e.g. after navigation).
watch(
  () => stats.data.value?.sync_job,
  (j) => {
    if (j && j.status === 'running' && job.value?.id !== j.id) follow(j)
  },
  { immediate: true },
)

const syncing = computed(() => job.value?.status === 'running' || job.value?.status === 'queued')

async function startSync() {
  try {
    follow(await api.media.sync())
  } catch (e) {
    toasts.error(t('dashboard.syncFailed'), errorMessage(e))
  }
}

const s = computed(() => stats.data.value)
const noAltPct = computed(() => (s.value && s.value.images ? Math.round((s.value.without_alt * 100) / s.value.images) : 0))
const maxMime = computed(() => Math.max(1, ...(s.value?.by_mime.map((m) => m.count) ?? [1])))
const finishedJob = computed(() => (job.value && job.value.status !== 'running' ? job.value : null))
</script>

<template>
  <div>
    <PageHeader :eyebrow="t('dashboard.eyebrow')" :title="connections.active ? t('dashboard.title') : t('dashboard.titleEmpty')">
      <template v-if="connections.active" #subtitle>
        {{ connections.active.name }} · <span class="mono">{{ hostOf(connections.active.site_url) }}</span> ·
        {{ t('dashboard.lastSync', { when: timeAgo(connections.active.last_synced_at) }) }}
      </template>
      <template v-if="connections.active" #actions>
        <button class="btn-primary" :disabled="syncing" @click="startSync">
          <span class="icon" :class="{ 'animate-spin': syncing }">sync</span>{{ syncing ? t('dashboard.syncing') : t('dashboard.syncMedia') }}
        </button>
      </template>
    </PageHeader>

    <NoConnection v-if="connections.loaded && !connections.active" full />

    <template v-else-if="connections.active">
      <JobProgressCard v-if="job && syncing" class="mb-6" :job="job" :title="t('dashboard.syncTitle')" :show-feed="false" :cancel-hint="t('dashboard.syncCancelHint')" @cancel="cancel" />
      <div v-else-if="finishedJob?.status === 'done'" class="callout mb-6 flex flex-wrap items-center gap-3 border-l-success bg-success-soft">
        <span class="icon icon-fill text-success">check_circle</span>
        <p class="flex-1 text-body-md">
          <strong>{{ t('dashboard.syncDoneTitle') }}</strong>
          {{ t('dashboard.syncDoneText', { fetched: formatNumber(finishedJob.result.fetched), created: formatNumber(finishedJob.result.created), removed: formatNumber(finishedJob.result.removed), plugins: finishedJob.result.plugins ?? '—' }) }}
        </p>
        <span v-if="finishedJob.result.plugin_error" class="text-body-sm text-warning">{{ t('dashboard.pluginSyncWarning') }}</span>
      </div>

      <!-- Stat cards -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <template v-if="stats.isLoading.value">
          <SkeletonBlock v-for="i in 4" :key="i" class="h-36" />
        </template>
        <template v-else-if="s">
          <RouterLink to="/media" class="card card-pad block transition-colors hover:border-accent">
            <div class="flex items-start justify-between"><p class="eyebrow">{{ t('dashboard.totalMedia') }}</p><span class="icon rounded-lg bg-accent-soft p-1.5 text-accent">photo_library</span></div>
            <p class="mt-3 text-headline-lg">{{ formatNumber(s.total) }}</p>
            <p class="mt-1 text-body-sm text-ink-variant">{{ formatBytes(s.total_bytes) }} {{ t('dashboard.inLibrary') }}</p>
          </RouterLink>
          <RouterLink :to="{ path: '/media', query: { alt_status: 'without' } }" class="card card-pad block transition-colors hover:border-warning">
            <div class="flex items-start justify-between"><p class="eyebrow">{{ t('dashboard.withoutAlt') }}</p><span class="badge-warning">⚠ {{ noAltPct }}%</span></div>
            <p class="mt-3 flex items-baseline justify-between text-headline-lg">{{ formatNumber(s.without_alt) }}<span class="text-body-sm font-normal text-ink-variant">{{ t('dashboard.ofImages', { total: formatNumber(s.images) }) }}</span></p>
            <ProgressBar class="mt-3" :value="noAltPct" tone="warning" :label="t('dashboard.withoutAlt')" />
          </RouterLink>
          <RouterLink :to="{ path: '/media', query: { orphan: 'orphan' } }" class="card card-pad block transition-colors hover:border-danger">
            <div class="flex items-start justify-between"><p class="eyebrow">{{ t('dashboard.orphan') }}</p><span class="icon rounded-lg bg-danger-soft p-1.5 text-danger">hide_image</span></div>
            <p class="mt-3 flex items-baseline justify-between text-headline-lg">{{ formatNumber(s.orphan) }}<span class="mono text-ink-variant">~{{ formatBytes(s.orphan_bytes) }}</span></p>
            <p v-if="s.usage.scanned_at" class="mt-1 text-body-sm text-ink-variant">{{ t('dashboard.orphanScanned', { n: formatNumber(s.usage.unused_orphans) }) }}</p>
            <p v-else class="mt-1 text-body-sm text-warning">{{ t('dashboard.orphanUnscanned') }}</p>
          </RouterLink>
          <RouterLink to="/plugins" class="card card-pad block transition-colors hover:border-accent">
            <div class="flex items-start justify-between"><p class="eyebrow">{{ t('dashboard.activePlugins') }}</p><span class="icon rounded-lg bg-accent-soft p-1.5 text-accent">extension</span></div>
            <p class="mt-3 text-headline-lg">{{ formatNumber(s.plugins_active) }}</p>
            <p class="mt-1 text-body-sm text-ink-variant">{{ t('dashboard.pluginsTotal', { total: s.plugins_total }) }}</p>
          </RouterLink>
        </template>
      </div>

      <RouterLink
        v-if="s && s.duplicates.likely"
        :to="{ path: '/media', query: { duplicates: 'likely' } }"
        class="callout mt-6 flex flex-wrap items-center gap-3 border-l-warning hover:bg-surface-low"
      >
        <span class="icon text-warning">content_copy</span>
        <span class="flex-1 text-body-md">
          <strong>{{ t('dashboard.dupTitle', { n: formatNumber(s.duplicates.likely), size: formatBytes(s.duplicates.likely_bytes) }) }}</strong>
          {{ t('dashboard.dupText', { groups: formatNumber(s.duplicates.groups), possible: formatNumber(s.duplicates.possible) }) }}
        </span>
        <span class="icon text-muted">arrow_forward</span>
      </RouterLink>

      <div v-if="s && s.total === 0 && !syncing" class="card mt-6">
        <EmptyState icon="cloud_sync" :title="t('dashboard.emptyTitle')" :text="t('dashboard.emptyText')">
          <button class="btn-primary" @click="startSync"><span class="icon">sync</span>{{ t('dashboard.syncMedia') }}</button>
        </EmptyState>
      </div>

      <div class="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-5">
        <div class="space-y-6 xl:col-span-2">
          <section class="card card-pad">
            <div class="flex items-center justify-between"><h2 class="text-title-lg">{{ t('dashboard.quickActions') }}</h2></div>
            <div class="mt-4 space-y-3">
              <button class="flex w-full items-center gap-3 rounded-lg bg-accent px-4 py-3 text-left font-semibold text-white hover:bg-accent-hover disabled:opacity-60" :disabled="syncing" @click="startSync">
                <span class="icon">sync</span><span class="flex-1">{{ t('dashboard.syncMedia') }}</span><span class="icon">arrow_forward</span>
              </button>
              <RouterLink to="/csv-import" class="flex items-center gap-3 rounded-lg bg-surface-low px-4 py-3 font-semibold hover:bg-surface-container">
                <span class="icon text-accent">upload_file</span><span class="flex-1">{{ t('dashboard.uploadCsv') }}</span><span class="icon text-muted">arrow_forward</span>
              </RouterLink>
              <RouterLink to="/bulk-delete" class="flex items-center gap-3 rounded-lg bg-danger-soft px-4 py-3 font-semibold text-danger hover:brightness-95">
                <span class="icon">delete_sweep</span><span class="flex-1">{{ t('nav.bulkDelete') }}</span><span class="icon">arrow_forward</span>
              </RouterLink>
            </div>
          </section>

          <section v-if="s && s.total" class="card card-pad">
            <div class="flex items-center justify-between"><h2 class="text-title-lg">{{ t('dashboard.altCoverage') }}</h2><span class="mono text-muted">{{ s.alt_coverage_percent }}% / {{ noAltPct }}%</span></div>
            <div class="mt-4 flex items-center gap-6">
              <DonutChart :value="s.alt_coverage_percent ?? 0" :size="128" :label="t('dashboard.altCoverage')" />
              <ul class="space-y-2 text-body-md">
                <li class="flex items-center gap-2"><span class="h-2.5 w-2.5 rounded-full bg-accent" />{{ t('dashboard.withAlt') }}: <strong>{{ formatNumber(s.with_alt) }}</strong></li>
                <li class="flex items-center gap-2"><span class="h-2.5 w-2.5 rounded-full bg-warning" />{{ t('dashboard.withoutAlt') }}: <strong>{{ formatNumber(s.without_alt) }}</strong></li>
                <li class="flex items-center gap-2"><span class="h-2.5 w-2.5 rounded-full bg-danger" />{{ t('dashboard.orphan') }}: <strong>{{ formatNumber(s.orphan) }}</strong></li>
              </ul>
            </div>
          </section>

          <section v-if="s && s.by_mime.length" class="card card-pad">
            <h2 class="text-title-lg">{{ t('dashboard.byType') }}</h2>
            <ul class="mt-4 space-y-3">
              <li v-for="m in s.by_mime" :key="m.mime_type">
                <RouterLink :to="{ path: '/media', query: { mime_type: m.mime_type } }" class="group block">
                  <div class="mb-1 flex justify-between text-body-sm"><span class="mono group-hover:text-accent">{{ m.mime_type }}</span><span class="text-ink-variant">{{ formatNumber(m.count) }} · {{ formatBytes(m.bytes) }}</span></div>
                  <ProgressBar :value="(m.count * 100) / maxMime" :label="m.mime_type" />
                </RouterLink>
              </li>
            </ul>
          </section>
        </div>

        <section class="card card-pad xl:col-span-3">
          <div class="flex items-start justify-between gap-3">
            <div><h2 class="text-title-lg">{{ t('dashboard.recentActivity') }}</h2><p class="text-body-sm text-ink-variant">{{ t('dashboard.recentActivityText') }}</p></div>
            <RouterLink to="/logs" class="flex items-center gap-1 text-body-sm font-semibold text-accent hover:underline">{{ t('nav.logs') }}<span class="icon text-[16px]">arrow_forward</span></RouterLink>
          </div>
          <div v-if="logs.isLoading.value" class="mt-4 space-y-3"><SkeletonBlock v-for="i in 4" :key="i" class="h-14" /></div>
          <EmptyState v-else-if="!logs.data.value?.items.length" icon="manage_search" :title="t('dashboard.noActivity')" :text="t('dashboard.noActivityText')" />
          <ul v-else class="mt-4 space-y-2">
            <li v-for="l in logs.data.value.items" :key="l.id">
              <RouterLink :to="{ path: '/logs', query: { id: l.id } }" class="flex items-center gap-3 rounded-lg bg-surface-low px-4 py-3 hover:bg-surface-container">
                <span class="mono hidden w-36 shrink-0 text-ink-variant sm:block">{{ formatDateTime(l.created_at) }}</span>
                <span class="icon text-[18px] text-ink-variant">{{ actionIcon(l.action) }}</span>
                <span class="min-w-0 flex-1 truncate text-body-md">{{ l.summary }}</span>
                <span :class="statusBadge(l.status)">{{ t(`logs.status.${l.status}`) }}</span>
              </RouterLink>
            </li>
          </ul>
          <p v-if="s" class="mono mt-6 flex justify-between border-t border-border pt-4 text-muted">
            <span>{{ t('dashboard.lastSync', { when: formatDateTime(s.last_synced_at) }) }}</span>
          </p>
        </section>
      </div>
    </template>
  </div>
</template>
