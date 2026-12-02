<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { errorCode, errorMessage } from '@/api/client'
import { safeRedirect } from '@/router'
import { useAuth } from '@/stores/auth'
import AuthShell from '@/components/auth/AuthShell.vue'
import PasswordInput from '@/components/auth/PasswordInput.vue'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const auth = useAuth()

const email = ref('')
const password = ref('')
const remember = ref(false)
const busy = ref(false)
const error = ref('')
const errorKind = ref<string | undefined>()
const statusError = ref('')

onMounted(async () => {
  try {
    await auth.loadStatus()
  } catch (e) {
    statusError.value = errorMessage(e)
  }
})

async function submit() {
  error.value = ''
  busy.value = true
  try {
    await auth.login(email.value.trim(), password.value, remember.value)
    router.replace(safeRedirect(route.query.redirect))
  } catch (e) {
    errorKind.value = errorCode(e)
    error.value = errorMessage(e)
    password.value = ''
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AuthShell :title="t('auth.loginTitle')" :subtitle="t('auth.loginSubtitle')">
    <div v-if="statusError" class="callout mb-6 flex items-start gap-3 border-l-danger" role="alert">
      <span class="icon text-danger">cloud_off</span>
      <p class="text-body-sm">{{ statusError }}</p>
    </div>
    <div v-else-if="auth.status && !auth.status.has_users" class="callout mb-6 flex items-start gap-3 border-l-accent">
      <span class="icon text-accent">shield_person</span>
      <div class="text-body-sm">
        <p class="font-semibold">{{ t('auth.noAccountsTitle') }}</p>
        <p class="mt-1 text-ink-variant">{{ t('auth.noAccountsText') }}</p>
        <RouterLink to="/register" class="btn-primary btn-sm mt-3">{{ t('auth.createAdmin') }}</RouterLink>
      </div>
    </div>

    <form class="space-y-5" novalidate @submit.prevent="submit">
      <div v-if="error" class="flex items-start gap-2 rounded-lg px-3 py-2 text-body-sm" :class="errorKind === 'pending' ? 'bg-warning-soft text-warning' : 'bg-danger-soft text-danger'" role="alert">
        <span class="icon text-[18px]">{{ errorKind === 'pending' ? 'hourglass_top' : 'error' }}</span>
        <span>{{ error }}</span>
      </div>
      <label class="block">
        <span class="field-label">{{ t('auth.email') }}</span>
        <input v-model="email" type="email" class="input" autocomplete="username" required maxlength="254" autofocus />
      </label>
      <div>
        <label for="login-password" class="field-label">{{ t('auth.password') }}</label>
        <PasswordInput id="login-password" v-model="password" autocomplete="current-password" />
      </div>
      <label class="flex cursor-pointer items-center gap-2 text-body-sm text-ink-variant">
        <input v-model="remember" type="checkbox" class="checkbox" />{{ t('auth.remember') }}
      </label>
      <button type="submit" class="btn-primary w-full justify-center" :disabled="busy || !email || !password">
        <span class="icon" :class="{ 'animate-spin': busy }">{{ busy ? 'progress_activity' : 'login' }}</span>{{ t('auth.login') }}
      </button>
      <p class="text-body-sm text-muted">{{ t('auth.forgotHint') }}</p>
    </form>

    <p v-if="auth.status?.has_users && auth.status.registration_open" class="mt-8 border-t border-border pt-6 text-body-sm text-ink-variant">
      {{ t('auth.noAccount') }} <RouterLink to="/register" class="font-semibold text-accent hover:underline">{{ t('auth.register') }}</RouterLink>
    </p>
  </AuthShell>
</template>
