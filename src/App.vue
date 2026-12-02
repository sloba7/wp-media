<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AppSidebar from '@/components/layout/AppSidebar.vue'
import AppTopbar from '@/components/layout/AppTopbar.vue'
import CommandPalette from '@/components/layout/CommandPalette.vue'
import ToastHost from '@/components/ui/ToastHost.vue'
import { useConnections } from '@/stores/connections'
import { useTheme } from '@/stores/theme'
import { installSessionGuard, useAuth } from '@/stores/auth'
import { useToasts } from '@/stores/toast'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const connections = useConnections()
const auth = useAuth()
const toasts = useToasts()
const ready = ref(false)
router.isReady().then(() => (ready.value = true))
const isPublic = computed(() => !!route.meta.public)
useTheme()
const drawerOpen = ref(false)
const paletteOpen = ref(false)

// Load the WordPress connections once someone is logged in.
watch(
  () => auth.user?.id,
  (id) => id && connections.load(),
  { immediate: true },
)

// Any 401 from the API (session expired, logged out elsewhere): back to the login page.
installSessionGuard(() => {
  if (!auth.user) return
  auth.user = null
  toasts.info(t('auth.sessionEnded'))
  router.push({ name: 'login', query: { redirect: route.fullPath } })
})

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
  <template v-if="!ready" />
  <template v-else-if="isPublic">
    <RouterView />
    <ToastHost />
  </template>
  <template v-else>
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
</template>
