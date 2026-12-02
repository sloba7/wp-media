<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { api, errorMessage } from '@/api/client'
import { useConnections } from '@/stores/connections'
import { useToasts } from '@/stores/toast'
import { useJob } from '@/composables/useJob'
import { formatDateTime, formatNumber, timeAgo } from '@/lib/format'
import ProgressBar from '@/components/ui/ProgressBar.vue'

/** Status of the site usage scan + start button + live progress. */
withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })
const { t } = useI18n()
const connections = useConnections()
const toasts = useToasts()
const qc = useQueryClient()
const activeId = computed(() => connections.active?.id)

const status = useQuery({ queryKey: ['usage-scan', activeId], queryFn: api.media.usageScanStatus, enabled: computed(() => !!activeId.value) })

const { job, follow, cancel } = useJob((j) => {
  qc.invalidateQueries()
  if (j.status === 'done')
    toasts.success(t('usage.scanDone'), t('usage.scanDoneText', { pages: formatNumber(j.result.pages), inUse: formatNumber(j.result.media_in_use), notFound: formatNumber(j.result.media_not_found) }))
  else if (j.status === 'failed') toasts.error(t('usage.scanFailed'), j.message)
  else if (j.status === 'cancelled') toasts.info(t('usage.scanStopped'))
})
watch(
  () => status.data.value?.job,
  (j) => j && j.status === 'running' && job.value?.id !== j.id && follow(j),
  { immediate: true },
)
const running = computed(() => job.value?.status === 'running' || job.value?.status === 'queued')
const info = computed(() => status.data.value?.info)
const scannedAt = computed(() => status.data.value?.scanned_at)

async function start() {
  try {
    follow(await api.media.usageScan())
  } catch (e) {
    toasts.error(t('usage.scanFailed'), errorMessage(e))
  }
}
</script>

<template>
  <section class="card p-4" aria-live="polite">
    <div class="flex flex-wrap items-center gap-3">
      <span class="icon rounded-lg p-2" :class="scannedAt ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning'">travel_explore</span>
      <div class="min-w-0 flex-1">
        <p class="text-title-md">{{ t('usage.title') }}</p>
        <p v-if="running" class="text-body-sm text-ink-variant">{{ t('usage.scanning', { done: formatNumber(job!.processed), total: formatNumber(job!.total) }) }}</p>
        <p v-else-if="scannedAt && info" class="text-body-sm text-ink-variant">
          {{ t('usage.lastScan', { when: timeAgo(scannedAt), pages: formatNumber(info.pages) }) }} ·
          <span class="text-success">{{ t('usage.inUseCount', { n: formatNumber(info.media_in_use) }) }}</span> ·
          {{ t('usage.notFoundCount', { n: formatNumber(info.media_not_found) }) }}
        </p>
        <p v-else class="text-body-sm text-warning">{{ t('usage.neverScanned') }}</p>
      </div>
      <button v-if="running" class="btn-secondary btn-sm" @click="cancel"><span class="icon text-[18px]">stop_circle</span>{{ t('job.cancel') }}</button>
      <button v-else class="btn-sm" :class="scannedAt ? 'btn-secondary' : 'btn-primary'" @click="start">
        <span class="icon text-[18px]">travel_explore</span>{{ scannedAt ? t('usage.rescan') : t('usage.scan') }}
      </button>
    </div>
    <template v-if="running && job">
      <ProgressBar class="mt-3" :value="job.percent" :indeterminate="!job.total" :label="t('usage.title')" />
      <p class="mono mt-2 truncate text-muted">{{ job.current }}</p>
    </template>
    <div v-if="!running && info?.pages_failed" class="mt-3 rounded-lg bg-warning-soft px-3 py-2 text-body-sm text-warning">
      {{ t('usage.pagesFailed', { n: info.pages_failed }) }}
    </div>
    <details v-if="!compact" class="mt-3 text-body-sm text-ink-variant">
      <summary class="cursor-pointer select-none text-accent">{{ t('usage.howTitle') }}</summary>
      <p class="mt-2">{{ t('usage.how') }}</p>
      <p class="mt-1">{{ t('usage.limits') }}</p>
      <p v-if="info" class="mono mt-1 text-muted">{{ formatDateTime(info.started_at) }} → {{ formatDateTime(info.finished_at) }} · {{ info.sitemaps }} sitemaps</p>
    </details>
  </section>
</template>
