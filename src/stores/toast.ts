import { defineStore } from 'pinia'
import { ref } from 'vue'

export interface Toast {
  id: number
  kind: 'success' | 'error' | 'info' | 'warning'
  title: string
  message?: string
  action?: { label: string; run: () => void }
  timeout: number
}

let seq = 0

export const useToasts = defineStore('toasts', () => {
  const items = ref<Toast[]>([])

  function push(t: Omit<Toast, 'id' | 'timeout'> & { timeout?: number }) {
    const toast: Toast = { timeout: t.kind === 'error' ? 8000 : 5000, ...t, id: ++seq }
    items.value.push(toast)
    if (toast.timeout > 0) window.setTimeout(() => dismiss(toast.id), toast.timeout)
    return toast.id
  }

  function dismiss(id: number) {
    items.value = items.value.filter((t) => t.id !== id)
  }

  const success = (title: string, message?: string, action?: Toast['action']) => push({ kind: 'success', title, message, action })
  const error = (title: string, message?: string) => push({ kind: 'error', title, message })
  const info = (title: string, message?: string) => push({ kind: 'info', title, message })

  return { items, push, dismiss, success, error, info }
})
