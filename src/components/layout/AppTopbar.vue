<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useActivateConnection, useConnections } from '@/stores/connections'
import { useTheme } from '@/stores/theme'
import { useToasts } from '@/stores/toast'
import { errorMessage } from '@/api/client'
import { hostOf } from '@/lib/format'
import DropdownMenu from '@/components/ui/DropdownMenu.vue'

const emit = defineEmits<{ 'toggle-nav': []; 'open-palette': [] }>()
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const connections = useConnections()
const activate = useActivateConnection()
const theme = useTheme()
const toasts = useToasts()
const switching = ref(false)

const crumb = computed(() => t((route.meta.title as string) ?? 'nav.dashboard'))

async function choose(id: number) {
  if (id === connections.active?.id) return
  switching.value = true
  try {
    await activate(id)
    toasts.success(t('connections.switched', { name: connections.active?.name }))
  } catch (e) {
    toasts.error(t('connections.switchFailed'), errorMessage(e))
  } finally {
    switching.value = false
  }
}

const nextTheme = computed(() => (theme.theme === 'light' ? 'dark' : theme.theme === 'dark' ? 'system' : 'light'))
const themeIcon = computed(() => ({ light: 'light_mode', dark: 'dark_mode', system: 'contrast' })[theme.theme])
</script>

<template>
  <header class="fixed left-0 right-0 top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-surface px-4 md:px-6 lg:left-sidebar">
    <button class="icon-btn lg:hidden" :aria-label="t('nav.open')" @click="emit('toggle-nav')">
      <span class="icon">menu</span>
    </button>
    <nav class="flex min-w-0 items-center gap-1 text-body-sm text-ink-variant" :aria-label="t('nav.breadcrumb')">
      <span class="hidden sm:inline">WP Media Audit</span>
      <span class="icon hidden text-[16px] sm:inline">chevron_right</span>
      <span class="truncate font-medium text-ink">{{ crumb }}</span>
    </nav>

    <div class="ml-auto flex items-center gap-2">
      <DropdownMenu v-if="connections.items.length" align="right">
        <template #trigger="{ toggle, open }">
          <button
            class="flex max-w-[380px] items-center gap-2 rounded-xl border border-border bg-background px-3 py-1.5 hover:bg-surface-low"
            :aria-expanded="open"
            aria-haspopup="listbox"
            :aria-label="t('connections.selector')"
            :disabled="switching"
            @click="toggle"
          >
            <span class="h-2 w-2 shrink-0 rounded-full" :class="connections.active ? 'bg-success' : 'bg-muted'" />
            <span class="shrink-0 truncate text-body-sm font-medium text-ink">{{ connections.active?.name ?? t('connections.none') }}</span>
            <span v-if="connections.active" class="mono hidden truncate text-muted md:inline">({{ hostOf(connections.active.site_url) }})</span>
            <span class="icon text-[18px] text-muted">expand_more</span>
          </button>
        </template>
        <template #default="{ close }">
          <div class="px-3 pb-1 pt-2 eyebrow">{{ t('connections.activeLabel') }}</div>
          <button
            v-for="c in connections.items"
            :key="c.id"
            role="option"
            :aria-selected="c.is_active"
            class="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-surface-low"
            @click="choose(c.id); close()"
          >
            <span class="h-2 w-2 rounded-full" :class="c.is_active ? 'bg-success' : 'bg-border'" />
            <span class="min-w-0 flex-1">
              <span class="block truncate text-body-sm font-medium">{{ c.name }}</span>
              <span class="mono block truncate text-muted">{{ hostOf(c.site_url) }}</span>
            </span>
            <span v-if="c.is_active" class="icon text-[18px] text-accent">check</span>
          </button>
          <div class="my-1 border-t border-border" />
          <button class="flex w-full items-center gap-2 px-3 py-2 text-body-sm text-accent hover:bg-surface-low" @click="router.push('/settings?new=1'); close()">
            <span class="icon text-[18px]">add</span>{{ t('connections.new') }}
          </button>
        </template>
      </DropdownMenu>
      <RouterLink v-else-if="connections.loaded" to="/settings?new=1" class="btn-primary btn-sm">
        <span class="icon text-[18px]">add_link</span>{{ t('connections.add') }}
      </RouterLink>

      <button class="icon-btn" :title="t('theme.switchTo', { theme: t(`theme.${nextTheme}`) })" :aria-label="t('theme.toggle')" @click="theme.theme = nextTheme">
        <span class="icon">{{ themeIcon }}</span>
      </button>
      <button class="icon-btn hidden sm:inline-flex" :aria-label="t('palette.open')" :title="t('palette.open') + ' (Ctrl K)'" @click="emit('open-palette')">
        <span class="icon">keyboard_command_key</span>
      </button>
    </div>
  </header>
</template>
