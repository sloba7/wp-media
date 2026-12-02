<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { Media } from '@/api/types'

/** Duplicate flag from the file name (-1, -2 …) and size. */
defineProps<{ media: Pick<Media, 'dup_kind' | 'dup_of' | 'dup_count'> }>()
const { t } = useI18n()
</script>

<template>
  <span v-if="media.dup_kind === 'exact'" class="badge-warning normal-case" :title="t('dup.likelyTitle', { id: media.dup_of })">
    <span class="icon text-[14px]">content_copy</span>{{ t('dup.likely', { id: media.dup_of }) }}
  </span>
  <span v-else-if="media.dup_kind === 'name'" class="badge-neutral normal-case" :title="t('dup.possibleTitle', { id: media.dup_of })">
    <span class="icon text-[14px]">difference</span>{{ t('dup.possible') }}
  </span>
  <span v-else-if="media.dup_kind === 'original'" class="badge-accent normal-case" :title="t('dup.originalTitle')">
    <span class="icon text-[14px]">library_add_check</span>{{ t('dup.original', { n: (media.dup_count ?? 1) - 1 }) }}
  </span>
</template>
