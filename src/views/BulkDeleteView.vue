<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { api, download, errorMessage } from '@/api/client'
import type { BulkCriterion, Media } from '@/api/types'
import { useConnections } from '@/stores/connections'
import { useToasts } from '@/stores/toast'
import { useJob } from '@/composables/useJob'
import ProgressBar from '@/components/ui/ProgressBar.vue'
import { formatBytes, formatNumber } from '@/lib/format'
import PageHeader from '@/components/PageHeader.vue'
import NoConnection from '@/components/NoConnection.vue'
import BulkDeleteConfirm from '@/components/BulkDeleteConfirm.vue'
import DonutChart from '@/components/ui/DonutChart.vue'
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue'
import UsageScanPanel from '@/components/media/UsageScanPanel.vue'

const { t } = useI18n()
const connections = useConnections()
const toasts = useToasts()
const activeId = computed(() => connections.active?.id)

const criterion = ref<BulkCriterion>('duplicates')
const days = ref(90)
const kb = ref(500)
const counts = useQuery({
  queryKey: ['bulk-criteria', activeId, days, kb],
  queryFn: () => api.media.criteria(days.value, kb.value),
  enabled: computed(() => !!activeId.value),
})

// Criteria only delete media the last site usage scan did NOT find on the site,
// so nothing can be deleted before a scan has run.
const scanned = computed(() => !!counts.data.value?.usage_scanned_at)
const current = computed(() => (scanned.value ? counts.data.value?.criteria[criterion.value] : undefined))
const total = computed(() => counts.data.value?.total ?? 0)
const pct = computed(() => (total.value ? ((current.value?.count ?? 0) * 100) / total.value : 0))

const OPTIONS: { key: BulkCriterion; tone: string }[] = [
  { key: 'duplicates', tone: 'badge-warning' },
  { key: 'orphan', tone: 'badge-accent' },
  { key: 'no_alt', tone: 'badge-warning' },
  { key: 'older_than', tone: 'badge-accent' },
  { key: 'larger_than', tone: 'badge-accent' },
]

const confirmOpen = ref(false)
const preview = ref<Media[]>([])
const loadingPreview = ref(false)

// Duplicates: files whose size is unknown can only be "possible" duplicates until sizes are read.
const qc = useQueryClient()
const stats = useQuery({ queryKey: ['stats', activeId], queryFn: api.media.stats, enabled: computed(() => !!activeId.value) })
const dupJob = useJob((j) => {
  qc.invalidateQueries()
  if (j.status === 'done') toasts.success(t('dup.checkDone'), t('dup.checkDoneText', { found: formatNumber(j.result.sizes_found), likely: formatNumber(j.result.likely) }))
  else if (j.status === 'failed') toasts.error(t('dup.checkFailed'), j.message)
})
const dupChecking = computed(() => ['running', 'queued'].includes(dupJob.job.value?.status ?? ''))
async function checkSizes() {
  try {
    dupJob.follow(await api.media.duplicatesCheck())
  } catch (e) {
    toasts.error(t('dup.checkFailed'), errorMessage(e))
  }
}
async function openConfirm() {
  loadingPreview.value = true
  try {
    const p = await api.media.preview(criterion.value, days.value, kb.value)
    preview.value = p.items
    confirmOpen.value = true
  } catch (e) {
    toasts.error(t('common.error'), errorMessage(e))
  } finally {
    loadingPreview.value = false
  }
}

// Export exactly what the criterion would delete (always only files not found on the site).
const exportFilters = computed(() => {
  const safe = { usage: 'not_found' as const }
  switch (criterion.value) {
    case 'duplicates':
      return { ...safe, duplicates: 'likely' as const }
    case 'orphan':
      return { ...safe, orphan: 'orphan' as const }
    case 'no_alt':
      return { ...safe, alt_status: 'without' as const }
    default:
      return safe
  }
})
async function exportList() {
  // older_than / larger_than are not plain list filters, so export by explicit IDs.
  if (criterion.value === 'older_than' || criterion.value === 'larger_than') {
    const p = await api.media.preview(criterion.value, days.value, kb.value)
    download(api.media.exportUrl('csv', { ids: p.ids.join(',') || '0' }))
  } else download(api.media.exportUrl('csv', exportFilters.value))
}
const label = computed(() => t(`bulk.criterion.${criterion.value}`, { days: days.value, kb: kb.value }))
</script>

