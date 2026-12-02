<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQueryClient } from '@tanstack/vue-query'
import { api, errorMessage } from '@/api/client'
import type { BulkCriterion, JobSnapshot, Media } from '@/api/types'
import { useJob } from '@/composables/useJob'
import { formatBytes, formatNumber, shortUrl } from '@/lib/format'
import BaseModal from '@/components/ui/BaseModal.vue'
import JobProgressCard from '@/components/JobProgressCard.vue'

/**
 * 3-step confirmation (spec 2.5):
 * 1. "Are you sure? N images will be deleted"  2. type DELETE  3. live progress.
 */
const props = defineProps<{
  open: boolean
  count: number
  bytes: number
  preview: Media[]
  ids?: number[]
  criterion?: BulkCriterion
  days?: number
  kb?: number
  label: string
}>()
const emit = defineEmits<{ close: []; finished: [JobSnapshot] }>()
const { t } = useI18n()
const qc = useQueryClient()
const step = ref<1 | 2 | 3>(1)
const typed = ref('')
const error = ref<string | null>(null)
const starting = ref(false)

const { job, follow, cancel } = useJob((j) => {
  qc.invalidateQueries()
  emit('finished', j)
})

// Manual selections: which selected items were found on the site (skipped unless included).
const inUse = ref<number[]>([])
const unscanned = ref<number[]>([])
const includeInUse = ref(false)

watch(
  () => props.open,
  async (o) => {
    if (o) {
      step.value = 1
      typed.value = ''
      error.value = null
      includeInUse.value = false
      inUse.value = []
      unscanned.value = []
      if (props.ids?.length) {
        try {
          const s = await api.media.usageSummary(props.ids)
          inUse.value = s.in_use
          unscanned.value = s.unscanned
        } catch {
          /* the server enforces the protection anyway */
        }
      }
    }
  },
)

const effectiveCount = computed(() => (props.ids && !includeInUse.value ? props.count - inUse.value.length : props.count))
const running = computed(() => step.value === 3 && job.value && !['done', 'failed', 'cancelled'].includes(job.value.status))

