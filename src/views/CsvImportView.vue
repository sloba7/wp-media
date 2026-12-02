<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { api, download, errorMessage } from '@/api/client'
import type { CsvJobDetail, CsvRow } from '@/api/types'
import { useConnections } from '@/stores/connections'
import { useToasts } from '@/stores/toast'
import { useJob } from '@/composables/useJob'
import { copyText, formatBytes, formatDateTime, formatNumber, hostOf } from '@/lib/format'
import PageHeader from '@/components/PageHeader.vue'
import NoConnection from '@/components/NoConnection.vue'
import JobProgressCard from '@/components/JobProgressCard.vue'
import ReportModal from '@/components/csv/ReportModal.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PaginationBar from '@/components/ui/PaginationBar.vue'
import ProgressBar from '@/components/ui/ProgressBar.vue'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const connections = useConnections()
const toasts = useToasts()
const qc = useQueryClient()
const activeId = computed(() => connections.active?.id)

type Step = 0 | 1 | 2 | 3 | 4 // 0 = overview/history
const step = ref<Step>(0)
const jobId = ref<string | null>((route.query.job as string) ?? null)
const detail = ref<CsvJobDetail | null>(null)

const history = useQuery({ queryKey: ['csv-jobs', activeId], queryFn: api.csv.jobs, enabled: computed(() => !!activeId.value) })
const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings.get })

watch(jobId, (id) => router.replace({ query: id ? { job: id } : {} }))

async function loadDetail() {
  if (!jobId.value) return
  detail.value = await api.csv.job(jobId.value)
}

// ---------------------------------------------------------------- step 1: upload
const file = ref<File | null>(null)
const dragOver = ref(false)
const uploading = ref(false)
const uploadPct = ref(0)
const uploadError = ref<string | null>(null)
const fileInput = ref<HTMLInputElement>()

function pick(f: File | undefined | null) {
  uploadError.value = null
  if (!f) return
  const max = settings.data.value?.limits.csv_max_bytes ?? 10 * 1024 * 1024
  if (!f.name.toLowerCase().endsWith('.csv')) uploadError.value = t('csv.errNotCsv')
  else if (f.size > max) uploadError.value = t('csv.errTooBig', { size: formatBytes(max) })
  else file.value = f
}
function onDrop(e: DragEvent) {
  dragOver.value = false
  pick(e.dataTransfer?.files?.[0])
}

async function upload() {
  if (!file.value) return
  uploading.value = true
  uploadError.value = null
  try {
    const res = await api.csv.upload(file.value, (p) => (uploadPct.value = p))
    jobId.value = res.id
    step.value = 2
    validation.follow(res.validation_job)
    qc.invalidateQueries({ queryKey: ['csv-jobs'] })
  } catch (e) {
    uploadError.value = errorMessage(e)
  } finally {
    uploading.value = false
  }
}

// ---------------------------------------------------------------- step 2: validation
const validation = useJob(async (j) => {
  await loadDetail()
  if (j.status === 'failed') toasts.error(t('csv.validationFailed'), j.message)
})
const showInvalid = ref(true)
const invalidRows = computed(() => detail.value?.rows.filter((r) => !r.is_valid) ?? [])
const validRows = computed(() => detail.value?.rows.filter((r) => r.is_valid) ?? [])
const validating = computed(() => validation.job.value?.status === 'running' || detail.value?.status === 'validating')

// ---------------------------------------------------------------- step 3: review
const chosen = ref(new Set<string>())
const skipExisting = ref(true)
const reviewSearch = ref('')
const reviewPage = ref(1)
const reviewPerPage = ref(10)
watch(validRows, (rows) => (chosen.value = new Set(rows.map((r) => r.id))))
const reviewFiltered = computed(() => {
  const q = reviewSearch.value.trim().toLowerCase()
  return q
    ? validRows.value.filter((r) => `${r.category_id} ${r.category_name} ${r.alt_text} ${r.google_storage_url}`.toLowerCase().includes(q))
    : validRows.value
})
const reviewPageRows = computed(() => reviewFiltered.value.slice((reviewPage.value - 1) * reviewPerPage.value, reviewPage.value * reviewPerPage.value))
const withImage = computed(() => validRows.value.filter((r) => chosen.value.has(r.id) && r.category_has_image).length)
const toRun = computed(() => (skipExisting.value ? chosen.value.size - withImage.value : chosen.value.size))
function toggleRow(id: string) {
  const s = new Set(chosen.value)
  s.has(id) ? s.delete(id) : s.add(id)
  chosen.value = s
}
const allChosen = computed(() => validRows.value.length > 0 && chosen.value.size === validRows.value.length)
function toggleAll() {
  chosen.value = allChosen.value ? new Set() : new Set(validRows.value.map((r) => r.id))
}
const estimate = computed(() => Math.max(5, Math.round(toRun.value * 1.1)))

