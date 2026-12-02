<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Media } from '@/api/types'
import { formatNumber } from '@/lib/format'

/** Site usage from the last scan: on site (where) / not found / not scanned yet. */
const props = defineProps<{ media: Pick<Media, 'usage_count' | 'usage_regions' | 'is_orphan'> }>()
const { t } = useI18n()

const ORDER = ['header', 'footer', 'content', 'meta', 'stylesheet'] as const
const regions = computed(() => ORDER.filter((r) => props.media.usage_regions.includes(r)).map((r) => t(`usage.region.${r}`)))
</script>

<template>
  <span
    v-if="media.usage_count && media.usage_count > 0"
    class="badge-success max-w-[220px] normal-case"
    :title="t('usage.onSiteTitle', { pages: formatNumber(media.usage_count), where: regions.join(', ') })"
  >
    <span class="icon text-[14px]">visibility</span>
    <span class="truncate">{{ t('usage.onSite') }} · {{ regions.join(', ') }}</span>
  </span>
  <span v-else-if="media.usage_count === 0" :class="media.is_orphan ? 'badge-danger' : 'badge-warning'" class="normal-case" :title="t('usage.notFoundTitle')">
    <span class="icon text-[14px]">visibility_off</span>{{ t('usage.notFound') }}
  </span>
  <span v-else class="badge-neutral normal-case" :title="t('usage.unscannedTitle')">
    <span class="icon text-[14px]">help</span>{{ t('usage.unscanned') }}
  </span>
</template>
