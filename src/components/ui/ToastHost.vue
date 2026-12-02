<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useToasts } from '@/stores/toast'

const toasts = useToasts()
const { t } = useI18n()
const style = {
  success: { icon: 'check_circle', cls: 'border-l-success', ic: 'text-success' },
  error: { icon: 'error', cls: 'border-l-danger', ic: 'text-danger' },
  warning: { icon: 'warning', cls: 'border-l-warning', ic: 'text-warning' },
  info: { icon: 'info', cls: 'border-l-accent', ic: 'text-accent' },
}
</script>

<template>
  <div class="pointer-events-none fixed bottom-4 right-4 z-[80] flex w-[min(400px,calc(100vw-2rem))] flex-col gap-2" aria-live="polite" role="status">
    <TransitionGroup name="fade">
      <div
        v-for="toast in toasts.items"
        :key="toast.id"
        class="pointer-events-auto flex items-start gap-3 rounded-lg border border-border border-l-4 bg-surface p-4 shadow-lg"
        :class="style[toast.kind].cls"
      >
        <span class="icon icon-fill" :class="style[toast.kind].ic">{{ style[toast.kind].icon }}</span>
        <div class="min-w-0 flex-1">
          <p class="text-title-md text-ink">{{ toast.title }}</p>
          <p v-if="toast.message" class="mt-0.5 break-words text-body-sm text-ink-variant">{{ toast.message }}</p>
          <button v-if="toast.action" class="mt-2 text-body-sm font-semibold text-accent hover:underline" @click="toast.action.run(); toasts.dismiss(toast.id)">
            {{ toast.action.label }}
          </button>
        </div>
        <button class="icon-btn -mr-2 -mt-1 h-7 w-7" :aria-label="t('common.dismiss')" @click="toasts.dismiss(toast.id)">
          <span class="icon text-[18px]">close</span>
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
