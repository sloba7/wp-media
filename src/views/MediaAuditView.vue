<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/vue-query'
import { api, download, errorMessage, type MediaFilters } from '@/api/client'
import type { Media } from '@/api/types'
import { useConnections } from '@/stores/connections'
import { useToasts } from '@/stores/toast'
import { useJob } from '@/composables/useJob'
import { copyText, formatBytes, formatDate, formatNumber, hostOf, shortUrl } from '@/lib/format'
import PageHeader from '@/components/PageHeader.vue'
import NoConnection from '@/components/NoConnection.vue'
import BulkDeleteConfirm from '@/components/BulkDeleteConfirm.vue'
import AltTextCell from '@/components/media/AltTextCell.vue'
import UsageBadge from '@/components/media/UsageBadge.vue'
import DuplicateBadge from '@/components/media/DuplicateBadge.vue'
import UsageScanPanel from '@/components/media/UsageScanPanel.vue'
import MediaDrawer from '@/components/media/MediaDrawer.vue'
import DonutChart from '@/components/ui/DonutChart.vue'
import DropdownMenu from '@/components/ui/DropdownMenu.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PaginationBar from '@/components/ui/PaginationBar.vue'
import ProgressBar from '@/components/ui/ProgressBar.vue'
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const connections = useConnections()
const toasts = useToasts()
const qc = useQueryClient()
const activeId = computed(() => connections.active?.id)

// ---- filters <-> URL query (so filtered views can be linked/bookmarked)
const q = route.query as Record<string, string | undefined>
const filters = reactive<Required<Pick<MediaFilters, 'search' | 'alt_status' | 'orphan' | 'mime_type' | 'date_from' | 'date_to' | 'parent_id' | 'usage' | 'duplicates'>>>({
  usage: (q.usage as MediaFilters['usage']) ?? '',
  duplicates: (q.duplicates as MediaFilters['duplicates']) ?? '',
  search: q.search ?? '',
  alt_status: (q.alt_status as MediaFilters['alt_status']) ?? '',
  orphan: (q.orphan as MediaFilters['orphan']) ?? '',
  mime_type: q.mime_type ?? '',
  date_from: q.date_from ?? '',
  date_to: q.date_to ?? '',
  parent_id: q.parent_id ? Number(q.parent_id) : '',
})
const sort = ref(q.sort ?? 'date')
const order = ref<'asc' | 'desc'>((q.order as 'asc' | 'desc') ?? 'desc')
const page = ref(Number(q.page ?? 1))
const perPage = ref(Number(q.per_page ?? 25))
const searchInput = ref(filters.search)
let searchTimer: number | undefined
watch(searchInput, (v) => {
  window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => (filters.search = v.trim()), 300)
})

const apiFilters = computed<MediaFilters>(() => ({
  ...filters,
  date_from: filters.date_from ? `${filters.date_from}T00:00:00` : '',
  date_to: filters.date_to ? `${filters.date_to}T23:59:59` : '',
}))
const params = computed(() => ({ ...apiFilters.value, sort: sort.value, order: order.value, page: page.value, per_page: perPage.value }))

watch(
  () => ({ ...filters }),
  () => {
    page.value = 1
    selected.value = new Set()
  },
)
watch(
  [filters, sort, order, page, perPage],
  () => {
    const query: Record<string, string> = {}
    Object.entries(filters).forEach(([k, v]) => v !== '' && (query[k] = String(v)))
    if (sort.value !== 'date') query.sort = sort.value
    if (order.value !== 'desc') query.order = order.value
    if (page.value > 1) query.page = String(page.value)
    if (perPage.value !== 25) query.per_page = String(perPage.value)
    router.replace({ query })
  },
  { deep: true },
)

const enabled = computed(() => !!activeId.value)
const list = useQuery({
  queryKey: ['media-list', activeId, params],
  queryFn: () => api.media.list(params.value),
  enabled,
  placeholderData: keepPreviousData,
})
const stats = useQuery({ queryKey: ['stats', activeId], queryFn: api.media.stats, enabled })

const activeFilterCount = computed(() => Object.values(filters).filter((v) => v !== '').length)
function resetFilters() {
  searchInput.value = ''
  Object.assign(filters, { search: '', alt_status: '', orphan: '', mime_type: '', date_from: '', date_to: '', parent_id: '', usage: '', duplicates: '' })
}

function toggleSort(col: string) {
  if (sort.value === col) order.value = order.value === 'asc' ? 'desc' : 'asc'
  else {
    sort.value = col
    order.value = col === 'date' || col === 'size' ? 'desc' : 'asc'
  }
}
const sortIcon = (col: string) => (sort.value !== col ? 'unfold_more' : order.value === 'asc' ? 'arrow_upward' : 'arrow_downward')
const ariaSort = (col: string) => (sort.value !== col ? 'none' : order.value === 'asc' ? 'ascending' : 'descending')

