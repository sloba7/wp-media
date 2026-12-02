<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/vue-query'
import { api, errorMessage, type UploadFileParams } from '@/api/client'
import type { UploadStatus } from '@/api/types'
import { useConnections } from '@/stores/connections'
import { useToasts } from '@/stores/toast'
import { useJob } from '@/composables/useJob'
import { copyText, formatBytes, formatDate, formatNumber, timeAgo } from '@/lib/format'
import PageHeader from '@/components/PageHeader.vue'
import NoConnection from '@/components/NoConnection.vue'
import JobProgressCard from '@/components/JobProgressCard.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue'
import PaginationBar from '@/components/ui/PaginationBar.vue'

const { t } = useI18n()
const connections = useConnections()
const toasts = useToasts()
const qc = useQueryClient()
const activeId = computed(() => connections.active?.id)
const enabled = computed(() => !!activeId.value)

const STATUSES: UploadStatus[] = ['original', 'size', 'variant', 'untracked']
const TONE: Record<UploadStatus, { bar: string; badge: string; text: string }> = {
  original: { bar: 'bg-success', badge: 'badge-success', text: 'text-success' },
  size: { bar: 'bg-accent', badge: 'badge-accent', text: 'text-accent' },
  variant: { bar: 'bg-warning', badge: 'badge-warning', text: 'text-warning' },
  untracked: { bar: 'bg-danger', badge: 'badge-danger', text: 'text-danger' },
}

// ------------------------------------------------------------------ source + summary
const source = useQuery({ queryKey: ['uploads-source', activeId], queryFn: api.uploads.source, enabled })
const summary = useQuery({ queryKey: ['uploads-summary', activeId], queryFn: api.uploads.summary, enabled })
const sum = computed(() => summary.data.value)
const hasInventory = computed(() => !!sum.value?.files)

const { job, follow, cancel } = useJob((j) => {
  qc.invalidateQueries({ queryKey: ['uploads-source'] })
  qc.invalidateQueries({ queryKey: ['uploads-summary'] })
  qc.invalidateQueries({ queryKey: ['uploads-folders'] })
  qc.invalidateQueries({ queryKey: ['uploads-files'] })
  if (j.status === 'done' && j.result.installed === false) toasts.push({ kind: 'warning', title: t('uploads.notInstalled'), message: t('uploads.notInstalledText') })
  else if (j.status === 'done') toasts.success(t('uploads.done'), t('uploads.doneText', { files: formatNumber(j.result.files), size: formatBytes(j.result.bytes, 1) }))
  else if (j.status === 'failed') toasts.error(t('uploads.failed'), j.message)
})
watch(
  () => source.data.value?.job,
  (j) => j && j.status === 'running' && job.value?.id !== j.id && follow(j),
  { immediate: true },
)
const running = computed(() => job.value?.status === 'running' || job.value?.status === 'queued')

// ------------------------------------------------------------------ read the folder (also runs after every Sync)
const endpoint = computed(() => source.data.value?.endpoint)
async function scan() {
  try {
    follow(await api.uploads.scan())
  } catch (err) {
    toasts.error(t('uploads.failed'), errorMessage(err))
  }
}
async function copySnippet() {
  try {
    if (await copyText(await api.uploads.snippet())) toasts.success(t('uploads.codeCopied'))
  } catch (err) {
    toasts.error(t('uploads.failed'), errorMessage(err))
  }
}

// ------------------------------------------------------------------ folders
const prefix = ref('')
const folders = useQuery({
  queryKey: ['uploads-folders', activeId, prefix],
  queryFn: () => api.uploads.folders(prefix.value),
  enabled: computed(() => enabled.value && hasInventory.value),
  placeholderData: keepPreviousData,
})
const crumbs = computed(() => {
  const parts = prefix.value ? prefix.value.split('/') : []
  return parts.map((name, i) => ({ name, path: parts.slice(0, i + 1).join('/') }))
})
const maxFolder = computed(() => Math.max(1, ...(folders.data.value?.folders.map((f) => f.bytes) ?? [1])))
function openFolder(path: string) {
  prefix.value = path
  page.value = 1
}

// ------------------------------------------------------------------ files
const status = ref<UploadStatus | ''>('')
const ext = ref('')
const q = ref('')
const qDebounced = ref('')
let qTimer: number | undefined
watch(q, (v) => {
  window.clearTimeout(qTimer)
  qTimer = window.setTimeout(() => ((qDebounced.value = v), (page.value = 1)), 300)
})
const minKb = ref<number | ''>('')
const recursive = ref(true)
const sort = ref<NonNullable<UploadFileParams['sort']>>('size')
const order = ref<'asc' | 'desc'>('desc')
const page = ref(1)
const perPage = ref(50)
watch([status, ext, minKb, recursive, perPage], () => (page.value = 1))

