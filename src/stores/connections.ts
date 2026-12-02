import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'
import { api } from '@/api/client'
import type { Connection } from '@/api/types'

export const useConnections = defineStore('connections', () => {
  const items = ref<Connection[]>([])
  const loaded = ref(false)
  const loading = ref(false)
  const error = ref<string | null>(null)

  const active = computed(() => items.value.find((c) => c.is_active) ?? null)

  async function load() {
    loading.value = true
    try {
      items.value = await api.connections.list()
      error.value = null
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e)
    } finally {
      loading.value = false
      loaded.value = true
    }
  }

  return { items, loaded, loading, error, active, load }
})

/** Switch active connection and drop all cached per-site data. */
export function useActivateConnection() {
  const store = useConnections()
  const qc = useQueryClient()
  return async (id: number) => {
    await api.connections.activate(id)
    await store.load()
    await qc.invalidateQueries()
  }
}
