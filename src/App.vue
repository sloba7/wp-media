<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AppSidebar from '@/components/layout/AppSidebar.vue'
import AppTopbar from '@/components/layout/AppTopbar.vue'
import CommandPalette from '@/components/layout/CommandPalette.vue'
import ToastHost from '@/components/ui/ToastHost.vue'
import { useConnections } from '@/stores/connections'
import { useTheme } from '@/stores/theme'

const { t } = useI18n()
const route = useRoute()
const connections = useConnections()
useTheme()
const drawerOpen = ref(false)
const paletteOpen = ref(false)

onMounted(() => connections.load())

watch(
  () => route.fullPath,
  () => {
    drawerOpen.value = false
    const title = route.meta.title as string | undefined
    document.title = title ? `${t(title)} · WP Media Audit` : 'WP Media Audit'
  },
  { immediate: true },
)

function onKey(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    paletteOpen.value = !paletteOpen.value
  }
}
onMounted(() => window.addEventListener('keydown', onKey))
</script>

<template>
  <a href="#main" class="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[100] focus:rounded focus:bg-surface focus:p-2">
    {{ t('common.skipToContent') }}
  </a>
  <AppSidebar :open="drawerOpen" @close="drawerOpen = false" @open-palette="paletteOpen = true" />
  <div class="min-h-screen lg:pl-sidebar">
    <AppTopbar @toggle-nav="drawerOpen = !drawerOpen" @open-palette="paletteOpen = true" />
    <main id="main" class="mx-auto w-full max-w-[1600px] px-4 pb-12 pt-[calc(56px+1.5rem)] md:px-6">
      <RouterView v-slot="{ Component }">
        <component :is="Component" :key="connections.active?.id ?? 0" />
      </RouterView>
    </main>
  </div>
  <CommandPalette v-model:open="paletteOpen" />
  <ToastHost />
</template>
