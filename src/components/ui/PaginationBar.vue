<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatNumber } from '@/lib/format'

const props = withDefaults(
  defineProps<{ page: number; pages: number; total: number; perPage: number; perPageOptions?: number[]; showPerPage?: boolean }>(),
  { perPageOptions: () => [10, 25, 50, 100], showPerPage: true },
)
const emit = defineEmits<{ 'update:page': [number]; 'update:perPage': [number] }>()
const { t } = useI18n()

const items = computed<(number | '…')[]>(() => {
  const { page, pages } = props
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1)
  const set = new Set([1, 2, page - 1, page, page + 1, pages - 1, pages].filter((p) => p >= 1 && p <= pages))
  const sorted = [...set].sort((a, b) => a - b)
  const out: (number | '…')[] = []
  sorted.forEach((p, i) => {
    if (i && p - sorted[i - 1] > 1) out.push('…')
    out.push(p)
  })
  return out
})
const from = computed(() => (props.total ? (props.page - 1) * props.perPage + 1 : 0))
const to = computed(() => Math.min(props.total, props.page * props.perPage))
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
    <nav class="flex items-center gap-1" :aria-label="t('pagination.label')">
      <button class="icon-btn border border-border" :disabled="page <= 1" :aria-label="t('pagination.prev')" @click="emit('update:page', page - 1)">
        <span class="icon text-[18px]">chevron_left</span>
      </button>
      <template v-for="(p, i) in items" :key="i">
        <span v-if="p === '…'" class="px-2 text-muted">…</span>
        <button
          v-else
          class="h-8 min-w-8 rounded-md px-2 text-body-sm font-medium"
          :class="p === page ? 'bg-accent text-white' : 'border border-border hover:bg-surface-low'"
          :aria-current="p === page ? 'page' : undefined"
          @click="emit('update:page', p)"
        >{{ p }}</button>
      </template>
      <button class="icon-btn border border-border" :disabled="page >= pages" :aria-label="t('pagination.next')" @click="emit('update:page', page + 1)">
        <span class="icon text-[18px]">chevron_right</span>
      </button>
    </nav>
    <div class="flex items-center gap-4 text-body-sm text-ink-variant">
      <span>{{ t('pagination.showing', { from: formatNumber(from), to: formatNumber(to), total: formatNumber(total) }) }}</span>
      <label v-if="showPerPage" class="flex items-center gap-2">
        {{ t('pagination.perPage') }}
        <select class="select w-20 py-1" :value="perPage" @change="emit('update:perPage', Number(($event.target as HTMLSelectElement).value))">
          <option v-for="o in perPageOptions" :key="o" :value="o">{{ o }}</option>
        </select>
      </label>
    </div>
  </div>
</template>
