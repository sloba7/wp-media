<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useTheme } from '@/stores/theme'

/** Two-column frame for the login and registration pages (brand panel + form card). */
defineProps<{ title: string; subtitle?: string }>()
const { t } = useI18n()
const theme = useTheme()
const nextTheme = () => (theme.theme = theme.theme === 'light' ? 'dark' : theme.theme === 'dark' ? 'system' : 'light')
</script>

<template>
  <div class="flex min-h-screen bg-background">
    <aside class="relative hidden w-[44%] max-w-[640px] flex-col justify-between overflow-hidden bg-accent p-10 text-white lg:flex">
      <div class="flex items-center gap-3">
        <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15"><img src="/favicon.svg" alt="" class="h-7 w-7" /></span>
        <span class="text-title-lg">WP Media Audit</span>
      </div>
      <div>
        <h2 class="text-headline-lg leading-tight">{{ t('auth.brandTitle') }}</h2>
        <ul class="mt-8 space-y-4 text-body-md text-white/90">
          <li v-for="(f, i) in ['f1', 'f2', 'f3', 'f4']" :key="f" class="flex items-start gap-3">
            <span class="icon mt-0.5 rounded-lg bg-white/15 p-1.5 text-[18px]">{{ ['travel_explore', 'folder_open', 'content_copy', 'history'][i] }}</span>
            <span>{{ t(`auth.feature.${f}`) }}</span>
          </li>
        </ul>
      </div>
      <p class="text-body-sm text-white/70">{{ t('auth.brandFoot') }}</p>
      <div class="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-white/10" aria-hidden="true" />
      <div class="pointer-events-none absolute -right-10 top-24 h-32 w-32 rounded-full bg-white/5" aria-hidden="true" />
    </aside>

    <main id="main" class="flex flex-1 flex-col">
      <div class="flex items-center justify-between p-4 md:p-6">
        <span class="flex items-center gap-2 lg:invisible"><img src="/favicon.svg" alt="" class="h-7 w-7" /><span class="text-title-md">WP Media Audit</span></span>
        <button class="icon-btn" :aria-label="t('theme.toggle')" @click="nextTheme">
          <span class="icon">{{ { light: 'light_mode', dark: 'dark_mode', system: 'contrast' }[theme.theme] }}</span>
        </button>
      </div>
      <div class="flex flex-1 items-center justify-center px-4 pb-16">
        <div class="w-full max-w-[420px]">
          <h1 class="page-title">{{ title }}</h1>
          <p v-if="subtitle" class="mt-2 text-body-md text-ink-variant">{{ subtitle }}</p>
          <div class="mt-8"><slot /></div>
        </div>
      </div>
    </main>
  </div>
</template>
