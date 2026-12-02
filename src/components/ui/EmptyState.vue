<script setup lang="ts">
defineProps<{ icon?: string; title: string; text?: string }>()
</script>

<template>
  <div class="flex flex-col items-center justify-center px-6 py-14 text-center">
    <span class="icon mb-3 rounded-xl bg-surface-low p-3 text-[28px] text-muted">{{ icon ?? 'inbox' }}</span>
    <h3 class="text-title-lg text-ink">{{ title }}</h3>
    <p v-if="text" class="mt-1 max-w-md text-body-md text-ink-variant">{{ text }}</p>
    <div v-if="$slots.default" class="mt-5 flex flex-wrap justify-center gap-2"><slot /></div>
  </div>
</template>
