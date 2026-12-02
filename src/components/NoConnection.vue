<script setup lang="ts">
import { useI18n } from 'vue-i18n'

withDefaults(defineProps<{ full?: boolean }>(), { full: false })
const { t } = useI18n()
const steps = [
  { n: 1, title: 'noConnection.step1Title', text: 'noConnection.step1Text', tag: 'WordPress' },
  { n: 2, title: 'noConnection.step2Title', text: 'noConnection.step2Text', tag: 'Settings' },
  { n: 3, title: 'noConnection.step3Title', text: 'noConnection.step3Text', tag: 'Sync' },
]
</script>

<template>
  <div class="space-y-6">
    <section class="card overflow-hidden">
      <div class="h-1 bg-gradient-to-r from-accent to-accent/20" />
      <div class="flex flex-col gap-6 p-6 md:flex-row md:items-center">
        <span class="icon flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-[32px] text-accent">hub</span>
        <div class="min-w-0 flex-1">
          <span class="badge-warning mb-2">{{ t('noConnection.badge') }}</span>
          <h2 class="text-headline-sm text-ink">{{ t('noConnection.title') }}</h2>
          <p class="mt-1 max-w-2xl text-body-md text-ink-variant">{{ t('noConnection.text') }}</p>
        </div>
        <div class="flex shrink-0 flex-col gap-2">
          <RouterLink to="/settings?new=1" class="btn-primary"><span class="icon">add_link</span>{{ t('noConnection.cta') }}</RouterLink>
        </div>
      </div>
    </section>

    <section v-if="full" class="card card-pad">
      <p class="eyebrow text-accent">{{ t('noConnection.guideEyebrow') }}</p>
      <h3 class="mt-1 text-headline-sm">{{ t('noConnection.guideTitle') }}</h3>
      <p class="mt-1 text-body-md text-ink-variant">{{ t('noConnection.guideText') }}</p>
      <ol class="mt-6 space-y-4">
        <li v-for="s in steps" :key="s.n" class="flex gap-4">
          <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-title-md" :class="s.n === 1 ? 'bg-accent text-white' : 'bg-surface-low text-accent'">{{ s.n }}</span>
          <div class="flex-1 rounded-lg border border-border p-4">
            <div class="flex items-center justify-between gap-2">
              <h4 class="text-title-md">{{ t(s.title) }}</h4>
              <span class="badge-neutral normal-case">{{ s.tag }}</span>
            </div>
            <p class="mt-1 text-body-sm text-ink-variant">{{ t(s.text) }}</p>
          </div>
        </li>
      </ol>
      <div class="callout mt-6 flex items-center gap-3 border-l-accent bg-accent-soft">
        <span class="icon text-accent">verified_user</span>
        <p class="flex-1 text-body-sm"><strong>{{ t('noConnection.securityTitle') }}</strong> {{ t('noConnection.securityText') }}</p>
        <RouterLink to="/settings?new=1" class="btn-primary btn-sm">{{ t('noConnection.start') }}</RouterLink>
      </div>
    </section>
  </div>
</template>