async function confirm() {
  if (typed.value !== 'DELETE') return
  starting.value = true
  error.value = null
  try {
    const snap = await api.media.bulkDelete({
      ids: props.ids,
      criterion: props.ids ? undefined : props.criterion,
      days: props.days,
      kb: props.kb,
      confirm: 'DELETE',
      include_in_use: props.ids ? includeInUse.value : undefined,
    })
    step.value = 3
    follow(snap)
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    starting.value = false
  }
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="step === 3 ? t('bulk.progressTitle') : t('bulk.confirmTitle')"
    size="lg"
    icon="delete_forever"
    tone="danger"
    :dismissible="!running"
    @close="emit('close')"
  >
    <ol class="mb-5 flex gap-2" :aria-label="t('bulk.steps')">
      <li v-for="n in 3" :key="n" class="flex flex-1 items-center gap-2">
        <span class="flex h-6 w-6 items-center justify-center rounded-full text-label-sm" :class="n < step ? 'bg-success text-white' : n === step ? 'bg-danger text-white' : 'bg-surface-container text-muted'">
          <span v-if="n < step" class="icon text-[14px]">check</span><template v-else>{{ n }}</template>
        </span>
        <span class="text-body-sm" :class="n === step ? 'font-semibold text-ink' : 'text-muted'">{{ t(`bulk.step${n}`) }}</span>
      </li>
    </ol>

    <template v-if="step === 1">
      <p class="text-title-lg">{{ t('bulk.areYouSure', { count: formatNumber(effectiveCount) }) }}</p>
      <p class="mt-1 text-body-md text-ink-variant">{{ t('bulk.summary', { label, size: formatBytes(bytes) }) }}</p>
      <div v-if="inUse.length" class="callout mt-4 border-l-success bg-success-soft">
        <p class="flex items-center gap-2 text-title-md"><span class="icon text-success">shield</span>{{ t('bulk.selectionInUse', { n: inUse.length }) }}</p>
        <p class="mono mt-1 text-ink-variant">#{{ inUse.slice(0, 12).join(', #') }}{{ inUse.length > 12 ? ' …' : '' }}</p>
        <label class="mt-2 flex items-center gap-2 text-body-sm text-danger">
          <input v-model="includeInUse" type="checkbox" class="checkbox" />{{ t('bulk.includeInUse') }}
        </label>
      </div>
      <p v-if="unscanned.length" class="mt-3 flex items-center gap-2 text-body-sm text-warning">
        <span class="icon text-[18px]">help</span>{{ t('bulk.selectionUnscanned', { n: unscanned.length }) }}
      </p>
      <div class="mt-4 max-h-64 overflow-y-auto rounded-lg border border-border">
        <table class="table">
          <tbody>
            <tr v-for="m in preview.slice(0, 50)" :key="m.id">
              <td class="w-12 py-2"><img v-if="m.thumbnail_url" :src="m.thumbnail_url" alt="" class="h-8 w-8 rounded object-cover" loading="lazy" /></td>
              <td class="mono py-2">#{{ m.id }}</td>
              <td class="mono max-w-[280px] truncate py-2 text-ink-variant">{{ shortUrl(m.source_url) }}</td>
              <td class="py-2 text-right text-body-sm">{{ formatBytes(m.file_size_bytes) }}</td>
            </tr>
          </tbody>
        </table>
        <p v-if="count > 50" class="border-t border-border px-4 py-2 text-body-sm text-muted">{{ t('bulk.andMore', { count: formatNumber(count - 50) }) }}</p>
      </div>
    </template>

    <template v-else-if="step === 2">
      <div class="callout border-l-danger bg-danger-soft">
        <p class="text-title-md text-danger">{{ t('bulk.irreversible') }}</p>
        <p class="mt-1 text-body-sm">{{ t('bulk.irreversibleText') }}</p>
      </div>
      <label class="mt-5 block">
        <span class="field-label">{{ t('bulk.typeDelete') }}</span>
        <input v-model="typed" class="input mono" autocomplete="off" spellcheck="false" placeholder="DELETE" autofocus @keydown.enter="confirm" />
      </label>
      <p v-if="error" class="mt-2 text-body-sm text-danger">{{ error }}</p>
    </template>

    <JobProgressCard v-else-if="job" :job="job" :title="t('bulk.deleting')" :cancel-hint="t('bulk.cancelHint')" class="border-0 p-0" @cancel="cancel">
      <div v-if="job.errors.length" class="mt-4">
        <p class="text-title-md text-danger">{{ t('bulk.errors', { count: job.failed }) }}</p>
        <ul class="mono mt-2 max-h-32 overflow-y-auto text-ink-variant">
          <li v-for="(e, i) in job.errors" :key="i">{{ e.label }} — {{ e.error }}</li>
        </ul>
      </div>
      <p v-if="job.result.backup_file" class="mt-3 text-body-sm text-ink-variant">
        <span class="icon text-[16px] align-middle">backup</span> {{ t('bulk.backupSaved', { file: job.result.backup_file }) }}
      </p>
    </JobProgressCard>

    <template #footer>
      <template v-if="step === 1">
        <button class="btn-secondary" @click="emit('close')">{{ t('common.cancel') }}</button>
        <button class="btn-danger" :disabled="effectiveCount <= 0" @click="step = 2">{{ t('common.continue') }}<span class="icon text-[18px]">arrow_forward</span></button>
      </template>
      <template v-else-if="step === 2">
        <button class="btn-secondary" @click="step = 1">{{ t('common.back') }}</button>
        <button class="btn-danger" :disabled="typed !== 'DELETE' || starting || effectiveCount <= 0" @click="confirm">
          <span class="icon text-[18px]">delete_forever</span>{{ t('bulk.confirmDelete', { count: formatNumber(effectiveCount) }) }}
        </button>
      </template>
      <template v-else>
        <RouterLink v-if="job?.result.audit_log_id && !running" :to="{ path: '/logs', query: { id: job.result.audit_log_id } }" class="btn-secondary" @click="emit('close')">{{ t('bulk.viewLog') }}</RouterLink>
        <button class="btn-primary" :disabled="!!running" @click="emit('close')">{{ running ? t('bulk.inProgress') : t('common.done') }}</button>
      </template>
    </template>
  </BaseModal>
</template>
