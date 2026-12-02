<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const props = withDefaults(defineProps<{ open: boolean; title?: string; width?: string }>(), { width: 'max-w-xl' })
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const panel = ref<HTMLElement>()

function onKey(e: KeyboardEvent) {
  // Let open modals handle Escape first.
  if (e.key === 'Escape' && !document.querySelector('[role="dialog"][aria-modal="true"]')) emit('close')
}
watch(
  () => props.open,
  async (o) => {
    if (o) {
      document.addEventListener('keydown', onKey)
      await nextTick()
      panel.value?.focus()
    } else document.removeEventListener('keydown', onKey)
  },
  { immediate: true },
)
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" class="fixed inset-0 z-[55] bg-black/30" @click="emit('close')" />
    </Transition>
    <Transition name="slide">
      <aside
        v-if="open"
        ref="panel"
        tabindex="-1"
        role="complementary"
        :aria-label="title"
        class="fixed inset-y-0 right-0 z-[56] flex w-full flex-col border-l border-border bg-surface shadow-2xl outline-none focus-visible:ring-0"
        :class="width"
      >
        <div class="flex items-start gap-3 border-b border-border px-6 py-4">
          <div class="min-w-0 flex-1">
            <slot name="header"><h2 class="text-headline-sm">{{ title }}</h2></slot>
          </div>
          <button class="icon-btn -mr-2" :aria-label="t('common.close')" @click="emit('close')"><span class="icon">close</span></button>
        </div>
        <div class="flex-1 overflow-y-auto"><slot /></div>
        <div v-if="$slots.footer" class="flex items-center gap-2 border-t border-border px-6 py-4"><slot name="footer" /></div>
      </aside>
    </Transition>
  </Teleport>
</template>
