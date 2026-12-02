<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

withDefaults(defineProps<{ align?: 'left' | 'right'; width?: string }>(), { align: 'left', width: 'w-64' })
const open = ref(false)
const root = ref<HTMLElement>()

const toggle = () => (open.value = !open.value)
const close = () => (open.value = false)

function onDoc(e: MouseEvent) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) close()
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') close()
}
onMounted(() => {
  document.addEventListener('mousedown', onDoc)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDoc)
  document.removeEventListener('keydown', onKey)
})
</script>

<template>
  <div ref="root" class="relative">
    <slot name="trigger" :toggle="toggle" :open="open" />
    <Transition name="fade">
      <div
        v-if="open"
        class="absolute z-50 mt-1 overflow-hidden rounded-lg border border-border bg-surface py-1 shadow-lg"
        :class="[align === 'right' ? 'right-0' : 'left-0', width]"
      >
        <slot :close="close" />
      </div>
    </Transition>
  </div>
</template>