// ---------------------------------------------------------------- step 4: execution
const confirmOpen = ref(false)
const starting = ref(false)
const execution = useJob(async (j) => {
  await loadDetail()
  qc.invalidateQueries()
  if (j.status === 'done') toasts.success(t('csv.doneToast', { ok: j.succeeded, total: j.total }))
  else if (j.status === 'failed') toasts.error(t('csv.execFailed'), j.message)
})
async function execute() {
  if (!jobId.value) return
  starting.value = true
  try {
    const allSelected = chosen.value.size === validRows.value.length
    const snap = await api.csv.execute(jobId.value, { row_ids: allSelected ? undefined : [...chosen.value], skip_existing: skipExisting.value })
    confirmOpen.value = false
    step.value = 4
    execution.follow(snap)
  } catch (e) {
    toasts.error(t('csv.execFailed'), errorMessage(e))
  } finally {
    starting.value = false
  }
}
function retryFailed() {
  // Only the rows that failed; already uploaded rows are not sent again.
  chosen.value = new Set(validRows.value.filter((r) => r.status === 'failed').map((r) => r.id))
  skipExisting.value = false
  step.value = 3
}
async function cancelExecution() {
  if (jobId.value) await api.csv.cancel(jobId.value)
}
const execRunning = computed(() => ['running', 'queued'].includes(execution.job.value?.status ?? ''))
const reportOpen = ref(false)
const reportFormat = ref<'csv' | 'json'>('csv')
function openReport(f: 'csv' | 'json') {
  reportFormat.value = f
  reportOpen.value = true
}

// ---------------------------------------------------------------- navigation / resume
function newImport() {
  jobId.value = null
  detail.value = null
  file.value = null
  uploadPct.value = 0
  validation.stop()
  execution.stop()
  validation.job.value = null
  execution.job.value = null
  step.value = 1
}

async function openJob(id: string) {
  jobId.value = id
  await loadDetail()
  const d = detail.value
  if (!d) return
  const live = d.live
  if (d.status === 'validating') {
    step.value = 2
    validation.follow(live ?? `${id}:validate`)
  } else if (d.status === 'processing') {
    step.value = 4
    execution.follow(live ?? `${id}:execute`)
  } else if (['done', 'cancelled'].includes(d.status) && d.processed_rows > 0) {
    step.value = 4
    try {
      execution.follow(await api.jobs.get(`${id}:execute`))
    } catch {
      execution.job.value = null
    }
  } else step.value = 2
}

onMounted(() => {
  if (jobId.value) openJob(jobId.value).catch(() => (jobId.value = null))
})

const stepDone = (n: number) => n < step.value || (n === 4 && step.value === 4 && !execRunning.value && !!detail.value && ['done', 'cancelled'].includes(detail.value.status))

const STEPS = [
  { n: 1, key: 'upload' },
  { n: 2, key: 'validate' },
  { n: 3, key: 'review' },
  { n: 4, key: 'execute' },
] as const

const statusBadge = (s: string) =>
  ({ done: 'badge-success', ready: 'badge-accent', processing: 'badge-accent', validating: 'badge-accent', failed: 'badge-danger', cancelled: 'badge-warning' })[s] ?? 'badge-neutral'
const fieldLabel = (f: string) => ({ category_id: 'category_id', google_storage_url: 'google_storage_url', alt_text: 'alt_text' })[f] ?? f
async function copy(s: string | null) {
  if (s && (await copyText(s))) toasts.info(t('common.copied'))
}
const rowStatusIcon = (r: CsvRow) => ({ uploaded: ['check_circle', 'text-success'], failed: ['error', 'text-danger'], skipped: ['skip_next', 'text-muted'], pending: ['schedule', 'text-muted'] })[r.status]
</script>

