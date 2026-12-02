import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { AxiosError } from 'axios'
import { api, setUnauthorizedHandler } from '@/api/client'
import type { AuthStatus, User } from '@/api/types'

/** The logged-in user. `checked` is false until the first /api/auth/me answer. */
export const useAuth = defineStore('auth', () => {
  const user = ref<User | null>(null)
  const checked = ref(false)
  const status = ref<AuthStatus | null>(null)
  const sessionEnded = ref(false)

  const isAdmin = computed(() => user.value?.role === 'admin')

  async function check(): Promise<User | null> {
    try {
      user.value = await api.auth.me()
    } catch (e) {
      if (!(e instanceof AxiosError) || e.response?.status !== 401) throw e
      user.value = null
    } finally {
      checked.value = true
    }
    return user.value
  }

  async function loadStatus() {
    status.value = await api.auth.status()
    return status.value
  }

  async function login(email: string, password: string, remember: boolean) {
    user.value = (await api.auth.login({ email, password, remember })).user
    sessionEnded.value = false
    return user.value
  }

  async function register(name: string, email: string, password: string) {
    const r = await api.auth.register({ name, email, password })
    if (r.logged_in) user.value = r.user
    return r
  }

  async function logout() {
    try {
      await api.auth.logout()
    } finally {
      user.value = null
      // Full reload clears every cached query and store of the previous user.
      window.location.assign('/login')
    }
  }

  return { user, checked, status, sessionEnded, isAdmin, check, loadStatus, login, register, logout }
})

/** On 401 from any API call: forget the user and send them to the login page. */
export function installSessionGuard(onExpired: () => void) {
  setUnauthorizedHandler(onExpired)
}
