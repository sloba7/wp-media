<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { api, errorMessage } from '@/api/client'
import type { User } from '@/api/types'
import { useAuth } from '@/stores/auth'
import { useToasts } from '@/stores/toast'
import { formatDateTime, timeAgo } from '@/lib/format'
import PageHeader from '@/components/PageHeader.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue'
import PasswordInput from '@/components/auth/PasswordInput.vue'

const MIN = 10
const { t } = useI18n()
const auth = useAuth()
const toasts = useToasts()
const qc = useQueryClient()

const users = useQuery({ queryKey: ['users'], queryFn: api.users.list })
const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings.get })
const pending = computed(() => users.data.value?.items.filter((u) => u.status === 'pending') ?? [])
const others = computed(() => users.data.value?.items.filter((u) => u.status !== 'pending') ?? [])

const busy = ref<number | null>(null)
async function update(u: User, body: Parameters<typeof api.users.update>[1], okMsg: string) {
  busy.value = u.id
  try {
    await api.users.update(u.id, body)
    toasts.success(okMsg)
    qc.invalidateQueries({ queryKey: ['users'] })
  } catch (e) {
    toasts.error(t('users.failed'), errorMessage(e))
  } finally {
    busy.value = null
  }
}
const approve = (u: User) => update(u, { status: 'active' }, t('users.approved', { name: u.name }))
const setRole = (u: User, role: User['role']) => update(u, { role }, t('users.roleChanged', { name: u.name }))
const toggleDisabled = (u: User) =>
  update(u, { status: u.status === 'disabled' ? 'active' : 'disabled' }, u.status === 'disabled' ? t('users.enabled', { name: u.name }) : t('users.disabled', { name: u.name }))

const savingReg = ref(false)
async function toggleRegistration(value: boolean) {
  savingReg.value = true
  try {
    qc.setQueryData(['settings'], await api.settings.update({ allow_registration: value }))
    toasts.success(value ? t('users.registrationOpened') : t('users.registrationClosed'))
  } catch (e) {
    toasts.error(t('users.failed'), errorMessage(e))
  } finally {
    savingReg.value = false
  }
}

// reset password
const resetFor = ref<User | null>(null)
const newPw = ref('')
const resetting = ref(false)
async function doReset() {
  if (!resetFor.value) return
  resetting.value = true
  try {
    await api.users.resetPassword(resetFor.value.id, newPw.value)
    toasts.success(t('users.passwordReset', { name: resetFor.value.name }), t('users.passwordResetText'))
    resetFor.value = null
    newPw.value = ''
  } catch (e) {
    toasts.error(t('users.failed'), errorMessage(e))
  } finally {
    resetting.value = false
  }
}

// delete
const deleteFor = ref<User | null>(null)
async function doDelete() {
  if (!deleteFor.value) return
  const u = deleteFor.value
  try {
    await api.users.remove(u.id)
    toasts.success(t('users.deleted', { name: u.name }))
    qc.invalidateQueries({ queryKey: ['users'] })
  } catch (e) {
    toasts.error(t('users.failed'), errorMessage(e))
  } finally {
    deleteFor.value = null
  }
}
const statusBadge = (s: User['status']) => ({ active: 'badge-success', pending: 'badge-warning', disabled: 'badge-neutral' })[s]
</script>