// ---- selection
const selected = ref(new Set<number>())
const items = computed(() => list.data.value?.items ?? [])
const allOnPage = computed(() => items.value.length > 0 && items.value.every((m) => selected.value.has(m.id)))
function togglePage() {
  const s = new Set(selected.value)
  if (allOnPage.value) items.value.forEach((m) => s.delete(m.id))
  else items.value.forEach((m) => s.add(m.id))
  selected.value = s
}
function toggleOne(id: number) {
  const s = new Set(selected.value)
  s.has(id) ? s.delete(id) : s.add(id)
  selected.value = s
}
const selectingAll = ref(false)
async function selectAllMatching() {
  selectingAll.value = true
  try {
    selected.value = new Set((await api.media.ids(apiFilters.value)).ids)
  } catch (e) {
    toasts.error(t('common.error'), errorMessage(e))
  } finally {
    selectingAll.value = false
  }
}

// ---- bulk delete selected
const confirmOpen = ref(false)
const preview = ref<Media[]>([])
const previewBytes = ref(0)
async function openDelete() {
  const ids = [...selected.value]
  const onPage = items.value.filter((m) => selected.value.has(m.id))
  preview.value = onPage
  previewBytes.value = onPage.reduce((a, m) => a + (m.file_size_bytes ?? 0), 0)
  if (ids.length > onPage.length) {
    // Fetch details for the rest so the summary is accurate.
    try {
      const all = await api.media.list({ ...apiFilters.value, per_page: 200, page: 1 })
      const map = new Map(all.items.map((m) => [m.id, m]))
      preview.value = ids.map((id) => map.get(id) ?? onPage.find((m) => m.id === id)).filter(Boolean) as Media[]
      previewBytes.value = preview.value.reduce((a, m) => a + (m.file_size_bytes ?? 0), 0)
    } catch {
      /* summary falls back to the visible page */
    }
  }
  confirmOpen.value = true
}
function afterDelete() {
  selected.value = new Set()
}

// ---- sync
const { job: syncJob, follow: followSync } = useJob((j) => {
  qc.invalidateQueries()
  connections.load()
  j.status === 'done' ? toasts.success(t('dashboard.syncDone', { count: formatNumber(j.result.fetched) })) : toasts.error(t('dashboard.syncFailed'), j.message)
})
watch(
  () => stats.data.value?.sync_job,
  (j) => j && j.status === 'running' && syncJob.value?.id !== j.id && followSync(j),
  { immediate: true },
)
const syncing = computed(() => syncJob.value?.status === 'running' || syncJob.value?.status === 'queued')
async function sync() {
  try {
    followSync(await api.media.sync())
  } catch (e) {
    toasts.error(t('dashboard.syncFailed'), errorMessage(e))
  }
}

// ---- export
function exportAs(format: 'csv' | 'json', onlySelected: boolean) {
  download(api.media.exportUrl(format, { ...apiFilters.value, sort: sort.value, order: order.value, ids: onlySelected ? [...selected.value].join(',') : undefined }))
}

// ---- drawer
const drawerId = ref<number | null>(route.query.id ? Number(route.query.id) : null)
function onSaved() {
  qc.invalidateQueries({ queryKey: ['media-list'] })
  qc.invalidateQueries({ queryKey: ['stats'] })
}
async function copy(url: string | null) {
  if (url && (await copyText(url))) toasts.info(t('common.copied'))
}
const parentIcon = (type: string | null) => ({ page: 'web', product: 'shopping_bag' })[type ?? ''] ?? 'article'
</script>