<template>
  <div>
    <PageHeader :eyebrow="t('csv.eyebrow')" :title="t('csv.title')">
      <template #eyebrow>{{ t('csv.eyebrow') }} <span class="mono normal-case text-muted">/csv-import</span></template>
      <template #actions>
        <button class="btn-secondary" @click="download(api.csv.templateUrl)"><span class="icon">download</span>{{ t('csv.downloadTemplate') }}</button>
        <button v-if="step === 0 && connections.active" class="btn-primary" @click="newImport"><span class="icon">upload_file</span>{{ t('csv.newImport') }}</button>
      </template>
    </PageHeader>

    <NoConnection v-if="connections.loaded && !connections.active" />
    <template v-else-if="connections.active">
      <!-- Stepper -->
      <ol v-if="step > 0" class="card mb-6 grid grid-cols-2 gap-2 p-3 lg:grid-cols-4" :aria-label="t('csv.steps')">
        <li
          v-for="s in STEPS"
          :key="s.n"
          class="flex items-center gap-3 rounded-lg border px-4 py-3"
          :class="s.n === step ? 'border-accent bg-accent-soft/50' : stepDone(s.n) ? 'border-transparent bg-surface-low' : 'border-transparent'"
          :aria-current="s.n === step ? 'step' : undefined"
        >
          <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-title-md" :class="stepDone(s.n) ? 'bg-success text-white' : s.n === step ? 'bg-accent text-white' : 'bg-surface-container text-muted'">
            <span v-if="stepDone(s.n)" class="icon text-[18px]">check</span><template v-else>{{ s.n }}</template>
          </span>
          <span class="min-w-0">
            <span class="block text-label-sm uppercase" :class="s.n === step ? 'text-accent' : stepDone(s.n) ? 'text-success' : 'text-muted'">
              {{ t('csv.stepN', { n: s.n }) }} · {{ stepDone(s.n) ? t('csv.stepDone') : s.n === step ? t('csv.stepActive') : t('csv.stepWaiting') }}
            </span>
            <span class="block truncate text-title-md">{{ t(`csv.step.${s.key}`) }}</span>
          </span>
        </li>
      </ol>

      <!-- STEP 0: overview + history -->
      <template v-if="step === 0">
        <section class="card card-pad mb-6 flex flex-col gap-6 md:flex-row md:items-center">
          <span class="icon flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-[28px] text-accent">sync_alt</span>
          <div class="flex-1">
            <h2 class="text-headline-sm">{{ t('csv.introTitle') }}</h2>
            <p class="mt-1 text-body-md text-ink-variant">{{ t('csv.introText') }}</p>
            <p class="mono mt-2 text-muted">category_id, google_storage_url, alt_text</p>
          </div>
          <button class="btn-primary" @click="newImport"><span class="icon">upload_file</span>{{ t('csv.newImport') }}</button>
        </section>
        <section class="card overflow-hidden">
          <h2 class="border-b border-border px-6 py-4 text-title-lg">{{ t('csv.history') }}</h2>
          <EmptyState v-if="!history.data.value?.length" icon="history" :title="t('csv.noHistory')" :text="t('csv.noHistoryText')" />
          <div v-else class="overflow-x-auto">
            <table class="table min-w-[720px]">
              <thead><tr><th>{{ t('csv.col.file') }}</th><th>{{ t('csv.col.date') }}</th><th class="text-right">{{ t('csv.col.rows') }}</th><th class="text-right">{{ t('csv.col.valid') }}</th><th>{{ t('csv.col.status') }}</th><th /></tr></thead>
              <tbody>
                <tr v-for="j in history.data.value" :key="j.id" class="cursor-pointer" @click="openJob(j.id)">
                  <td class="mono">{{ j.original_filename }}</td>
                  <td class="text-body-sm">{{ formatDateTime(j.created_at) }}</td>
                  <td class="mono text-right">{{ j.total_rows }}</td>
                  <td class="mono text-right"><span class="text-success">{{ j.valid_rows }}</span> / <span class="text-danger">{{ j.invalid_rows }}</span></td>
                  <td><span :class="statusBadge(j.status)">{{ t(`csv.status.${j.status}`) }}</span></td>
                  <td class="text-right"><span class="icon text-muted">chevron_right</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </template>

      <!-- STEP 1: upload -->
      <section v-else-if="step === 1" class="grid gap-6 xl:grid-cols-3">
        <div class="card card-pad xl:col-span-2">
          <div
            class="flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-14 text-center transition-colors"
            :class="dragOver ? 'border-accent bg-accent-soft' : 'border-border bg-background'"
            @dragover.prevent="dragOver = true"
            @dragleave.prevent="dragOver = false"
            @drop.prevent="onDrop"
          >
            <span class="icon mb-3 text-[40px] text-accent">upload_file</span>
            <p class="text-title-lg">{{ t('csv.dropHere') }}</p>
            <p class="mt-1 text-body-md text-ink-variant">
              {{ t('csv.or') }} <button class="font-semibold text-accent hover:underline" @click="fileInput?.click()">{{ t('csv.chooseFile') }}</button>
            </p>
            <input ref="fileInput" type="file" accept=".csv,text/csv" class="sr-only" @change="pick(($event.target as HTMLInputElement).files?.[0])" />
            <p class="mono mt-3 text-muted">{{ t('csv.limits', { size: formatBytes(settings.data.value?.limits.csv_max_bytes ?? 10485760), rows: formatNumber(settings.data.value?.limits.csv_max_rows ?? 10000) }) }}</p>
          </div>
          <div v-if="file" class="mt-4 flex items-center gap-3 rounded-lg border border-border p-3">
            <span class="icon text-accent">description</span>
            <span class="mono flex-1 truncate">{{ file.name }}</span>
            <span class="text-body-sm text-muted">{{ formatBytes(file.size, 1) }}</span>
            <button class="icon-btn" :aria-label="t('common.remove')" @click="file = null"><span class="icon text-[18px]">close</span></button>
          </div>
          <ProgressBar v-if="uploading" class="mt-3" :value="uploadPct" :label="t('csv.uploading')" />
          <p v-if="uploadError" class="mt-3 rounded-lg bg-danger-soft px-4 py-3 text-body-sm text-danger" role="alert">{{ uploadError }}</p>
          <div class="mt-6 flex justify-between">
            <button class="btn-ghost" @click="step = 0"><span class="icon">arrow_back</span>{{ t('common.back') }}</button>
            <button class="btn-primary" :disabled="!file || uploading" @click="upload">{{ t('csv.uploadAndValidate') }}<span class="icon">arrow_forward</span></button>
          </div>
        </div>
        <aside class="card card-pad space-y-4">
          <h3 class="text-title-lg">{{ t('csv.expectedFormat') }}</h3>
          <pre class="code-block whitespace-pre-wrap">category_id,google_storage_url,alt_text