<template>
  <div>
    <PageHeader :eyebrow="t('users.eyebrow')" :title="t('users.title')" :subtitle="t('users.subtitle')" />

    <section class="card card-pad mb-6 flex flex-wrap items-center gap-4">
      <span class="icon rounded-lg bg-accent-soft p-2 text-accent">how_to_reg</span>
      <div class="min-w-0 flex-1">
        <p class="text-title-md">{{ t('users.registration') }}</p>
        <p class="text-body-sm text-ink-variant">{{ t('users.registrationHint') }}</p>
      </div>
      <label class="relative inline-flex cursor-pointer items-center">
        <span class="sr-only">{{ t('users.registration') }}</span>
        <input type="checkbox" class="peer sr-only" role="switch" :checked="settings.data.value?.allow_registration" :disabled="savingReg || !settings.data.value" @change="toggleRegistration(($event.target as HTMLInputElement).checked)" />
        <span class="h-7 w-12 rounded-full bg-border transition-colors peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent" />
        <span class="absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
      </label>
    </section>

    <div v-if="users.isLoading.value" class="space-y-3"><SkeletonBlock v-for="i in 4" :key="i" class="h-14" /></div>
    <div v-else-if="users.isError.value" class="card"><EmptyState icon="error" :title="t('users.failed')" :text="errorMessage(users.error.value)" /></div>
    <template v-else>
      <section v-if="pending.length" class="mb-6">
        <h2 class="mb-3 flex items-center gap-2 text-title-lg"><span class="icon text-warning">hourglass_top</span>{{ t('users.pendingTitle', { n: pending.length }) }}</h2>
        <ul class="grid gap-3 lg:grid-cols-2">
          <li v-for="u in pending" :key="u.id" class="card flex flex-wrap items-center gap-3 border-l-4 border-l-warning p-4">
            <div class="min-w-0 flex-1">
              <p class="truncate text-title-md">{{ u.name }}</p>
              <p class="mono truncate text-muted">{{ u.email }}</p>
              <p class="text-body-sm text-ink-variant">{{ t('users.registeredAgo', { when: timeAgo(u.created_at) }) }}</p>
            </div>
            <button class="btn-primary btn-sm" :disabled="busy === u.id" @click="approve(u)"><span class="icon text-[18px]">check</span>{{ t('users.approve') }}</button>
            <button class="btn-secondary btn-sm" :disabled="busy === u.id" @click="deleteFor = u"><span class="icon text-[18px]">close</span>{{ t('users.reject') }}</button>
          </li>
        </ul>
      </section>

      <section class="card overflow-x-auto">
        <table class="table min-w-[860px]">
          <thead>
            <tr>
              <th>{{ t('users.col.user') }}</th>
              <th class="w-48">{{ t('users.col.role') }}</th>
              <th class="w-28">{{ t('users.col.status') }}</th>
              <th class="w-44">{{ t('users.col.lastLogin') }}</th>
              <th class="w-56 text-right">{{ t('users.col.actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="u in others" :key="u.id">
              <td>
                <p class="font-semibold">{{ u.name }}<span v-if="u.id === auth.user?.id" class="badge-neutral ml-2">{{ t('users.you') }}</span></p>
                <p class="mono text-muted">{{ u.email }}</p>
              </td>
              <td>
                <select class="select min-w-[160px] py-1.5" :value="u.role" :disabled="busy === u.id || u.id === auth.user?.id" :aria-label="t('users.col.role')" @change="setRole(u, ($event.target as HTMLSelectElement).value as User['role'])">
                  <option value="admin">{{ t('users.role.admin') }}</option>
                  <option value="user">{{ t('users.role.user') }}</option>
                </select>
              </td>
              <td><span :class="statusBadge(u.status)">{{ t(`users.status.${u.status}`) }}</span></td>
              <td class="mono" :title="formatDateTime(u.last_login_at)">{{ u.last_login_at ? timeAgo(u.last_login_at) : t('common.never') }}</td>
              <td>
                <div v-if="u.id !== auth.user?.id" class="flex justify-end gap-1">
                  <button class="icon-btn" :title="t('users.resetPassword')" :aria-label="t('users.resetPassword')" @click="resetFor = u"><span class="icon">key</span></button>
                  <button class="icon-btn" :disabled="busy === u.id" :title="u.status === 'disabled' ? t('users.enable') : t('users.disable')" :aria-label="u.status === 'disabled' ? t('users.enable') : t('users.disable')" @click="toggleDisabled(u)">
                    <span class="icon">{{ u.status === 'disabled' ? 'person_check' : 'person_off' }}</span>
                  </button>
                  <button class="icon-btn text-danger" :title="t('common.delete')" :aria-label="t('common.delete')" @click="deleteFor = u"><span class="icon">delete</span></button>
                </div>
                <div v-else class="text-right"><RouterLink to="/account" class="text-body-sm text-accent hover:underline">{{ t('nav.account') }}</RouterLink></div>
              </td>
            </tr>
          </tbody>
        </table>
      </section>
      <p class="mt-3 text-body-sm text-muted">{{ t('users.rolesHint') }}</p>
    </template>

    <BaseModal :open="!!resetFor" :title="t('users.resetPassword')" icon="key" size="sm" @close="resetFor = null">
      <form class="space-y-4" @submit.prevent="doReset">
        <p class="text-body-sm text-ink-variant">{{ t('users.resetText', { name: resetFor?.name }) }}</p>
        <div><label for="reset-pw" class="field-label">{{ t('account.newPassword') }}</label><PasswordInput id="reset-pw" v-model="newPw" autocomplete="new-password" /></div>
        <p class="text-body-sm text-muted">{{ t('auth.ruleLength', { n: MIN }) }}</p>
        <div class="flex justify-end gap-2">
          <button type="button" class="btn-secondary" @click="resetFor = null">{{ t('common.cancel') }}</button>
          <button type="submit" class="btn-primary" :disabled="resetting || newPw.length < MIN || newPw.trim() !== newPw">{{ t('users.setPassword') }}</button>
        </div>
      </form>
    </BaseModal>

    <BaseModal :open="!!deleteFor" :title="deleteFor?.status === 'pending' ? t('users.reject') : t('users.deleteTitle')" icon="person_remove" tone="danger" size="sm" @close="deleteFor = null">
      <p class="text-body-md">{{ t('users.deleteText', { name: deleteFor?.name, email: deleteFor?.email }) }}</p>
      <div class="mt-6 flex justify-end gap-2">
        <button class="btn-secondary" @click="deleteFor = null">{{ t('common.cancel') }}</button>
        <button class="btn-danger" @click="doDelete"><span class="icon">delete</span>{{ t('common.delete') }}</button>
      </div>
    </BaseModal>
  </div>
</template>
