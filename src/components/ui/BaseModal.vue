<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const props = withDefaults(
  defineProps<{ open: boolean; title?: string; size?: 'sm' | 'md' | 'lg' | 'xl'; dismissible?: boolean; icon?: string; tone?: 'default' | 'danger' | 'warning' }>(),
  { size: 'md', dismissible: true, tone: 'default' },
)
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const panel = ref<HTMLElement>()
let lastFocus: Element | null = null

const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.dismissible) emit('close')
  if (e.key === 'Tab' && panel.value) {
    // Keep focus inside the dialog.
    const els = panel.value.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
    const list = [...els].filter((el) => !el.hasAttribute('disabled'))
    if (!list.length) return
    const first = list[0]
    const last = list[list.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }
}

watch(
  () => props.open,
  async (o) => {
    if (o) {
      lastFocus = document.activeElement
      document.addEventListener('keydown', onKey)
      document.body.style.overflow = 'hidden'
      await nextTick()
      const target = panel.value?.querySelector<HTMLElement>('[autofocus], input, select, textarea, button.btn-primary, button.btn-danger') ?? panel.value
      target?.focus()
    } else {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      ;(lastFocus as HTMLElement | null)?.focus?.()
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey)
  document.body.style.overflow = ''
})
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" class="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/40 p-4 pt-[8vh]" @mousedown.self="dismissible && emit('close')">
        <div
          ref="panel"
          role="dialog"
          aria-modal="true"
          :aria-label="title"
          tabindex="-1"
          class="w-full rounded-xl border border-border bg-surface shadow-2xl outline-none"
          :class="widths[size]"
        >
          <div v-if="title || $slots.header" class="flex items-start gap-3 border-b border-border px-6 py-4">
            <span
              v-if="icon"
              class="icon mt-0.5 rounded-lg p-1.5"
              :class="tone === 'danger' ? 'bg-danger-soft text-danger' : tone === 'warning' ? 'bg-warning-soft text-warning' : 'bg-accent-soft text-accent'"
            >{{ icon }}</span>
            <div class="min-w-0 flex-1">
              <slot name="header"><h2 class="text-headline-sm text-ink">{{ title }}</h2></slot>
            </div>
            <button v-if="dismissible" class="icon-btn -mr-2" :aria-label="t('common.close')" @click="emit('close')">
              <span class="icon">close</span>
            </button>
          </div>
          <div class="px-6 py-5"><slot /></div>
          <div v-if="$slots.footer" class="flex flex-wrap items-center justify-end gap-2 border-t border-border bg-background/60 px-6 py-4 rounded-b-xl">
            <slot name="footer" />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