<template>
  <div>
    <PageHeader :eyebrow="t('bulk.eyebrow')" :title="t('nav.bulkDelete')">
      <template v-if="counts.data.value" #actions>
        <div class="card flex items-center gap-2 px-4 py-2 text-body-sm">
          <span class="icon text-[18px] text-muted">database</span>{{ t('bulk.inDb') }}
          <span class="mono font-semibold">{{ formatNumber(total) }}</span><span class="mono text-muted">({{ formatBytes(counts.data.value.total_bytes) }})</span>
        </div>
      </template>
    </PageHeader>

    <NoConnection v-if="connections.loaded && !connections.active" />
    <template v-else-if="connections.active">
      <div class="callout mb-6 flex items-start gap-3 border-l-warning bg-warning-soft">
        <span class="icon rounded-lg bg-warning/15 p-2 text-warning">warning</span>
        <div>
          <p class="text-title-md">⚠ {{ t('bulk.warningTitle') }}</p>
          <p class="mt-0.5 text-body-sm">{{ t('bulk.warningText') }}</p>
        </div>
      </div>

      <UsageScanPanel class="mb-6" />
      <div v-if="counts.data.value && !scanned" class="callout mb-6 flex items-start gap-3 border-l-accent">
        <span class="icon text-accent">lock</span>
        <p class="text-body-sm">{{ t('bulk.needsScan') }}</p>
      </div>

      <div class="grid gap-6 xl:grid-cols-5" :class="{ 'pointer-events-none opacity-50': counts.data.value && !scanned }" :aria-disabled="!scanned">
        <section class="card card-pad xl:col-span-3" :aria-label="t('bulk.chooseCriterion')">
          <div class="mb-4 flex items-center justify-between"><h2 class="text-title-lg">{{ t('bulk.chooseCriterion') }}</h2></div>
          <div v-if="counts.isLoading.value" class="space-y-3"><SkeletonBlock v-for="i in 4" :key="i" class="h-16" /></div>
          <div v-else role="radiogroup" class="space-y-3">
            <label
              v-for="o in OPTIONS"
              :key="o.key"
              class="flex cursor-pointer items-center gap-4 rounded-lg border px-4 py-3 transition-colors"
              :class="criterion === o.key ? 'border-accent bg-accent-soft/60' : 'border-border hover:bg-surface-low'"
            >
              <input v-model="criterion" type="radio" name="criterion" :value="o.key" class="h-4 w-4 accent-[rgb(var(--c-accent))]" />
              <span class="min-w-0 flex-1">
                <span class="flex flex-wrap items-center gap-2 text-title-md">
                  <template v-if="o.key === 'older_than'">
                    {{ t('bulk.olderThanA') }}
                    <select v-model.number="days" class="select mono w-24 py-1" @click.stop><option v-for="d in [30, 60, 90, 180, 365, 730]" :key="d" :value="d">{{ d }}</option></select>
                    {{ t('bulk.olderThanB') }}
                  </template>
                  <template v-else-if="o.key === 'larger_than'">
                    {{ t('bulk.largerThanA') }}
                    <select v-model.number="kb" class="select mono w-24 py-1" @click.stop><option v-for="k in [100, 250, 500, 1000, 2000]" :key="k" :value="k">{{ k }}</option></select>
                    KB
                  </template>
                  <template v-else>{{ t(`bulk.option.${o.key}`) }}</template>
                </span>
                <span v-if="o.key === 'orphan' || o.key === 'no_alt' || o.key === 'duplicates'" class="block text-body-sm text-ink-variant">{{ t(`bulk.optionHint.${o.key}`) }}</span>
                <span v-if="o.key === 'duplicates' && stats.data.value?.duplicates.unknown_size" class="mt-1 flex flex-wrap items-center gap-2 text-body-sm text-ink-variant" @click.prevent>
                  <span class="icon text-[14px]">help</span>{{ t('dup.unknownSize', { n: formatNumber(stats.data.value.duplicates.unknown_size), possible: formatNumber(stats.data.value.duplicates.possible) }) }}
                  <button class="btn-soft btn-sm" :disabled="dupChecking" @click.prevent.stop="checkSizes"><span class="icon text-[16px]" :class="{ 'animate-spin': dupChecking }">{{ dupChecking ? 'progress_activity' : 'straighten' }}</span>{{ t('dup.checkSizes') }}</button>
                </span>
                <ProgressBar v-if="o.key === 'duplicates' && dupChecking && dupJob.job.value" class="mt-2" :value="dupJob.job.value.percent" :label="t('dup.checkSizes')" />
                <span v-if="scanned && counts.data.value?.criteria[o.key].in_use" class="mt-1 flex items-center gap-1 text-body-sm text-success">
                  <span class="icon text-[14px]">shield</span>{{ t('bulk.protectedInUse', { n: formatNumber(counts.data.value.criteria[o.key].in_use) }) }}
                </span>
                <span v-if="scanned && counts.data.value?.criteria[o.key].unscanned" class="mt-0.5 flex items-center gap-1 text-body-sm text-muted">
                  <span class="icon text-[14px]">help</span>{{ t('bulk.protectedUnscanned', { n: formatNumber(counts.data.value.criteria[o.key].unscanned) }) }}
                </span>
              </span>
              <span :class="o.tone" class="mono text-[12px]">{{ scanned ? formatNumber(counts.data.value?.criteria[o.key].count) : '—' }}</span>
            </label>
            <RouterLink to="/media" class="flex items-center gap-4 rounded-lg border border-dashed border-border px-4 py-3 hover:bg-surface-low">
              <span class="icon text-accent">tune</span>
              <span class="flex-1"><span class="block text-title-md text-accent">{{ t('bulk.customFilter') }}</span><span class="text-body-sm text-ink-variant">{{ t('bulk.customFilterHint') }}</span></span>
              <span class="icon text-accent">arrow_forward</span>
            </RouterLink>
          </div>
        </section>

        <section class="card card-pad xl:col-span-2" aria-live="polite">
          <div class="flex items-center justify-between"><p class="eyebrow">{{ t('bulk.actionPreview') }}</p><span class="badge-danger">{{ t('bulk.permanent') }}</span></div>
          <div class="mt-4 flex items-center gap-5 rounded-lg bg-surface-low p-5">
            <DonutChart :value="pct" :size="96" :stroke="10" tone="danger" />
            <div>
              <p class="text-body-sm text-ink-variant">{{ t('bulk.estimatedImpact') }}</p>
              <p class="text-headline-sm">{{ t('bulk.willDelete', { count: formatNumber(current?.count ?? 0), size: formatBytes(current?.bytes ?? 0) }) }}</p>
            </div>
          </div>
          <dl class="mt-5 space-y-3 text-body-md">
            <div class="flex justify-between"><dt class="text-ink-variant">{{ t('bulk.selectedCriterion') }}</dt><dd class="mono">{{ label }}</dd></div>
            <div class="flex justify-between"><dt class="text-ink-variant">{{ t('bulk.remaining') }}</dt><dd class="mono">{{ formatNumber(total - (current?.count ?? 0)) }}</dd></div>
          </dl>
          <div class="mt-6 space-y-3">
            <button class="btn-soft w-full" :disabled="!current?.count" @click="exportList"><span class="icon">download</span>{{ t('bulk.exportFirst') }}</button>
            <button class="btn-danger w-full py-3 uppercase" :disabled="!current?.count || loadingPreview" @click="openConfirm">
              <span class="icon">delete_forever</span>{{ t('bulk.confirmAndDelete') }}
            </button>
          </div>
        </section>
      </div>
    </template>

    <BulkDeleteConfirm
      :open="confirmOpen"
      :count="current?.count ?? 0"
      :bytes="current?.bytes ?? 0"
      :preview="preview"
      :criterion="criterion"
      :days="days"
      :kb="kb"
      :label="label"
      @close="confirmOpen = false"
      @finished="counts.refetch()"
    />
  </div>
</template>
