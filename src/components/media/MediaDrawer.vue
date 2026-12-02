<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { api, errorMessage } from '@/api/client'
import type { MediaDetail, Revision } from '@/api/types'
import { useToasts } from '@/stores/toast'
import { copyText, formatBytes, formatDateTime, shortUrl, timeAgo } from '@/lib/format'
import { diffWords } from '@/lib/diff'
import BaseDrawer from '@/components/ui/BaseDrawer.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import UsageBadge from '@/components/media/UsageBadge.vue'
import DuplicateBadge from '@/components/media/DuplicateBadge.vue'

function fileName(url: string | null): string {
  return url ? decodeURIComponent(url.split('/').pop() ?? url) : '—'
}

function shortPage(url: string): string {
  try {
    const u = new URL(url)
    return u.pathname + u.search
  } catch {
    return url
  }
}

const props = defineProps<{ mediaId: number | null }>()
const emit = defineEmits<{ close: []; changed: []; open: [number] }>()
const { t } = useI18n()
const toasts = useToasts()
const qc = useQueryClient()

type Tab = 'details' | 'history' | 'diff'
const tab = ref<Tab>('details')
const id = computed(() => props.mediaId)

const media = useQuery({ queryKey: ['media', id], queryFn: () => api.media.get(id.value!), enabled: computed(() => id.value !== null) })
const revs = useQuery({ queryKey: ['revisions', id], queryFn: () => api.media.revisions(id.value!), enabled: computed(() => id.value !== null) })

const FIELDS = ['alt_text', 'title', 'caption', 'description'] as const
type Field = (typeof FIELDS)[number]
const form = ref<Record<Field, string>>({ alt_text: '', title: '', caption: '', description: '' })
const saving = ref(false)

watch(
  () => media.data.value,
  (m) => {
    if (m) form.value = { alt_text: m.alt_text ?? '', title: m.title ?? '', caption: m.caption ?? '', description: m.description ?? '' }
  },
  { immediate: true },
)
watch(id, () => (tab.value = 'details'))

const dirty = computed(() => {
  const m = media.data.value
  return !!m && FIELDS.some((f) => form.value[f] !== (m[f] ?? ''))
})

function refresh(m?: MediaDetail) {
  if (m) qc.setQueryData(['media', id], m)
  qc.invalidateQueries({ queryKey: ['media', id] })
  qc.invalidateQueries({ queryKey: ['revisions', id] })
  emit('changed')
}

async function save() {
  const m = media.data.value
  if (!m) return
  const changes = Object.fromEntries(FIELDS.filter((f) => form.value[f] !== (m[f] ?? '')).map((f) => [f, form.value[f]]))
  saving.value = true
  try {
    const updated = await api.media.update(m.id, changes)
    refresh(updated)
    toasts.success(t('media.saved', { id: m.id }), t('media.altSavedText', { version: updated.version }))
  } catch (e) {
    toasts.error(t('media.saveFailed'), errorMessage(e))
  } finally {
    saving.value = false
  }
}

// ---- diff
const left = ref<number | null>(null)
const right = ref<number | null>(null)
watch(
  () => revs.data.value,
  (list) => {
    if (list && list.length >= 2) {
      right.value = list[0].version
      left.value = list[1].version
    }
  },
  { immediate: true },
)
const revA = computed(() => revs.data.value?.find((r) => r.version === left.value))
const revB = computed(() => revs.data.value?.find((r) => r.version === right.value))
function compareWith(r: Revision) {
  const list = revs.data.value ?? []
  right.value = list[0]?.version ?? r.version
  left.value = r.version === right.value ? (list[1]?.version ?? r.version) : r.version
  tab.value = 'diff'
}

// ---- rollback
const rollbackTarget = ref<Revision | null>(null)
const rolling = ref(false)
async function doRollback() {
  const m = media.data.value
  const target = rollbackTarget.value
  if (!m || !target) return
  const previous = revs.data.value?.[0]?.version
  rolling.value = true
  try {
    const result = await api.media.rollback(m.id, target.version)
    rollbackTarget.value = null
    refresh(result)
    toasts.success(t('media.rollbackDone', { version: target.version }), t('media.rollbackDoneText', { version: result.version }), previous
      ? {
          label: t('media.undo'),
          run: async () => {
            try {
              refresh(await api.media.rollback(m.id, previous))
              toasts.info(t('media.undone', { version: previous }))
            } catch (e) {
              toasts.error(t('media.rollbackFailed'), errorMessage(e))
            }
          },
        }
      : undefined)
  } catch (e) {
    toasts.error(t('media.rollbackFailed'), errorMessage(e))
  } finally {
    rolling.value = false
  }
}