const fileFilters = computed<UploadFileParams>(() => ({
  prefix: prefix.value,
  recursive: recursive.value,
  status: status.value,
  ext: ext.value,
  q: qDebounced.value,
  min_kb: minKb.value,
}))
const files = useQuery({
  queryKey: ['uploads-files', activeId, fileFilters, sort, order, page, perPage],
  queryFn: () => api.uploads.files({ ...fileFilters.value, sort: sort.value, order: order.value, page: page.value, per_page: perPage.value }),
  enabled: computed(() => enabled.value && hasInventory.value),
  placeholderData: keepPreviousData,
})
function sortBy(col: NonNullable<UploadFileParams['sort']>) {
  if (sort.value === col) order.value = order.value === 'asc' ? 'desc' : 'asc'
  else {
    sort.value = col
    order.value = col === 'size' || col === 'updated' ? 'desc' : 'asc'
  }
}
const sortIcon = (col: string) => (sort.value !== col ? 'unfold_more' : order.value === 'asc' ? 'arrow_upward' : 'arrow_downward')
function showStatus(s: UploadStatus | '') {
  status.value = status.value === s ? '' : s
  document.getElementById('upload-files')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
const exportHref = computed(() => api.uploads.exportUrl(fileFilters.value))

const pct = (b: number) => (sum.value?.bytes ? (b * 100) / sum.value.bytes : 0)
const libSum = computed(() => (sum.value ? sum.value.library.originals_bytes + sum.value.library.sizes_bytes : 0))
const sourceLabel = computed(() => {
  const i = sum.value?.info
  return i ? t('uploads.sourceSite', { folders: formatNumber(i.folders) }) : ''
})
</script>

<template>
  <div>
    <PageHeader :eyebrow="t('uploads.eyebrow')" :title="t('uploads.title')">
      <template #subtitle>
        <template v-if="sum?.scanned_at">{{ t('uploads.lastInventory', { when: timeAgo(sum.scanned_at), source: sourceLabel }) }}</template>
        <template v-else>{{ t('uploads.subtitle') }}</template>
      </template>
      <template v-if="connections.active" #actions>
        <a v-if="hasInventory" :href="exportHref" class="btn-secondary"><span class="icon">download</span>{{ t('uploads.export') }}</a>
        <button v-if="endpoint" class="btn-primary" :disabled="running" @click="scan">
          <span class="icon" :class="{ 'animate-spin': running }">sync</span>{{ t('uploads.readNow') }}
        </button>
      </template>
    </PageHeader>

    <NoConnection v-if="connections.loaded && !connections.active" />
    <template v-else-if="connections.active">
      <div class="callout mb-4 flex items-start gap-3 border-l-accent">
        <span class="icon text-accent">lock</span>
        <p class="text-body-sm text-ink-variant">{{ t('uploads.readOnly') }}</p>
      </div>

      <JobProgressCard v-if="job && running" class="mb-4" :job="job" :title="t('uploads.running')" :show-feed="false" @cancel="cancel" />

      <!-- ---------------------------------------------------------------- one-time setup -->
      <section v-if="source.data.value && endpoint !== true && !running" class="card card-pad mb-4">
        <div class="flex items-start gap-3">
          <span class="icon rounded-lg bg-warning-soft p-2 text-warning">build</span>
          <div class="min-w-0 flex-1">
            <h2 class="text-title-lg">{{ t('uploads.setupTitle') }}</h2>
            <p class="mt-1 text-body-sm text-ink-variant">{{ endpoint === false ? t('uploads.setupMissing') : t('uploads.setupText') }}</p>
            <ol class="mt-3 list-decimal space-y-1 pl-5 text-body-sm text-ink-variant">
              <li>{{ t('uploads.step1') }}</li>
              <li>{{ t('uploads.step2') }}</li>
              <li>{{ t('uploads.step3') }}</li>
            </ol>
            <p class="mt-3 text-body-sm text-muted">{{ t('uploads.snippetSafe') }}</p>
            <div class="mt-4 flex flex-wrap gap-2">
              <button class="btn-secondary btn-sm" @click="copySnippet"><span class="icon text-[18px]">content_copy</span>{{ t('uploads.copyCode') }}</button>
              <a :href="api.uploads.snippetUrl" target="_blank" rel="noopener" class="btn-secondary btn-sm"><span class="icon text-[18px]">code</span>{{ t('uploads.viewCode') }}</a>
              <button class="btn-primary btn-sm" :disabled="running" @click="scan"><span class="icon text-[18px]">sync</span>{{ t('uploads.checkAgain') }}</button>
            </div>
          </div>
        </div>
      </section>
      <p v-else-if="endpoint && !running" class="mb-4 flex items-center gap-2 text-body-sm text-ink-variant">
        <span class="icon text-[18px] text-success">autorenew</span>{{ t('uploads.autoNote') }}
      </p>

      <div v-if="!summary.isLoading.value && !hasInventory && !running" class="card mb-4"><EmptyState icon="folder_open" :title="t('uploads.emptyTitle')" :text="t('uploads.emptyText')" /></div>
      <div v-if="summary.isLoading.value" class="grid gap-3 md:grid-cols-5"><SkeletonBlock v-for="i in 5" :key="i" class="h-32" /></div>

      <template v-else-if="sum && hasInventory">
        <!-- ---------------------------------------------------------------- summary -->
        <div class="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <button class="card card-pad text-left transition-colors hover:border-accent" :class="!status && 'border-accent'" @click="showStatus('')">
            <div class="flex items-start justify-between"><p class="eyebrow">{{ t('uploads.total') }}</p><span class="icon rounded-lg bg-accent-soft p-1.5 text-accent">folder_open</span></div>
            <p class="mt-3 text-headline-lg">{{ formatBytes(sum.bytes, 1) }}</p>
            <p class="mt-1 text-body-sm text-ink-variant">{{ t('uploads.filesSize', { files: formatNumber(sum.files) }) }}</p>
          </button>
          <button v-for="s in STATUSES" :key="s" class="card card-pad text-left transition-colors hover:border-accent" :class="status === s && 'border-accent'" @click="showStatus(s)">
            <div class="flex items-start justify-between gap-2">
              <p class="eyebrow">{{ t(`uploads.status.${s}`) }}</p>
              <span class="mono" :class="TONE[s].text">{{ pct(sum.by_status[s].bytes).toFixed(0) }}%</span>
            </div>
            <p class="mt-3 text-headline-md" :class="TONE[s].text">{{ formatBytes(sum.by_status[s].bytes, 1) }}</p>
            <p class="mt-1 text-body-sm text-ink-variant">{{ t('uploads.filesSize', { files: formatNumber(sum.by_status[s].files) }) }}</p>
            <p class="mt-1 text-body-sm text-muted">{{ t(`uploads.statusHint.${s}`) }}</p>
          </button>
        </div>

        <section class="card card-pad mb-4">
          <div class="flex h-4 overflow-hidden rounded-full bg-surface-low" role="img" :aria-label="t('uploads.total')">
            <div v-for="s in STATUSES" :key="s" :class="TONE[s].bar" :style="{ width: pct(sum.by_status[s].bytes) + '%' }" :title="`${t(`uploads.status.${s}`)}: ${formatBytes(sum.by_status[s].bytes, 1)}`" />
          </div>
          <div class="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-body-sm text-ink-variant">
            <span v-for="s in STATUSES" :key="s" class="flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-full" :class="TONE[s].bar" />{{ t(`uploads.status.${s}`) }}</span>
          </div>
          <p class="mt-3 text-body-sm text-ink-variant">
            {{ t('uploads.compare', { items: formatNumber(sum.library.items), orig: formatBytes(sum.library.originals_bytes, 1), sizes: formatBytes(sum.library.sizes_bytes, 1), sum: formatBytes(libSum, 1) }) }}
          </p>
          <p v-if="Object.keys(sum.variants).length" class="mt-1 flex flex-wrap gap-x-4 text-body-sm text-ink-variant">
            <span v-for="(v, k) in sum.variants" :key="k">{{ t(`uploads.variant.${k}`) }}: <span class="mono">{{ formatBytes(v.bytes, 1) }}</span> ({{ formatNumber(v.files) }})</span>
          </p>
          <p v-if="sum.library.missing_originals" class="mt-2 rounded-lg bg-warning-soft px-3 py-2 text-body-sm text-warning">{{ t('uploads.missing', { n: formatNumber(sum.library.missing_originals) }) }}</p>
          <p v-if="sum.info?.folders_failed" class="mt-2 rounded-lg bg-warning-soft px-3 py-2 text-body-sm text-warning">
            {{ t('uploads.foldersFailed', { n: sum.info.folders_failed }) }} <span class="mono">{{ sum.info.failed.map((f) => f.folder).join(', ') }}</span>
          </p>
          <details class="mt-3 text-body-sm text-ink-variant">
            <summary class="cursor-pointer select-none text-accent">{{ t('uploads.whyTitle') }}</summary>
            <p class="mt-2">{{ t('uploads.why') }}</p>
          </details>
        </section>

        <!-- ---------------------------------------------------------------- folders + types -->
        <div class="mb-4 grid gap-4 xl:grid-cols-3">
          <section class="card card-pad xl:col-span-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="text-title-lg">{{ t('uploads.folders') }}</h2>
              <span v-if="folders.data.value" class="mono text-muted">{{ t('uploads.shown', { n: formatNumber(folders.data.value.total.files), size: formatBytes(folders.data.value.total.bytes, 1) }) }}</span>
            </div>
            <nav class="mono mt-2 flex flex-wrap items-center gap-1 text-body-sm" :aria-label="t('nav.breadcrumb')">
              <button class="text-accent hover:underline" @click="openFolder('')">{{ t('uploads.root') }}</button>
              <template v-for="c in crumbs" :key="c.path"><span class="text-muted">/</span><button class="text-accent hover:underline" @click="openFolder(c.path)">{{ c.name }}</button></template>
            </nav>
            <ul class="mt-3 divide-y divide-border">
              <li v-for="f in folders.data.value?.folders" :key="f.path">
                <button class="flex w-full items-center gap-3 py-2 text-left hover:bg-surface-low" @click="openFolder(f.path)">
                  <span class="icon text-muted">{{ f.subfolders ? 'folder' : 'folder_open' }}</span>
                  <span class="min-w-0 flex-1">
                    <span class="flex items-baseline justify-between gap-2">
                      <span class="truncate font-semibold">{{ f.name }}</span>
                      <span class="mono shrink-0">{{ formatBytes(f.bytes, 1) }}</span>
                    </span>
                    <span class="mt-1 flex h-1.5 overflow-hidden rounded-full bg-surface-low">
                      <span class="bg-accent" :style="{ width: ((f.bytes - f.untracked_bytes) * 100) / maxFolder + '%' }" />
                      <span class="bg-danger" :style="{ width: (f.untracked_bytes * 100) / maxFolder + '%' }" />
                    </span>
                    <span class="mt-0.5 flex justify-between gap-2 text-body-sm text-muted">
                      <span>{{ t('uploads.filesSize', { files: formatNumber(f.files) }) }}</span>
                      <span v-if="f.untracked_bytes" class="text-danger">{{ t('uploads.untrackedShare', { size: formatBytes(f.untracked_bytes, 1) }) }}</span>
                    </span>
                  </span>
                  <span class="icon text-muted">chevron_right</span>
                </button>
              </li>
              <li v-if="folders.data.value?.here.files" class="flex items-center gap-3 py-2 text-body-sm text-ink-variant">
                <span class="icon text-muted">description</span>
                <span class="flex-1">{{ t('uploads.filesHere') }}: {{ formatNumber(folders.data.value.here.files) }}</span>
                <span class="mono">{{ formatBytes(folders.data.value.here.bytes, 1) }}</span>
              </li>
            </ul>
          </section>
          <section class="card card-pad">
            <h2 class="text-title-lg">{{ t('uploads.byType') }}</h2>
            <ul class="mt-3 space-y-2">
              <li v-for="e in sum.by_ext" :key="e.ext">
                <button class="w-full text-left" @click="ext = ext === e.ext ? '' : e.ext">
                  <span class="flex justify-between text-body-sm"><span class="mono" :class="ext === e.ext && 'font-semibold text-accent'">.{{ e.ext || '—' }}</span><span class="mono">{{ formatBytes(e.bytes, 1) }} · {{ formatNumber(e.files) }}</span></span>
                  <span class="mt-1 block h-1.5 overflow-hidden rounded-full bg-surface-low"><span class="block h-full bg-accent" :style="{ width: (e.bytes * 100) / (sum.by_ext[0]?.bytes || 1) + '%' }" /></span>
                </button>
              </li>
            </ul>
          </section>
        </div>

        <!-- ---------------------------------------------------------------- files -->
        <section id="upload-files" class="card scroll-mt-4">
          <div class="flex flex-wrap items-center gap-3 border-b border-border p-4">
            <h2 class="text-title-lg">{{ t('uploads.files') }}<span v-if="prefix" class="mono ml-2 text-body-sm text-muted">/{{ prefix }}</span></h2>
            <label class="relative min-w-[200px] flex-1">
              <span class="sr-only">{{ t('uploads.search') }}</span>
              <span class="icon pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-muted">search</span>
              <input v-model="q" type="search" class="input pl-9" :placeholder="t('uploads.search')" />
            </label>
            <select v-model="status" class="select w-44 py-1.5" :aria-label="t('uploads.col.status')">
              <option value="">{{ t('uploads.allStatuses') }}</option>
              <option v-for="s in STATUSES" :key="s" :value="s">{{ t(`uploads.status.${s}`) }}</option>
            </select>
            <select v-model="ext" class="select w-32 py-1.5" :aria-label="t('uploads.byType')">
              <option value="">{{ t('uploads.anyType') }}</option>
              <option v-for="e in sum.by_ext" :key="e.ext" :value="e.ext">.{{ e.ext }}</option>
            </select>
            <input v-model.number="minKb" type="number" min="0" class="input w-32 py-1.5" :placeholder="t('uploads.minSize')" :aria-label="t('uploads.minSize')" />
            <label class="flex items-center gap-2 text-body-sm text-ink-variant"><input v-model="recursive" type="checkbox" class="checkbox" />{{ t('uploads.recursive') }}</label>
          </div>
          <p v-if="files.data.value" class="px-4 pt-3 text-body-sm text-ink-variant">{{ t('uploads.shown', { n: formatNumber(files.data.value.total), size: formatBytes(files.data.value.total_bytes, 1) }) }}</p>
          <div class="overflow-x-auto">
            <table class="table min-w-[860px]">
              <thead>
                <tr>
                  <th><button class="flex items-center gap-1" @click="sortBy('path')">{{ t('uploads.col.file') }}<span class="icon text-[16px]">{{ sortIcon('path') }}</span></button></th>
                  <th class="w-28"><button class="flex items-center gap-1" @click="sortBy('size')">{{ t('uploads.col.size') }}<span class="icon text-[16px]">{{ sortIcon('size') }}</span></button></th>
                  <th class="w-32"><button class="flex items-center gap-1" @click="sortBy('updated')">{{ t('uploads.col.modified') }}<span class="icon text-[16px]">{{ sortIcon('updated') }}</span></button></th>
                  <th class="w-44">{{ t('uploads.col.status') }}</th>
                  <th class="w-32">{{ t('uploads.col.item') }}</th>
                </tr>
              </thead>
              <tbody v-if="files.isLoading.value"><tr v-for="i in 8" :key="i"><td colspan="5"><SkeletonBlock class="h-8" /></td></tr></tbody>
              <tbody v-else-if="!files.data.value?.items.length"><tr><td colspan="5" class="py-10 text-center text-ink-variant">{{ t('uploads.noFiles') }}</td></tr></tbody>
              <tbody v-else>
                <tr v-for="f in files.data.value.items" :key="f.id">
                  <td class="max-w-[520px]">
                    <div class="flex items-center gap-2">
                      <a v-if="f.url" :href="f.url" target="_blank" rel="noopener" class="truncate font-semibold hover:text-accent hover:underline" :title="t('uploads.open')">{{ f.name }}</a>
                      <span v-else class="truncate font-semibold">{{ f.name }}</span>
                    </div>
                    <button class="mono truncate text-muted hover:text-accent" @click="openFolder(f.folder)">{{ f.folder || '/' }}</button>
                  </td>
                  <td class="mono">{{ formatBytes(f.size, 1) }}</td>
                  <td class="mono">{{ formatDate(f.updated_at) }}</td>
                  <td>
                    <span :class="TONE[f.status].badge">{{ t(`uploads.status.${f.status}`) }}</span>
                    <p v-if="f.detail" class="mt-0.5 text-body-sm text-muted">{{ t(`uploads.variant.${f.detail}`) }}</p>
                  </td>
                  <td>
                    <RouterLink v-if="f.media_id" :to="{ path: '/media', query: { id: f.media_id } }" class="mono text-accent hover:underline" :title="t('uploads.openItem')">#{{ f.media_id }}</RouterLink>
                    <span v-else class="text-muted">—</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <PaginationBar
            v-if="files.data.value && files.data.value.total > 0"
            v-model:page="page"
            v-model:per-page="perPage"
            class="border-t border-border p-4"
            :pages="files.data.value.pages"
            :total="files.data.value.total"
            :per-page-options="[25, 50, 100, 200]"
          />
        </section>
      </template>
    </template>
  </div>
</template>
