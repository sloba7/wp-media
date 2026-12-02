<script setup lang="ts">
withDefaults(defineProps<{ value: number; tone?: 'accent' | 'success' | 'warning' | 'danger'; label?: string; height?: string; indeterminate?: boolean }>(), {
  tone: 'accent',
  height: 'h-2',
})
const tones = { accent: 'bg-accent', success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger' }
</script>

<template>
  <div
    class="w-full overflow-hidden rounded-full bg-surface-container"
    :class="height"
    role="progressbar"
    :aria-valuenow="indeterminate ? undefined : Math.round(value)"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-label="label"
  >
    <div v-if="indeterminate" class="h-full w-1/3 animate-[indet_1.2s_ease-in-out_infinite] rounded-full" :class="tones[tone]" />
    <div v-else class="h-full rounded-full transition-[width] duration-300" :class="tones[tone]" :style="{ width: `${Math.max(0, Math.min(100, value))}%` }" />
  </div>
</template>

<style>
@keyframes indet {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(300%); }
}
</style>