const sizes = computed(() => Object.entries(media.data.value?.media_details?.sizes ?? {}))
const exif = computed(() =>
  Object.entries(media.data.value?.media_details?.image_meta ?? {}).filter(([, v]) => v !== '' && v !== '0' && !(Array.isArray(v) && !v.length)),
)
const sourceBadge = (s: string) => ({ original: 'badge-neutral', inline_edit: 'badge-accent', rollback: 'badge-warning', csv_import: 'badge-success' })[s] ?? 'badge-neutral'

async function copy(text: string | null | undefined) {
  if (text && (await copyText(text))) toasts.info(t('common.copied'))
}
</script>

<template>
  <BaseDrawer :open="mediaId !== null" :title="t('media.drawerTitle')" width="max-w-2xl" @close="emit('close')">
    <template #header>
      <div v-if="media.data.value" class="space-y-2">
        <div class="flex flex-wrap items-center gap-2">
          <span class="badge-accent mono normal-case">WP attachment #{{ media.data.value.id }}</span>
          <span class="badge-neutral mono normal-case">{{ media.data.value.mime_type }}</span>
          <UsageBadge :media="media.data.value" />
          <DuplicateBadge v-if="media.data.value.dup_kind" :media="media.data.value" />
          <span v-if="media.data.value.is_orphan" class="badge-neutral normal-case">{{ t('media.noParent') }}</span>
          <span v-if="media.data.value.revision_count" class="badge-neutral">{{ t('media.versions', { count: media.data.value.revision_count }) }}</span>
        </div>
        <h2 class="break-all text-headline-sm">{{ media.data.value.title || shortUrl(media.data.value.source_url) }}</h2>
        <p v-if="media.data.value.post_parent_id" class="flex items-center gap-1 text-body-sm text-ink-variant">
          <span class="icon text-[16px] text-success">link</span>{{ t('media.attachedTo') }}
          <a :href="media.data.value.post_parent_url ?? '#'" target="_blank" rel="noopener" class="font-semibold text-accent hover:underline">{{ media.data.value.post_parent_title }}</a>
        </p>
      </div>
      <h2 v-else class="text-headline-sm">{{ t('media.drawerTitle') }}</h2>
    </template>

    <div v-if="media.isLoading.value" class="space-y-4 p-6"><SkeletonBlock class="h-48" /><SkeletonBlock class="h-10" /><SkeletonBlock class="h-10" /></div>
    <div v-else-if="media.isError.value" class="p-6 text-danger">{{ errorMessage(media.error.value) }}</div>
    <template v-else-if="media.data.value">
      <div role="tablist" class="sticky top-0 z-10 flex gap-1 border-b border-border bg-surface px-6">
        <button
          v-for="tb in (['details', 'history', 'diff'] as Tab[])"
          :key="tb"
          role="tab"
          :aria-selected="tab === tb"
          class="-mb-px flex items-center gap-1.5 border-b-2 px-3 py-3 text-body-md"
          :class="tab === tb ? 'border-accent font-semibold text-accent' : 'border-transparent text-ink-variant hover:text-ink'"
          @click="tab = tb"
        >
          <span class="icon text-[18px]">{{ { details: 'info', history: 'history', diff: 'difference' }[tb] }}</span>
          {{ t(`media.tab.${tb}`) }}<template v-if="tb === 'history' && revs.data.value?.length"> ({{ revs.data.value.length }})</template>
        </button>
      </div>

      <!-- DETAILS -->
      <div v-if="tab === 'details'" class="space-y-6 p-6">
        <a :href="media.data.value.source_url ?? '#'" target="_blank" rel="noopener" class="block overflow-hidden rounded-lg border border-border bg-surface-low">
          <img
            v-if="media.data.value.mime_type?.startsWith('image/')"
            :src="media.data.value.media_details?.sizes?.large?.source_url ?? media.data.value.source_url ?? ''"
            :alt="media.data.value.alt_text ?? ''"
            class="max-h-72 w-full object-contain"
          />
          <div v-else class="flex h-32 items-center justify-center gap-2 text-muted"><span class="icon text-[32px]">description</span>{{ media.data.value.mime_type }}</div>
        </a>

        <section>
          <h3 class="eyebrow mb-2">{{ t('usage.whereUsed') }}</h3>
          <div v-if="media.data.value.usage_count === null" class="rounded-lg bg-surface-low p-4 text-body-sm text-ink-variant">
            <p class="flex items-center gap-2"><span class="icon text-[18px] text-muted">help</span>{{ t('usage.drawerUnscanned') }}</p>
          </div>
          <div v-else-if="media.data.value.usage_count === 0" class="rounded-lg p-4 text-body-sm" :class="media.data.value.is_orphan ? 'bg-danger-soft' : 'bg-warning-soft'">
            <p class="flex items-center gap-2 font-semibold"><span class="icon text-[18px]">visibility_off</span>{{ t('usage.drawerNotFound') }}</p>
            <p class="mt-1 text-ink-variant">{{ t('usage.drawerNotFoundText', { when: formatDateTime(media.data.value.usage_checked_at) }) }}</p>
          </div>
          <template v-else>
            <p class="mb-2 flex items-center gap-2 text-body-sm text-success">
              <span class="icon icon-fill text-[18px]">verified</span>{{ t('usage.drawerInUse', { pages: media.data.value.usage_count }) }}
            </p>
            <ul class="divide-y divide-border rounded-lg border border-border">
              <li v-for="(u, i) in media.data.value.usage" :key="i" class="flex items-center gap-3 px-4 py-2">
                <span class="badge-success w-24 justify-center normal-case">{{ t(`usage.region.${u.region}`) }}</span>
                <a :href="u.page_url" target="_blank" rel="noopener" class="mono min-w-0 flex-1 truncate text-accent hover:underline">{{ shortPage(u.page_url) }}</a>
                <span v-if="u.page_count > 1" class="shrink-0 text-body-sm text-muted">{{ t('usage.onPages', { n: u.page_count }) }}</span>
              </li>
            </ul>
            <p class="mt-2 text-body-sm text-muted">{{ t('usage.samplesNote') }}</p>
          </template>
          <p v-if="media.data.value.post_parent_id" class="mt-2 text-body-sm text-ink-variant">
            {{ t('media.uploadedTo') }}: <a :href="media.data.value.post_parent_url ?? '#'" target="_blank" rel="noopener" class="text-accent hover:underline">{{ media.data.value.post_parent_title }}</a>
          </p>
        </section>

        <section v-if="media.data.value.duplicate_group.length">
          <h3 class="eyebrow mb-2">{{ t('dup.sectionTitle', { n: media.data.value.duplicate_group.length }) }}</h3>
          <p class="mb-2 text-body-sm text-ink-variant">{{ t('dup.sectionText') }}</p>
          <ul class="divide-y divide-border rounded-lg border border-border">
            <li v-for="d in media.data.value.duplicate_group" :key="d.id" class="flex items-center gap-3 px-4 py-2" :class="d.is_self && 'bg-accent-soft/50'">
              <button class="mono shrink-0 text-accent hover:underline" :disabled="d.is_self" @click="emit('open', d.id)">#{{ d.id }}</button>
              <span class="mono min-w-0 flex-1 truncate" :title="d.source_url ?? ''">{{ fileName(d.source_url) }}</span>
              <span class="mono shrink-0 text-muted">{{ formatBytes(d.file_size_bytes, 1) }}</span>
              <DuplicateBadge :media="d" />
              <UsageBadge :media="d" />
            </li>
          </ul>
          <p class="mt-2 text-body-sm text-muted">{{ t('dup.sizeNote') }}</p>
        </section>

        <form class="space-y-4" @submit.prevent="save">
          <label v-if="media.data.value.is_image" class="block">
            <span class="field-label flex justify-between">{{ t('media.altText') }}<span class="normal-case text-muted">{{ form.alt_text.length }}/200</span></span>
            <input v-model="form.alt_text" class="input" maxlength="200" :class="!form.alt_text && 'border-warning'" :placeholder="t('media.altPlaceholder')" />
          </label>
          <label class="block"><span class="field-label">{{ t('media.titleField') }}</span><input v-model="form.title" class="input" /></label>
          <label class="block"><span class="field-label">{{ t('media.caption') }}</span><textarea v-model="form.caption" class="input" rows="2" /></label>
          <label class="block"><span class="field-label">{{ t('media.description') }}</span><textarea v-model="form.description" class="input" rows="3" /></label>
          <div class="flex gap-2">
            <button type="submit" class="btn-primary flex-1" :disabled="!dirty || saving">
              <span class="icon text-[18px]" :class="{ 'animate-spin': saving }">{{ saving ? 'progress_activity' : 'save' }}</span>{{ t('media.saveChanges') }}
            </button>
            <button v-if="dirty" type="button" class="btn-secondary" @click="media.data.value && (form = { alt_text: media.data.value.alt_text ?? '', title: media.data.value.title ?? '', caption: media.data.value.caption ?? '', description: media.data.value.description ?? '' })">{{ t('common.reset') }}</button>
          </div>
        </form>

        <section>
          <h3 class="eyebrow mb-2">{{ t('media.fileInfo') }}</h3>
          <dl class="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-surface-low p-4 text-body-sm">
            <dt class="text-ink-variant">{{ t('media.dimensions') }}</dt><dd class="mono text-right">{{ media.data.value.width ? `${media.data.value.width} × ${media.data.value.height} px` : '—' }}</dd>
            <dt class="text-ink-variant">{{ t('media.size') }}</dt><dd class="mono text-right">{{ formatBytes(media.data.value.file_size_bytes, 1) }}</dd>
            <dt class="text-ink-variant">{{ t('media.uploaded') }}</dt><dd class="text-right">{{ formatDateTime(media.data.value.uploaded_at) }}</dd>
            <dt class="text-ink-variant">{{ t('media.modified') }}</dt><dd class="text-right">{{ formatDateTime(media.data.value.modified_at) }}</dd>
            <dt class="text-ink-variant">{{ t('media.synced') }}</dt><dd class="text-right">{{ timeAgo(media.data.value.synced_at) }}</dd>
            <dt class="text-ink-variant">{{ t('media.uploadedTo') }}</dt>
            <dd class="text-right">{{ media.data.value.post_parent_id ? `${media.data.value.post_parent_type ?? 'post'} #${media.data.value.post_parent_id}` : t('media.noParent') }}</dd>
          </dl>
        </section>

        <section v-if="sizes.length">
          <h3 class="eyebrow mb-2">{{ t('media.allSizes') }}</h3>
          <ul class="divide-y divide-border rounded-lg border border-border">
            <li v-for="[name, sz] in sizes" :key="name" class="flex items-center gap-3 px-4 py-2">
              <span class="w-20 text-body-sm font-semibold">{{ name }}</span>
              <span class="mono w-24 text-ink-variant">{{ sz.width }}×{{ sz.height }}</span>
              <span class="mono min-w-0 flex-1 truncate text-muted">{{ shortUrl(sz.source_url) }}</span>
              <button class="icon-btn" :aria-label="t('media.copyUrl')" @click="copy(sz.source_url)"><span class="icon text-[18px]">content_copy</span></button>
            </li>
          </ul>
        </section>

        <section v-if="exif.length">
          <h3 class="eyebrow mb-2">EXIF</h3>
          <dl class="grid grid-cols-2 gap-x-4 gap-y-1 rounded-lg bg-surface-low p-4 text-body-sm">
            <template v-for="[k, v] in exif" :key="k"><dt class="text-ink-variant">{{ k }}</dt><dd class="mono text-right">{{ Array.isArray(v) ? v.join(', ') : v }}</dd></template>
          </dl>
        </section>
      </div>

      <!-- HISTORY -->
      <div v-else-if="tab === 'history'" class="p-6">
        <EmptyState v-if="!revs.data.value?.length" icon="history" :title="t('media.noHistory')" :text="t('media.noHistoryText')" />
        <ol v-else class="relative space-y-4 border-l-2 border-border pl-6">
          <li v-for="(r, i) in revs.data.value" :key="r.id" class="relative">
            <span class="absolute -left-[33px] top-3 h-4 w-4 rounded-full border-2 border-surface" :class="i === 0 ? 'bg-accent' : 'bg-border'" />
            <div class="rounded-lg border border-border p-4" :class="i === 0 && 'border-accent bg-accent-soft/40'">
              <div class="flex flex-wrap items-center gap-2">
                <span class="mono font-semibold">v{{ r.version }}</span>
                <span :class="sourceBadge(r.source)">{{ t(`media.source.${r.source}`) }}</span>
                <span v-if="i === 0" class="badge-success">{{ t('media.current') }}</span>
                <span class="ml-auto text-body-sm text-muted">{{ formatDateTime(r.created_at) }} · {{ r.author }}</span>
              </div>
              <p class="mt-2 text-body-md"><span class="text-ink-variant">{{ t('media.altText') }}:</span> {{ r.alt_text || '—' }}</p>
              <p v-if="r.title" class="text-body-sm text-ink-variant">{{ t('media.titleField') }}: {{ r.title }}</p>
              <div v-if="i > 0" class="mt-3 flex gap-2">
                <button class="btn-soft btn-sm" @click="compareWith(r)"><span class="icon text-[16px]">difference</span>{{ t('media.compare') }}</button>
                <button class="btn-secondary btn-sm" @click="rollbackTarget = r"><span class="icon text-[16px]">settings_backup_restore</span>{{ t('media.rollbackTo', { version: r.version }) }}</button>
              </div>
            </div>
          </li>
        </ol>
      </div>

      <!-- DIFF -->
      <div v-else class="space-y-4 p-6">
        <EmptyState v-if="(revs.data.value?.length ?? 0) < 2" icon="difference" :title="t('media.noDiff')" :text="t('media.noDiffText')" />
        <template v-else>
          <div class="grid grid-cols-2 gap-3">
            <label><span class="field-label"><span class="text-danger">●</span> {{ t('media.base') }}</span>
              <select v-model.number="left" class="select"><option v-for="r in revs.data.value" :key="r.id" :value="r.version">v{{ r.version }} · {{ t(`media.source.${r.source}`) }}</option></select>
            </label>
            <label><span class="field-label"><span class="text-success">●</span> {{ t('media.compared') }}</span>
              <select v-model.number="right" class="select"><option v-for="r in revs.data.value" :key="r.id" :value="r.version">v{{ r.version }} · {{ t(`media.source.${r.source}`) }}</option></select>
            </label>
          </div>
          <div v-for="f in FIELDS" :key="f" class="rounded-lg border border-border">
            <p class="eyebrow border-b border-border px-4 py-2">{{ t(`media.field.${f}`) }}</p>
            <div class="grid grid-cols-2 divide-x divide-border text-body-md">
              <p class="whitespace-pre-wrap break-words bg-danger-soft/40 px-4 py-3">{{ revA?.[f] || '—' }}</p>
              <p class="whitespace-pre-wrap break-words bg-success-soft/40 px-4 py-3">
                <template v-for="(p, i) in diffWords(revA?.[f] ?? '', revB?.[f] ?? '')" :key="i">
                  <mark v-if="p.type === 'added'" class="rounded bg-success/25 text-ink">{{ p.text }}</mark>
                  <del v-else-if="p.type === 'removed'" class="text-danger">{{ p.text }}</del>
                  <span v-else>{{ p.text }}</span>
                </template>
              </p>
            </div>
          </div>
          <div class="callout flex items-start gap-3 border-l-accent bg-accent-soft">
            <span class="icon text-accent">verified_user</span>
            <p class="flex-1 text-body-sm">{{ t('media.diffNote') }}</p>
          </div>
          <button v-if="revA && revA.version !== revs.data.value?.[0].version" class="btn-secondary" @click="rollbackTarget = revA ?? null">
            <span class="icon text-[18px]">settings_backup_restore</span>{{ t('media.rollbackTo', { version: revA.version }) }}
          </button>
        </template>
      </div>
    </template>

    <template v-if="media.data.value" #footer>
      <a :href="media.data.value.wp_admin_url" target="_blank" rel="noopener" class="btn-secondary btn-sm"><span class="icon text-[18px]">open_in_new</span>{{ t('media.openInWp') }}</a>
      <button class="btn-ghost btn-sm" @click="copy(media.data.value.source_url)"><span class="icon text-[18px]">content_copy</span>{{ t('media.copyUrl') }}</button>
    </template>
  </BaseDrawer>

  <BaseModal :open="!!rollbackTarget" :title="t('media.rollbackTitle', { version: rollbackTarget?.version })" icon="settings_backup_restore" tone="warning" @close="rollbackTarget = null">
    <p class="text-body-md">{{ t('media.rollbackText', { id: media.data.value?.id, version: rollbackTarget?.version }) }}</p>
    <dl class="mt-4 space-y-2 rounded-lg bg-surface-low p-4 text-body-sm">
      <div v-for="f in FIELDS" :key="f" class="grid grid-cols-3 gap-2">
        <dt class="text-ink-variant">{{ t(`media.field.${f}`) }}</dt>
        <dd class="col-span-2 break-words">{{ rollbackTarget?.[f] || '—' }}</dd>
      </div>
    </dl>
    <p class="mono mt-4 rounded bg-code px-3 py-2 text-code-ink">POST /wp-json/wp/v2/media/{{ media.data.value?.id }}</p>
    <p class="mt-2 text-body-sm text-muted">{{ t('media.rollbackNote') }}</p>
    <template #footer>
      <button class="btn-secondary" @click="rollbackTarget = null">{{ t('common.cancel') }}</button>
      <button class="btn-primary" :disabled="rolling" @click="doRollback">
        <span class="icon text-[18px]" :class="{ 'animate-spin': rolling }">{{ rolling ? 'progress_activity' : 'settings_backup_restore' }}</span>{{ t('media.confirmRollback') }}
      </button>
    </template>
  </BaseModal>
</template>