<template>
  <div>
    <PageHeader :title="t('nav.media')">
      <template #badge>
        <span v-if="list.data.value" class="badge-accent">{{ t('media.files', { count: formatNumber(stats.data.value?.total ?? list.data.value.total) }) }}</span>
      </template>
      <template v-if="connections.active" #subtitle>{{ t('media.subtitle') }} <span class="mono">{{ hostOf(connections.active.site_url) }}</span></template>
      <template v-if="connections.active" #actions>
        <div v-if="stats.data.value?.total" class="card flex items-center gap-3 px-4 py-2">
          <DonutChart :value="stats.data.value.alt_coverage_percent ?? 0" :size="40" :stroke="5"><span /></DonutChart>
          <div>
            <p class="eyebrow">{{ t('dashboard.altCoverage') }}</p>
            <p class="text-body-md font-semibold">{{ stats.data.value.alt_coverage_percent }}% <span class="font-normal text-warning">({{ t('media.withoutAltCount', { count: formatNumber(stats.data.value.without_alt) }) }})</span></p>
          </div>
        </div>
        <button class="btn-primary" :disabled="syncing" @click="sync"><span class="icon" :class="{ 'animate-spin': syncing }">sync</span>{{ t('media.sync') }}</button>
        <DropdownMenu align="right" width="w-60">
          <template #trigger="{ toggle, open }">
            <button class="btn-secondary" :aria-expanded="open" @click="toggle"><span class="icon">download</span>{{ t('media.export') }}<span class="icon text-[18px]">expand_more</span></button>
          </template>
          <template #default="{ close }">
            <button class="flex w-full items-center gap-2 px-4 py-2 text-left hover:bg-surface-low" @click="exportAs('csv', false); close()"><span class="icon text-[18px]">table_view</span>{{ t('media.exportCsvFiltered') }}</button>
            <button class="flex w-full items-center gap-2 px-4 py-2 text-left hover:bg-surface-low" @click="exportAs('json', false); close()"><span class="icon text-[18px]">data_object</span>{{ t('media.exportJsonFiltered') }}</button>
            <template v-if="selected.size">
              <div class="my-1 border-t border-border" />
              <button class="flex w-full items-center gap-2 px-4 py-2 text-left hover:bg-surface-low" @click="exportAs('csv', true); close()"><span class="icon text-[18px]">checklist</span>{{ t('media.exportSelected', { count: selected.size }) }}</button>
            </template>
          </template>
        </DropdownMenu>
      </template>
    </PageHeader>

    <NoConnection v-if="connections.loaded && !connections.active" />

    <template v-else-if="connections.active">
      <div v-if="syncing && syncJob" class="card mb-4 p-4" aria-live="polite">
        <div class="mb-2 flex justify-between text-body-sm"><span class="font-semibold">{{ t('media.syncing') }}</span><span class="mono">{{ syncJob.percent }}%</span></div>
        <ProgressBar :value="syncJob.percent" :indeterminate="!syncJob.total" :label="t('media.syncing')" />
      </div>

      <UsageScanPanel class="mb-4" compact />

      <!-- Filters -->
      <section class="card mb-4 p-4" :aria-label="t('media.filters')">
        <fieldset :disabled="syncing" class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-8">
          <label class="relative sm:col-span-2">
            <span class="sr-only">{{ t('media.search') }}</span>
            <span class="icon pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-muted">search</span>
            <input v-model="searchInput" type="search" class="input pl-9" :placeholder="t('media.searchPlaceholder')" />
          </label>
          <label><span class="sr-only">{{ t('media.altStatus') }}</span>
            <select v-model="filters.alt_status" class="select">
              <option value="">{{ t('media.altStatus') }}: {{ t('common.all') }}</option>
              <option value="with">{{ t('media.altWith') }}</option>
              <option value="without">{{ t('media.altWithout') }}</option>
            </select>
          </label>
          <label><span class="sr-only">{{ t('usage.filter') }}</span>
            <select v-model="filters.usage" class="select">
              <option value="">{{ t('usage.filter') }}: {{ t('common.all') }}</option>
              <option value="in_use">{{ t('usage.filterInUse') }}</option>
              <option value="not_found">{{ t('usage.filterNotFound') }}</option>
              <option value="unscanned">{{ t('usage.filterUnscanned') }}</option>
            </select>
          </label>
          <label><span class="sr-only">{{ t('media.orphanFilter') }}</span>
            <select v-model="filters.orphan" class="select">
              <option value="">{{ t('media.orphanFilter') }}: {{ t('common.all') }}</option>
              <option value="orphan">{{ t('media.orphanOnly') }}</option>
              <option value="attached">{{ t('media.attachedOnly') }}</option>
            </select>
          </label>
          <label><span class="sr-only">{{ t('dup.filter') }}</span>
            <select v-model="filters.duplicates" class="select">
              <option value="">{{ t('dup.filter') }}: {{ t('common.all') }}</option>
              <option value="likely">{{ t('dup.filterLikely') }}</option>
              <option value="possible">{{ t('dup.filterPossible') }}</option>
              <option value="any">{{ t('dup.filterAny') }}</option>
              <option value="originals">{{ t('dup.filterOriginals') }}</option>
            </select>
          </label>
          <label><span class="sr-only">{{ t('media.mimeType') }}</span>
            <select v-model="filters.mime_type" class="select">
              <option value="">{{ t('media.mimeType') }}: {{ t('common.all') }}</option>
              <option value="image">image/*</option>
              <option v-for="m in stats.data.value?.by_mime ?? []" :key="m.mime_type" :value="m.mime_type">{{ m.mime_type }} ({{ m.count }})</option>
            </select>
          </label>
          <label><span class="sr-only">{{ t('media.postParent') }}</span>
            <select v-model="filters.parent_id" class="select">
              <option value="">{{ t('media.postParent') }}: {{ t('common.all') }}</option>
              <option v-for="p in stats.data.value?.top_parents ?? []" :key="p.id" :value="p.id">{{ p.title }} ({{ p.count }})</option>
            </select>
          </label>
          <label class="flex items-center gap-2 sm:col-span-1 xl:col-span-2">
            <span class="shrink-0 text-body-sm text-ink-variant">{{ t('media.uploadedFrom') }}</span>
            <input v-model="filters.date_from" type="date" class="input py-1.5" :aria-label="t('media.dateFrom')" />
            <span class="text-muted">–</span>
            <input v-model="filters.date_to" type="date" class="input py-1.5" :aria-label="t('media.dateTo')" />
          </label>
          <div class="flex items-center gap-3 sm:col-span-1 xl:col-span-4 xl:justify-end">
            <span class="text-body-sm text-ink-variant">{{ t('media.activeFilters') }}: <span class="mono">{{ activeFilterCount || t('common.none') }}</span></span>
            <button class="btn-soft btn-sm" :disabled="!activeFilterCount" @click="resetFilters"><span class="icon text-[18px]">restart_alt</span>{{ t('common.reset') }}</button>
          </div>
        </fieldset>
      </section>

      <!-- Selection bar -->
      <div class="card mb-4 flex flex-wrap items-center gap-4 px-4 py-3">
        <span class="text-body-md"><strong>{{ formatNumber(list.data.value?.total ?? 0) }}</strong> {{ t('media.items') }}</span>
        <span class="h-5 w-px bg-border" />
        <span class="text-body-md" :class="{ 'text-accent': selected.size > 0 }"><strong>{{ formatNumber(selected.size) }}</strong> {{ t('media.selected') }}</span>
        <button v-if="list.data.value && selected.size < list.data.value.total && list.data.value.total > 0" class="text-body-sm font-semibold text-accent hover:underline" :disabled="selectingAll" @click="selectAllMatching">
          {{ t('media.selectAllMatching', { count: formatNumber(list.data.value.total) }) }}
        </button>
        <button v-if="selected.size" class="text-body-sm text-ink-variant hover:underline" @click="selected = new Set()">{{ t('media.clearSelection') }}</button>
        <button class="btn-danger ml-auto" :disabled="!selected.size" @click="openDelete"><span class="icon">delete</span>{{ t('media.deleteSelected') }}</button>
      </div>

      <!-- Table -->
      <section class="card overflow-hidden">
        <div class="overflow-x-auto">
          <table class="table min-w-[900px]">
            <thead>
              <tr>
                <th class="w-10"><input type="checkbox" class="checkbox" :checked="allOnPage" :aria-label="t('media.selectPage')" @change="togglePage" /></th>
                <th class="w-24">{{ t('media.col.image') }}</th>
                <th :aria-sort="ariaSort('url')"><button class="flex items-center gap-1 uppercase" @click="toggleSort('url')">URL <span class="icon text-[16px]">{{ sortIcon('url') }}</span></button></th>
                <th :aria-sort="ariaSort('alt_text')"><button class="flex items-center gap-1 uppercase" @click="toggleSort('alt_text')">{{ t('media.col.alt') }} <span class="icon text-[16px]">{{ sortIcon('alt_text') }}</span></button></th>
                <th :aria-sort="ariaSort('parent')"><button class="flex items-center gap-1 uppercase" @click="toggleSort('parent')">{{ t('media.col.usedIn') }} <span class="icon text-[16px]">{{ sortIcon('parent') }}</span></button></th>
                <th class="text-right" :aria-sort="ariaSort('size')"><button class="ml-auto flex items-center gap-1 uppercase" @click="toggleSort('size')">{{ t('media.col.size') }} <span class="icon text-[16px]">{{ sortIcon('size') }}</span></button></th>
                <th class="text-right" :aria-sort="ariaSort('date')"><button class="ml-auto flex items-center gap-1 uppercase" @click="toggleSort('date')">{{ t('media.col.date') }} <span class="icon text-[16px]">{{ sortIcon('date') }}</span></button></th>
              </tr>
            </thead>
            <tbody v-if="list.isLoading.value">
              <tr v-for="i in 6" :key="i"><td colspan="7"><SkeletonBlock class="h-14" /></td></tr>
            </tbody>
            <tbody v-else-if="items.length" :class="{ 'opacity-60': list.isFetching.value }">
              <tr
                v-for="m in items"
                :key="m.id"
                class="cursor-pointer"
                :class="selected.has(m.id) && '!bg-accent-soft/50'"
                tabindex="0"
                @click="drawerId = m.id"
                @keydown.enter.self="drawerId = m.id"
              >
                <td @click.stop><input type="checkbox" class="checkbox" :checked="selected.has(m.id)" :aria-label="t('media.selectItem', { id: m.id })" @change="toggleOne(m.id)" /></td>
                <td>
                  <div class="group relative h-16 w-16">
                    <img v-if="m.thumbnail_url && m.mime_type?.startsWith('image/')" :src="m.thumbnail_url" :alt="m.alt_text ?? ''" class="h-16 w-16 rounded-md border border-border object-cover" loading="lazy" />
                    <div v-else class="flex h-16 w-16 items-center justify-center rounded-md bg-surface-low text-muted"><span class="icon">description</span></div>
                    <img
                      v-if="m.source_url && m.mime_type?.startsWith('image/')"
                      :src="m.thumbnail_url ?? m.source_url"
                      alt=""
                      class="pointer-events-none absolute left-20 top-0 z-20 hidden h-48 w-48 rounded-lg border border-border bg-surface object-contain shadow-xl group-hover:block"
                      loading="lazy"
                    />
                  </div>
                </td>
                <td class="max-w-[340px]">
                  <div class="flex items-center gap-1">
                    <span class="mono truncate">{{ shortUrl(m.source_url) }}</span>
                    <button class="icon-btn h-7 w-7 shrink-0" :aria-label="t('media.copyUrl')" @click.stop="copy(m.source_url)"><span class="icon text-[16px]">content_copy</span></button>
                    <a :href="m.source_url ?? '#'" target="_blank" rel="noopener" class="icon-btn h-7 w-7 shrink-0" :aria-label="t('media.openFile')" @click.stop><span class="icon text-[16px]">open_in_new</span></a>
                  </div>
                  <p class="mono text-muted">ID: #{{ m.id }} · {{ m.mime_type }}</p>
                  <DuplicateBadge v-if="m.dup_kind" :media="m" class="mt-1" />
                </td>
                <td><AltTextCell :media="m" @saved="onSaved" /></td>
                <td>
                  <div class="flex flex-col items-start gap-1">
                    <UsageBadge :media="m" />
                    <span v-if="m.is_orphan" class="badge-neutral normal-case" :title="t('media.noParentTitle')"><span class="icon text-[14px]">link_off</span>{{ t('media.noParent') }}</span>
                    <a v-else :href="m.post_parent_url ?? '#'" target="_blank" rel="noopener" class="badge-accent max-w-[200px] normal-case" :title="t('media.parentTitle', { title: m.post_parent_title })" @click.stop>
                      <span class="icon text-[14px]">{{ parentIcon(m.post_parent_type) }}</span><span class="truncate">{{ m.post_parent_title }}</span>
                    </a>
                  </div>
                </td>
                <td class="mono text-right">{{ formatBytes(m.file_size_bytes) }}</td>
                <td class="text-right text-body-sm">{{ formatDate(m.uploaded_at) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <EmptyState v-if="!list.isLoading.value && !items.length && activeFilterCount" icon="filter_alt_off" :title="t('media.noResults')" :text="t('media.noResultsText')">
          <button class="btn-secondary" @click="resetFilters">{{ t('media.resetFilters') }}</button>
        </EmptyState>
        <EmptyState v-else-if="!list.isLoading.value && !items.length" icon="photo_library" :title="t('media.empty')" :text="t('media.emptyText')">
          <button class="btn-primary" :disabled="syncing" @click="sync"><span class="icon">sync</span>{{ t('media.sync') }}</button>
        </EmptyState>
        <PaginationBar
          v-if="list.data.value && list.data.value.total"
          v-model:page="page"
          v-model:per-page="perPage"
          class="border-t border-border"
          :pages="list.data.value.pages"
          :total="list.data.value.total"
          @update:per-page="page = 1"
        />
      </section>
    </template>

    <MediaDrawer :media-id="drawerId" @close="drawerId = null" @changed="onSaved" @open="drawerId = $event" />
    <BulkDeleteConfirm
      :open="confirmOpen"
      :count="selected.size"
      :bytes="previewBytes"
      :preview="preview"
      :ids="[...selected]"
      :label="t('media.manualSelection')"
      @close="confirmOpen = false"
      @finished="afterDelete"
    />
  </div>
</template>
