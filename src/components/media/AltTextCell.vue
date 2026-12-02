<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { api, errorMessage } from '@/api/client'
import type { Media } from '@/api/types'
import { useToasts } from '@/stores/toast'

/** Inline alt-text editor: click → input → Enter saves to WordPress, Esc cancels. */
const props = defineProps<{ media: Media }>()
const emit = defineEmits<{ saved: [Media] }>()
const { t } = useI18n()
const toasts = useToasts()
const editing = ref(false)
const saving = ref(false)
const value = ref('')
const input = ref<HTMLInputElement>()

async function start() {
  value.value = props.media.alt_text ?? ''
  editing.value = true
  await nextTick()
  input.value?.focus()
  input.value?.select()
}

async function save() {
  if (saving.value || !editing.value) return
  const next = value.value.trim()
  if (next === (props.media.alt_text ?? '')) {
    editing.value = false
    return
  }
  saving.value = true
  try {
    const updated = await api.media.update(props.media.id, { alt_text: next })
    editing.value = false
    emit('saved', updated)
    toasts.success(t('media.altSaved', { id: props.media.id }), t('media.altSavedText', { version: updated.version }))
  } catch (e) {
    toasts.error(t('media.altSaveFailed'), errorMessage(e))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <!-- Alt text only applies to images: documents (PDF), video etc. get an empty cell. -->
  <div v-if="!media.is_image" class="min-w-[180px]" :aria-label="t('media.altNotApplicable')" />
  <div v-else class="min-w-[180px]" @click.stop>
    <div v-if="editing" class="relative">
      <input
        ref="input"
        v-model="value"
        class="input py-1.5 pr-16 text-body-sm"
        maxlength="200"
        :disabled="saving"
        :aria-label="t('media.altText')"
        @keydown.enter.prevent="save"
        @keydown.esc.prevent="editing = false"
        @blur="!saving && save()"
      />
      <span class="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-muted">
        <span v-if="saving" class="icon animate-spin text-[16px] text-accent">progress_activity</span>
        <span v-else>{{ value.length }}/200</span>
      </span>
      <p class="mt-1 text-[11px] text-muted">{{ t('media.altEditHint') }}</p>
    </div>
    <button
      v-else
      class="group flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-left text-body-sm"
      :class="media.has_alt ? 'bg-surface-low hover:bg-surface-container' : 'bg-warning-soft text-warning hover:brightness-95'"
      :aria-label="t('media.editAltFor', { id: media.id })"
      @click="start"
    >
      <span class="min-w-0 flex-1 truncate">{{ media.has_alt ? media.alt_text : `⚠ ${t('media.altEmpty')}` }}</span>
      <span class="icon text-[16px] opacity-60 group-hover:opacity-100">edit</span>
    </button>
  </div>
</template>
