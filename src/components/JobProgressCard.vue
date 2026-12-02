<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { JobSnapshot } from '@/api/types'
import { formatNumber } from '@/lib/format'
import ProgressBar from '@/components/ui/ProgressBar.vue'

/** Live progress panel shared by sync, bulk delete and CSV execution. */
const props = withDefaults(defineProps<{ job: JobSnapshot; title: string; cancellable?: boolean; cancelHint?: string; showFeed?: boolean }>(), {
  cancellable: true,
  showFeed: true,
})
const emit = defineEmits<{ cancel: [] }>()
const { t } = useI18n()

const running = computed(() => props.job.status === 'running' || props.job.status === 'queued')
const tone = computed(() =>
  props.job.status === 'failed' ? 'danger' : props.job.status === 'done' && !props.job.failed ? 'success' : props.job.failed ? 'warning' : 'accent',
)
const pending = computed(() => Math.max(0, props.job.total - props.job.processed))
const feed = computed(() => [...props.job.recent].reverse().slice(0, 12))
</script>

<template>
  <section class="card card-pad" aria-live="polite">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-3">
        <span v-if="running" class="icon animate-spin text-accent">progress_activity</span>
        <span v-else-if="job.status === 'done'" class="icon icon-fill text-success">check_circle</span>
        <span v-else-if="job.status === 'cancelled'" class="icon icon-fill text-warning">pause_circle</span>
        <span v-else class="icon icon-fill text-danger">error</span>
        <div>
          <h3 class="text-title-lg">{{ title }}</h3>
          <p class="text-body-sm text-ink-variant">{{ t(`job.status.${job.status}`) }}<template v-if="job.message"> · {{ job.message }}</template></p>
        </div>
      </div>
      <div class="flex items-center gap-3">
        <span class="mono text-ink">{{ formatNumber(job.processed) }}/{{ formatNumber(job.total) }} ({{ job.percent }}%)</span>
        <button v-if="cancellable && running" class="btn-secondary btn-sm" :title="cancelHint" @click="emit('cancel')">
          <span class="icon text-[18px]">stop_circle</span>{{ t('job.cancel') }}
        </button>
      </div>
    </div>
    <ProgressBar class="mt-4" :value="job.percent" :tone="tone" height="h-3" :indeterminate="running && job.total === 0" :label="title" />
    <p v-if="job.current" class="mono mt-3 truncate text-ink-variant">{{ t('job.current') }}: {{ job.current }}</p>
    <p v-if="cancelHint && running" class="mt-1 text-body-sm text-muted">{{ cancelHint }}</p>

    <div class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div class="rounded-lg bg-success-soft px-3 py-2"><p class="eyebrow text-success">{{ t('job.succeeded') }}</p><p class="text-title-lg text-success">{{ formatNumber(job.succeeded) }}</p></div>
      <div class="rounded-lg bg-danger-soft px-3 py-2"><p class="eyebrow text-danger">{{ t('job.failed') }}</p><p class="text-title-lg text-danger">{{ formatNumber(job.failed) }}</p></div>
      <div class="rounded-lg bg-surface-low px-3 py-2"><p class="eyebrow">{{ t('job.skipped') }}</p><p class="text-title-lg">{{ formatNumber(job.skipped) }}</p></div>
      <div class="rounded-lg bg-surface-low px-3 py-2"><p class="eyebrow">{{ t('job.pending') }}</p><p class="text-title-lg">{{ formatNumber(pending) }}</p></div>
    </div>

    <div v-if="showFeed && feed.length" class="code-block mt-4 max-h-56 space-y-0.5">
      <div v-for="(r, i) in feed" :key="i" class="flex gap-2">
        <span :class="r.ok === true ? 'text-green-400' : r.ok === false ? 'text-red-400' : 'text-slate-400'">{{ r.ok === true ? '✓' : r.ok === false ? '✗' : '–' }}</span>
        <span>{{ r.label }}</span>
        <span v-if="r.error" class="truncate text-red-300">{{ r.error }}</span>
      </div>
    </div>
    <slot />
  </section>
</template>
