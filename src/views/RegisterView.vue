<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { errorMessage } from '@/api/client'
import { useAuth } from '@/stores/auth'
import AuthShell from '@/components/auth/AuthShell.vue'
import PasswordInput from '@/components/auth/PasswordInput.vue'

const MIN = 10
const { t } = useI18n()
const router = useRouter()
const auth = useAuth()

const name = ref('')
const email = ref('')
const password = ref('')
const confirm = ref('')
const busy = ref(false)
const error = ref('')
const done = ref<'pending' | null>(null)
const touched = ref(false)

onMounted(async () => {
  try {
    await auth.loadStatus()
  } catch (e) {
    error.value = errorMessage(e)
  }
})
const first = computed(() => auth.status && !auth.status.has_users)
const closed = computed(() => auth.status && !auth.status.registration_open)

const checks = computed(() => [
  { ok: password.value.length >= MIN, label: t('auth.ruleLength', { n: MIN }) },
  { ok: !!password.value && password.value.trim() === password.value, label: t('auth.ruleSpaces') },
  { ok: !!confirm.value && confirm.value === password.value, label: t('auth.ruleMatch') },
])
const valid = computed(() => name.value.trim() && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.value.trim()) && checks.value.every((c) => c.ok))

async function submit() {
  touched.value = true
  if (!valid.value) return
  error.value = ''
  busy.value = true
  try {
    const r = await auth.register(name.value.trim(), email.value.trim(), password.value)
    if (r.logged_in) router.replace('/settings?new=1')
    else done.value = 'pending'
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AuthShell
    :title="first ? t('auth.firstAdminTitle') : t('auth.registerTitle')"
    :subtitle="done ? '' : first ? t('auth.firstAdminSubtitle') : t('auth.registerSubtitle')"
  >
    <div v-if="done" class="card card-pad text-center" role="status">
      <span class="icon mx-auto mb-3 block w-fit rounded-xl bg-warning-soft p-3 text-[28px] text-warning">hourglass_top</span>
      <h2 class="text-title-lg">{{ t('auth.pendingTitle') }}</h2>
      <p class="mt-2 text-body-md text-ink-variant">{{ t('auth.pendingText') }}</p>
      <RouterLink to="/login" class="btn-secondary mt-6">{{ t('auth.backToLogin') }}</RouterLink>
    </div>

    <div v-else-if="closed" class="card card-pad text-center">
      <span class="icon mx-auto mb-3 block w-fit rounded-xl bg-surface-low p-3 text-[28px] text-muted">lock</span>
      <h2 class="text-title-lg">{{ t('auth.closedTitle') }}</h2>
      <p class="mt-2 text-body-md text-ink-variant">{{ t('auth.closedText') }}</p>
      <RouterLink to="/login" class="btn-secondary mt-6">{{ t('auth.backToLogin') }}</RouterLink>
    </div>

    <template v-else>
      <form class="space-y-5" novalidate @submit.prevent="submit">
        <div v-if="error" class="flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2 text-body-sm text-danger" role="alert">
          <span class="icon text-[18px]">error</span><span>{{ error }}</span>
        </div>
        <label class="block">
          <span class="field-label">{{ t('auth.name') }}</span>
          <input v-model="name" class="input" autocomplete="name" required maxlength="100" autofocus :class="touched && !name.trim() && '!border-danger'" />
        </label>
        <label class="block">
          <span class="field-label">{{ t('auth.email') }}</span>
          <input v-model="email" type="email" class="input" autocomplete="email" required maxlength="254" :class="touched && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()) && '!border-danger'" />
        </label>
        <div>
          <label for="reg-password" class="field-label">{{ t('auth.password') }}</label>
          <PasswordInput id="reg-password" v-model="password" autocomplete="new-password" describedby="reg-rules" :invalid="touched && !checks[0].ok" />
        </div>
        <div>
          <label for="reg-confirm" class="field-label">{{ t('auth.confirmPassword') }}</label>
          <PasswordInput id="reg-confirm" v-model="confirm" autocomplete="new-password" describedby="reg-rules" :invalid="touched && !checks[2].ok" />
        </div>
        <ul id="reg-rules" class="space-y-1 text-body-sm">
          <li v-for="c in checks" :key="c.label" class="flex items-center gap-2" :class="c.ok ? 'text-success' : 'text-muted'">
            <span class="icon text-[16px]">{{ c.ok ? 'check_circle' : 'radio_button_unchecked' }}</span>{{ c.label }}
          </li>
        </ul>
        <p v-if="!first" class="rounded-lg bg-surface-low px-3 py-2 text-body-sm text-ink-variant">
          <span class="icon mr-1 align-middle text-[16px]">info</span>{{ t('auth.approvalNote') }}
        </p>
        <button type="submit" class="btn-primary w-full justify-center" :disabled="busy">
          <span class="icon" :class="{ 'animate-spin': busy }">{{ busy ? 'progress_activity' : 'person_add' }}</span>{{ first ? t('auth.createAdmin') : t('auth.register') }}
        </button>
      </form>
      <p v-if="!first" class="mt-8 border-t border-border pt-6 text-body-sm text-ink-variant">
        {{ t('auth.haveAccount') }} <RouterLink to="/login" class="font-semibold text-accent hover:underline">{{ t('auth.login') }}</RouterLink>
      </p>
    </template>
  </AuthShell>
</template>
