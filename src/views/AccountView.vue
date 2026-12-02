<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { api, errorMessage } from '@/api/client'
import { useAuth } from '@/stores/auth'
import { useToasts } from '@/stores/toast'
import { formatDateTime } from '@/lib/format'
import PageHeader from '@/components/PageHeader.vue'
import PasswordInput from '@/components/auth/PasswordInput.vue'

const MIN = 10
const { t } = useI18n()
const auth = useAuth()
const toasts = useToasts()

const name = ref(auth.user?.name ?? '')
const savingName = ref(false)
async function saveName() {
  savingName.value = true
  try {
    auth.user = await api.auth.updateMe({ name: name.value.trim() })
    toasts.success(t('account.nameSaved'))
  } catch (e) {
    toasts.error(t('account.saveFailed'), errorMessage(e))
  } finally {
    savingName.value = false
  }
}

const current = ref('')
const next = ref('')
const confirm = ref('')
const savingPw = ref(false)
const pwError = ref('')
const pwValid = computed(() => current.value && next.value.length >= MIN && next.value.trim() === next.value && next.value === confirm.value)
async function changePassword() {
  pwError.value = ''
  savingPw.value = true
  try {
    await api.auth.changePassword({ current_password: current.value, new_password: next.value })
    current.value = next.value = confirm.value = ''
    toasts.success(t('account.passwordChanged'), t('account.passwordChangedText'))
  } catch (e) {
    pwError.value = errorMessage(e)
  } finally {
    savingPw.value = false
  }
}
</script>

<template>
  <div v-if="auth.user">
    <PageHeader :eyebrow="t('account.eyebrow')" :title="t('account.title')" :subtitle="auth.user.email" />
    <div class="grid gap-6 xl:grid-cols-3">
      <section class="card card-pad space-y-4">
        <h2 class="text-title-lg">{{ t('account.profile') }}</h2>
        <dl class="space-y-2 text-body-sm">
          <div class="flex justify-between gap-3"><dt class="text-ink-variant">{{ t('auth.email') }}</dt><dd class="mono truncate">{{ auth.user.email }}</dd></div>
          <div class="flex justify-between gap-3"><dt class="text-ink-variant">{{ t('users.col.role') }}</dt><dd><span :class="auth.isAdmin ? 'badge-accent' : 'badge-neutral'">{{ t(`users.role.${auth.user.role}`) }}</span></dd></div>
          <div class="flex justify-between gap-3"><dt class="text-ink-variant">{{ t('users.col.created') }}</dt><dd class="mono">{{ formatDateTime(auth.user.created_at) }}</dd></div>
          <div class="flex justify-between gap-3"><dt class="text-ink-variant">{{ t('users.col.lastLogin') }}</dt><dd class="mono">{{ formatDateTime(auth.user.last_login_at) }}</dd></div>
        </dl>
        <form class="space-y-3 border-t border-border pt-4" @submit.prevent="saveName">
          <label class="block"><span class="field-label">{{ t('auth.name') }}</span><input v-model="name" class="input" maxlength="100" required autocomplete="name" /></label>
          <div class="flex justify-end"><button type="submit" class="btn-secondary btn-sm" :disabled="savingName || !name.trim() || name.trim() === auth.user.name"><span class="icon text-[18px]">save</span>{{ t('common.save') }}</button></div>
        </form>
      </section>

      <section class="card card-pad xl:col-span-2">
        <h2 class="text-title-lg">{{ t('account.changePassword') }}</h2>
        <p class="mt-1 text-body-sm text-ink-variant">{{ t('account.changePasswordHint') }}</p>
        <form class="mt-4 grid max-w-xl gap-4" @submit.prevent="changePassword">
          <div v-if="pwError" class="flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2 text-body-sm text-danger" role="alert"><span class="icon text-[18px]">error</span>{{ pwError }}</div>
          <div><label for="pw-current" class="field-label">{{ t('account.currentPassword') }}</label><PasswordInput id="pw-current" v-model="current" autocomplete="current-password" /></div>
          <div><label for="pw-new" class="field-label">{{ t('account.newPassword') }}</label><PasswordInput id="pw-new" v-model="next" autocomplete="new-password" /></div>
          <div><label for="pw-confirm" class="field-label">{{ t('auth.confirmPassword') }}</label><PasswordInput id="pw-confirm" v-model="confirm" autocomplete="new-password" :invalid="!!confirm && confirm !== next" /></div>
          <p class="text-body-sm text-muted">{{ t('auth.ruleLength', { n: MIN }) }} · {{ t('auth.ruleSpaces') }}</p>
          <div><button type="submit" class="btn-primary" :disabled="savingPw || !pwValid"><span class="icon">key</span>{{ t('account.changePassword') }}</button></div>
        </form>
      </section>
    </div>
  </div>
</template>
