<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import { ADMIN_NAV, NAV } from '@/router'
import { api } from '@/api/client'
import { useAuth } from '@/stores/auth'

defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: []; 'open-palette': [] }>()
const { t } = useI18n()
const auth = useAuth()
// Administrators see how many accounts wait for approval.
const users = useQuery({ queryKey: ['users'], queryFn: api.users.list, enabled: computed(() => auth.isAdmin), refetchInterval: 60_000 })
const pending = computed(() => users.data.value?.pending ?? 0)
</script>

<template>
  <Transition name="fade">
    <div v-if="open" class="fixed inset-0 z-40 bg-black/30 lg:hidden" aria-hidden="true" @click="emit('close')" />
  </Transition>
  <aside
    class="fixed inset-y-0 left-0 z-50 flex w-sidebar flex-col border-r border-border bg-surface transition-transform lg:translate-x-0"
    :class="open ? 'translate-x-0' : '-translate-x-full'"
    :aria-label="t('nav.main')"
  >
    <div class="flex h-14 items-center gap-2 border-b border-border px-4">
      <img src="/favicon.svg" alt="" class="h-7 w-7" />
      <span class="truncate text-title-md text-ink">WP Media Audit</span>
      <button class="icon-btn ml-auto lg:hidden" :aria-label="t('common.close')" @click="emit('close')">
        <span class="icon">close</span>
      </button>
    </div>
    <nav class="flex-1 space-y-1 overflow-y-auto px-2 py-4">
      <RouterLink
        v-for="item in NAV"
        :key="item.name"
        :to="item.path"
        class="flex items-center gap-3 rounded-lg px-3 py-2 text-body-md text-ink-variant transition-colors hover:bg-surface-low hover:text-ink"
        exact-active-class="!bg-surface-low !text-ink font-semibold"
      >
        <span class="icon">{{ item.icon }}</span>
        <span>{{ t(item.label) }}</span>
      </RouterLink>
      <template v-if="auth.isAdmin">
        <p class="eyebrow px-3 pb-1 pt-4">{{ t('nav.admin') }}</p>
        <RouterLink
          v-for="item in ADMIN_NAV"
          :key="item.name"
          :to="item.path"
          class="flex items-center gap-3 rounded-lg px-3 py-2 text-body-md text-ink-variant transition-colors hover:bg-surface-low hover:text-ink"
          exact-active-class="!bg-surface-low !text-ink font-semibold"
        >
          <span class="icon">{{ item.icon }}</span>
          <span>{{ t(item.label) }}</span>
          <span v-if="pending" class="badge-warning ml-auto" :title="t('users.pendingCount', { n: pending })">{{ pending }}</span>
        </RouterLink>
      </template>
    </nav>
    <div class="border-t border-border p-3">
      <button
        class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-body-sm text-muted hover:bg-surface-low hover:text-ink"
        @click="emit('open-palette')"
      >
        <span class="icon text-[18px]">search</span>
        <span class="truncate">{{ t('palette.search') }}</span>
        <span class="kbd ml-auto">Ctrl K</span>
      </button>
    </div>
  </aside>
</template>