42,https://storage.googleapis.com/bucket/img1.jpg,"Alt"</pre>
          <h3 class="text-title-md">{{ t('csv.rules') }}</h3>
          <ul class="space-y-2 text-body-sm text-ink-variant">
            <li><span class="mono text-ink">category_id</span> — {{ t('csv.ruleCategory') }}</li>
            <li><span class="mono text-ink">google_storage_url</span> — {{ t('csv.ruleUrl', { prefix: settings.data.value?.limits.allowed_image_url_prefixes[0] ?? 'https://storage.googleapis.com/' }) }}</li>
            <li><span class="mono text-ink">alt_text</span> — {{ t('csv.ruleAlt') }}</li>
          </ul>
          <button class="btn-secondary w-full" @click="download(api.csv.templateUrl)"><span class="icon">download</span>{{ t('csv.downloadTemplate') }}</button>
        </aside>
      </section>

      <!-- STEP 2: validation -->
      <section v-else-if="step === 2" class="space-y-6">
        <div class="card card-pad">
          <p class="text-body-md">{{ t('csv.file') }}: <span class="mono">{{ detail?.original_filename }}</span> ({{ t('csv.rowsCount', { count: detail?.total_rows ?? 0 }) }})</p>
          <div v-if="validating" class="mt-4" aria-live="polite">
            <div class="mb-1 flex justify-between text-body-sm"><span>{{ validation.job.value?.current || t('csv.validating') }}</span><span class="mono">{{ validation.job.value?.percent ?? 0 }}%</span></div>
            <ProgressBar :value="validation.job.value?.percent ?? 0" :label="t('csv.validating')" />
          </div>
          <template v-else-if="detail">
            <p v-if="detail.status === 'failed'" class="mt-4 rounded-lg bg-danger-soft px-4 py-3 text-danger">{{ detail.error_message }}</p>
            <div class="mt-4 grid grid-cols-3 gap-4">
              <div class="rounded-lg bg-success-soft p-4"><p class="eyebrow text-success">✓ {{ t('csv.valid') }}</p><p class="text-headline-md text-success">{{ detail.valid_rows }}</p></div>
              <div class="rounded-lg bg-danger-soft p-4"><p class="eyebrow text-danger">✗ {{ t('csv.invalid') }}</p><p class="text-headline-md text-danger">{{ detail.invalid_rows }}</p></div>
              <div class="rounded-lg bg-surface-low p-4"><p class="eyebrow">Σ {{ t('csv.total') }}</p><p class="text-headline-md">{{ detail.total_rows }}</p></div>
            </div>
          </template>
        </div>

        <div v-if="!validating && invalidRows.length" class="card overflow-hidden">
          <button class="flex w-full items-center justify-between px-6 py-4 text-left" :aria-expanded="showInvalid" @click="showInvalid = !showInvalid">
            <span class="text-title-lg">{{ t('csv.invalidRows', { count: invalidRows.length }) }}</span>
            <span class="icon">{{ showInvalid ? 'expand_less' : 'expand_more' }}</span>
          </button>
          <div v-if="showInvalid" class="overflow-x-auto border-t border-border">
            <table class="table min-w-[760px]">
              <thead><tr><th class="w-20">{{ t('csv.col.row') }}</th><th>{{ t('csv.col.field') }}</th><th>{{ t('csv.col.value') }}</th><th>{{ t('csv.col.error') }}</th></tr></thead>
              <tbody>
                <template v-for="r in invalidRows" :key="r.id">
                  <tr v-for="(msg, field) in r.validation_errors ?? {}" :key="`${r.id}-${field}`">
                    <td class="mono">#{{ r.row_number }}</td>
                    <td class="mono text-ink-variant">{{ fieldLabel(field as string) }}</td>
                    <td class="mono max-w-[300px] truncate">{{ (r as any)[field] || '∅' }}</td>
                    <td class="text-danger">{{ msg }}</td>
                  </tr>
                </template>
              </tbody>
            </table>
            <div class="flex justify-end border-t border-border px-4 py-3">
              <button class="btn-secondary btn-sm" @click="download(api.csv.reportUrl(jobId!, 'csv', 'invalid'))"><span class="icon text-[18px]">download</span>{{ t('csv.downloadInvalid') }}</button>
            </div>
          </div>
        </div>

        <div class="flex flex-wrap justify-between gap-3">
          <button class="btn-secondary" @click="step = 1"><span class="icon">arrow_back</span>{{ t('csv.backToUpload') }}</button>
          <button class="btn-primary" :disabled="validating || !validRows.length" @click="step = 3">
            {{ t('csv.continueValid', { count: validRows.length }) }}<span class="icon">arrow_forward</span>
          </button>
        </div>
        <p v-if="!validating && detail && !validRows.length" class="text-right text-body-sm text-danger">{{ t('csv.noValid') }}</p>
      </section>

      <!-- STEP 3: review -->
      <section v-else-if="step === 3" class="space-y-6">
        <div class="grid gap-6 lg:grid-cols-2">
          <div class="card card-pad">
            <span class="badge-success normal-case">● {{ t('csv.structureValid') }}</span>
            <h2 class="mt-3 text-headline-sm">{{ t('csv.readyTitle', { count: validRows.length }) }}</h2>
            <p class="mt-1 text-body-md text-ink-variant">{{ t('csv.readyText') }}</p>
            <dl class="mt-6 grid grid-cols-2 gap-4 border-t border-border pt-4">
              <div><dt class="eyebrow">{{ t('csv.estimatedTime') }}</dt><dd class="mono mt-1">~{{ estimate }} s</dd></div>
              <div><dt class="eyebrow">{{ t('csv.connection') }}</dt><dd class="mono mt-1">{{ connections.active.name }} ({{ hostOf(connections.active.site_url) }})</dd></div>
            </dl>
          </div>
          <div class="card card-pad">
            <h2 class="flex items-center gap-2 text-title-lg"><span class="icon text-accent">tune</span>{{ t('csv.options') }}</h2>
            <label class="mt-4 flex cursor-pointer gap-3 rounded-lg border border-border p-4">
              <input v-model="skipExisting" type="checkbox" class="checkbox mt-0.5" />
              <span>
                <span class="block text-title-md">{{ t('csv.skipExisting') }}</span>
                <span class="text-body-sm text-ink-variant">{{ t('csv.skipExistingHint', { count: withImage }) }}</span>
              </span>
            </label>
            <p class="mt-3 text-body-sm text-muted">{{ t('csv.taxonomyInfo', { taxonomy: settings.data.value?.category_taxonomy ?? 'categories' }) }}</p>
          </div>
        </div>

        <div class="card overflow-hidden">
          <div class="flex flex-wrap items-center gap-4 border-b border-border px-4 py-3">
            <label class="flex items-center gap-2 text-body-md">
              <input type="checkbox" class="checkbox" :checked="allChosen" @change="toggleAll" />
              {{ t('csv.selectedOf', { n: chosen.size, total: validRows.length }) }}
            </label>
            <label class="relative ml-auto w-72">
              <span class="sr-only">{{ t('csv.filterRows') }}</span>
              <span class="icon pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-muted">search</span>
              <input v-model="reviewSearch" type="search" class="input py-1.5 pl-9" :placeholder="t('csv.filterRows')" @input="reviewPage = 1" />
            </label>
          </div>
          <div class="overflow-x-auto">
            <table class="table min-w-[900px]">
              <thead><tr><th class="w-10" /><th class="w-16">#</th><th>{{ t('csv.col.categoryId') }}</th><th>{{ t('csv.col.category') }}</th><th>{{ t('csv.col.image') }}</th><th>{{ t('csv.col.alt') }}</th></tr></thead>
              <tbody>
                <tr v-for="r in reviewPageRows" :key="r.id" :class="!chosen.has(r.id) && 'opacity-50'">
                  <td><input type="checkbox" class="checkbox" :checked="chosen.has(r.id)" :aria-label="t('csv.selectRow', { n: r.row_number })" @change="toggleRow(r.id)" /></td>
                  <td class="mono">{{ r.row_number }}</td>
                  <td><span class="badge-neutral mono">#{{ r.category_id }}</span></td>
                  <td>
                    <p class="font-semibold">{{ r.category_name }}</p>
                    <p class="mono text-muted">{{ r.category_slug }}</p>
                    <span v-if="r.category_has_image" class="badge-warning mt-1 normal-case">{{ t('csv.hasImage') }}</span>
                  </td>
                  <td>
                    <div class="flex items-center gap-3">
                      <img :src="r.google_storage_url ?? ''" alt="" class="h-12 w-12 rounded border border-border object-cover" loading="lazy" />
                      <div class="min-w-0">
                        <div class="flex items-center gap-1"><span class="mono max-w-[240px] truncate text-accent">{{ r.google_storage_url }}</span><button class="icon-btn h-6 w-6" :aria-label="t('media.copyUrl')" @click="copy(r.google_storage_url)"><span class="icon text-[14px]">content_copy</span></button></div>
                        <p class="text-[12px] text-success">● HTTP {{ r.url_status_code }} · {{ r.url_content_type }}<template v-if="r.url_content_length"> ({{ formatBytes(r.url_content_length) }})</template></p>
                      </div>
                    </div>
                  </td>
                  <td class="max-w-[260px] truncate">{{ r.alt_text }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <PaginationBar v-if="reviewFiltered.length > reviewPerPage || reviewPage > 1" v-model:page="reviewPage" v-model:per-page="reviewPerPage" class="border-t border-border" :pages="Math.max(1, Math.ceil(reviewFiltered.length / reviewPerPage))" :total="reviewFiltered.length" />
        </div>

        <div class="card flex flex-wrap items-center justify-between gap-4 p-4">
          <button class="btn-secondary" @click="step = 2"><span class="icon">arrow_back</span>{{ t('csv.backToValidation') }}</button>
          <p class="text-body-sm text-ink-variant">{{ t('csv.startHint') }}</p>
          <button class="btn-primary" :disabled="!toRun" @click="confirmOpen = true"><span class="icon">rocket_launch</span>{{ t('csv.startSync', { count: toRun }) }}</button>
        </div>
      </section>

      <!-- STEP 4: execution -->
      <section v-else-if="step === 4" class="space-y-6">
        <JobProgressCard
          v-if="execution.job.value"
          :job="execution.job.value"
          :title="execRunning ? t('csv.syncRunning') : t('csv.syncFinished')"
          :cancel-hint="t('csv.cancelHint')"
          @cancel="cancelExecution"
        />
        <div v-else-if="detail" class="card card-pad">
          <p class="text-title-lg">{{ t('csv.syncFinished') }}</p>
          <p class="mt-1 text-body-md text-ink-variant">{{ t('csv.summaryFromDb', { ok: detail.row_status.uploaded ?? 0, failed: detail.row_status.failed ?? 0, skipped: detail.row_status.skipped ?? 0 }) }}</p>
        </div>

        <div v-if="!execRunning && detail" class="card card-pad">
          <div class="callout flex items-start gap-3 border-l-success bg-success-soft">
            <span class="icon icon-fill text-success">task_alt</span>
            <div>
              <p class="text-title-md">{{ t('csv.completeTitle') }}</p>
              <p class="text-body-sm">{{ t('csv.completeText', { ok: detail.row_status.uploaded ?? 0, strategy: execution.job.value?.result.strategy ?? '—' }) }}</p>
            </div>
          </div>
          <div class="mt-4 overflow-x-auto">
            <table class="table min-w-[700px]">
              <thead><tr><th class="w-16">#</th><th>{{ t('csv.col.category') }}</th><th>{{ t('csv.col.status') }}</th><th>{{ t('csv.col.attachment') }}</th><th>{{ t('csv.col.error') }}</th></tr></thead>
              <tbody>
                <tr v-for="r in validRows" :key="r.id">
                  <td class="mono">{{ r.row_number }}</td>
                  <td>{{ r.category_name }} <span class="mono text-muted">#{{ r.category_id }}</span></td>
                  <td><span class="flex items-center gap-1"><span class="icon text-[18px]" :class="rowStatusIcon(r)[1]">{{ rowStatusIcon(r)[0] }}</span>{{ t(`csv.rowStatus.${r.status}`) }}</span></td>
                  <td class="mono">{{ r.wp_attachment_id ? `#${r.wp_attachment_id}` : '—' }}</td>
                  <td class="max-w-[320px] truncate text-body-sm text-danger" :title="r.error_message ?? ''">{{ r.error_message }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="mt-6 flex flex-wrap gap-2">
            <button class="btn-secondary" @click="openReport('csv')"><span class="icon">table_view</span>{{ t('csv.downloadReportCsv') }}</button>
            <button class="btn-secondary" @click="openReport('json')"><span class="icon">data_object</span>{{ t('csv.downloadReportJson') }}</button>
            <button v-if="(detail.row_status.failed ?? 0) > 0" class="btn-soft" @click="retryFailed"><span class="icon">replay</span>{{ t('csv.retry') }}</button>
            <span class="flex-1" />
            <button class="btn-ghost" @click="step = 0; jobId = null; history.refetch()">{{ t('csv.backToOverview') }}</button>
            <RouterLink to="/" class="btn-primary"><span class="icon">home</span>{{ t('csv.toDashboard') }}</RouterLink>
          </div>
        </div>
      </section>
    </template>

    <BaseModal :open="confirmOpen" :title="t('csv.confirmTitle')" icon="rocket_launch" @close="confirmOpen = false">
      <p class="text-body-md">{{ t('csv.confirmText', { count: toRun, site: connections.active?.name }) }}</p>
      <ol class="mt-4 space-y-2 text-body-sm">
        <li v-for="n in 4" :key="n" class="flex gap-2"><span class="mono text-accent">{{ n }}.</span>{{ t(`csv.confirmStep${n}`) }}</li>
      </ol>
      <div v-if="skipExisting && withImage" class="callout mt-4 border-l-warning text-body-sm">{{ t('csv.confirmSkipped', { count: withImage }) }}</div>
      <p class="mt-4 text-body-sm text-muted">{{ t('csv.confirmNote') }}</p>
      <template #footer>
        <button class="btn-secondary" @click="confirmOpen = false">{{ t('common.cancel') }}</button>
        <button class="btn-primary" :disabled="starting" @click="execute"><span class="icon text-[18px]">rocket_launch</span>{{ t('csv.confirmStart') }}</button>
      </template>
    </BaseModal>
    <ReportModal v-if="jobId" :open="reportOpen" :job-id="jobId" :initial-format="reportFormat" :filename="detail?.original_filename" @close="reportOpen = false" />
  </div>
</template>
