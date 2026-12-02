<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { api, download, errorMessage } from '@/api/client'
import { ADMIN_NAV, NAV } from '@/router'
import { useAuth } from '@/stores/auth'
import { useConnections } from '@/stores/connections'
import { useTheme } from '@/stores/theme'
import { useToasts } from '@/stores/toast'

const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const router = useRouter()
const connections = useConnections()
const theme = useTheme()
const toasts = useToasts()
const query = ref('')
const index = ref(0)
const input = ref<HTMLInputElement>()

interface Cmd {
  id: string
  label: string
  icon: string
  group: string
  run: () => void | Promise<void>
}

const auth = useAuth()
const commands = computed<Cmd[]>(() => [
  ...[...NAV, ...(auth.isAdmin ? ADMIN_NAV : []), { name: 'account', path: '/account', icon: 'account_circle', label: 'nav.account' }].map((n) => ({ id: `nav-${n.name}`, label: t(n.label), icon: n.icon, group: t('palette.goTo'), run: () => void router.push(n.path) })),
  { id: 'logout', label: t('auth.logout'), icon: 'logout', group: t('palette.actions'), run: () => auth.logout() },
  {
    id: 'sync',
    label: t('palette.syncMedia'),
    icon: 'sync',
    group: t('palette.actions'),
    run: async () => {
      try {
        await api.media.sync()
        toasts.info(t('dashboard.syncStarted'))
        router.push('/')
      } catch (e) {
        toasts.error(t('dashboard.syncFailed'), errorMessage(e))
      }
    },
  },
  { id: 'new-conn', label: t('connections.new'), icon: 'add_link', group: t('palette.actions'), run: () => void router.push('/settings?new=1') },
  { id: 'csv-template', label: t('csv.downloadTemplate'), icon: 'download', group: t('palette.actions'), run: () => download(api.csv.templateUrl) },
  { id: 'export-media', label: t('media.exportCsv'), icon: 'table_view', group: t('palette.actions'), run: () => download(api.media.exportUrl('csv', {})) },
  ...(['light', 'dark', 'system'] as const).map((m) => ({
    id: `theme-${m}`,
    label: t('palette.theme', { theme: t(`theme.${m}`) }),
    icon: { light: 'light_mode', dark: 'dark_mode', system: 'contrast' }[m],
    group: t('palette.preferences'),
    run: () => void (theme.theme = m),
  })),
  ...connections.items
    .filter((c) => !c.is_active)
    .map((c) => ({
      id: `conn-${c.id}`,
      label: t('palette.switchTo', { name: c.name }),
      icon: 'swap_horiz',
      group: t('palette.connections'),
      run: async () => {
        await api.connections.activate(c.id)
        await connections.load()
        window.location.reload()
      },
    })),
])

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  return q ? commands.value.filter((c) => c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q)) : commands.value
})

watch(open, async (o) => {
  if (o) {
    query.value = ''
    index.value = 0
    await nextTick()
    input.value?.focus()
  }
})
watch(query, () => (index.value = 0))

function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    index.value = Math.min(filtered.value.length - 1, index.value + 1)
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    index.value = Math.max(0, index.value - 1)
  } else if (e.key === 'Enter') {
    e.preventDefault()
    const cmd = filtered.value[index.value]
    if (cmd) exec(cmd)
  } else if (e.key === 'Escape') open.value = false
}

function exec(cmd: Cmd) {
  open.value = false
  cmd.run()
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" class="fixed inset-0 z-[70] flex items-start justify-center bg-black/40 p-4 pt-[12vh]" @mousedown.self="open = false">
        <div class="w-full max-w-lg overflow-hidden rounded-xl border border-border bg-surface shadow-2xl" role="dialog" aria-modal="true" :aria-label="t('palette.title')">
          <div class="flex items-center gap-2 border-b border-border px-4">
            <span class="icon text-muted">search</span>
            <input
              ref="input"
              v-model="query"
              class="h-12 flex-1 bg-transparent text-body-lg outline-none placeholder:text-muted"
              :placeholder="t('palette.placeholder')"
              role="combobox"
              aria-controls="palette-list"
              :aria-activedescendant="filtered[index] ? `cmd-${filtered[index].id}` : undefined"
              @keydown="onKey"
            />
            <span class="kbd">Esc</span>
          </div>
          <ul id="palette-list" role="listbox" class="max-h-[50vh] overflow-y-auto py-2">
            <li v-if="!filtered.length" class="px-4 py-6 text-center text-body-sm text-muted">{{ t('palette.noResults') }}</li>
            <li
              v-for="(cmd, i) in filtered"
              :id="`cmd-${cmd.id}`"
              :key="cmd.id"
              role="option"
              :aria-selected="i === index"
              class="mx-2 flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2"
              :class="i === index ? 'bg-surface-low text-ink' : 'text-ink-variant'"
              @mouseenter="index = i"
              @click="exec(cmd)"
            >
              <span class="icon text-[18px]">{{ cmd.icon }}</span>
              <span class="flex-1 text-body-md">{{ cmd.label }}</span>
              <span class="text-label-sm uppercase text-muted">{{ cmd.group }}</span>
            </li>
          </ul>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
