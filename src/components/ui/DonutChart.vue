<script setup lang="ts">
import { computed } from 'vue'

/** Simple SVG ring (alt coverage, delete impact). */
const props = withDefaults(
  defineProps<{ value: number; size?: number; stroke?: number; tone?: 'accent' | 'danger' | 'warning' | 'success'; label?: string }>(),
  { size: 120, stroke: 12, tone: 'accent' },
)
const r = computed(() => (props.size - props.stroke) / 2)
const c = computed(() => 2 * Math.PI * r.value)
const dash = computed(() => (Math.max(0, Math.min(100, props.value)) / 100) * c.value)
const colors = { accent: 'rgb(var(--c-accent))', danger: 'rgb(var(--c-danger))', warning: 'rgb(var(--c-warning))', success: 'rgb(var(--c-success))' }
</script>

<template>
  <div class="relative inline-flex shrink-0 items-center justify-center" :style="{ width: `${size}px`, height: `${size}px` }">
    <svg :width="size" :height="size" class="-rotate-90" role="img" :aria-label="label ?? `${Math.round(value)}%`">
      <circle :cx="size / 2" :cy="size / 2" :r="r" fill="none" stroke="rgb(var(--c-surface-container))" :stroke-width="stroke" />
      <circle
        :cx="size / 2"
        :cy="size / 2"
        :r="r"
        fill="none"
        :stroke="colors[tone]"
        :stroke-width="stroke"
        stroke-linecap="round"
        :stroke-dasharray="`${dash} ${c}`"
        class="transition-[stroke-dasharray] duration-500"
      />
    </svg>
    <span class="absolute text-title-lg text-ink"><slot>{{ Math.round(value) }}%</slot></span>
  </div>
</template>
