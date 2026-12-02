<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { api, errorMessage } from '@/api/client'
import type { Connection, ConnectionTestResult } from '@/api/types'
import { formatNumber } from '@/lib/format'
import BaseModal from '@/components/ui/BaseModal.vue'

const props = defineProps<{ open: boolean; connection?: Connection | null; mockEnabled?: boolean }>()
const emit = defineEmits<{ close: []; saved: [Connection] }>()
const { t } = useI18n()

const form = reactive({ name: '', site_url: '', username: '', app_password: '' })
const showPassword = ref(false)
const testing = ref(false)
const saving = ref(false)
const result = ref<ConnectionTestResult | null>(null)
const error = ref<string | null>(null)
const editing = computed(() => !!props.connection)

watch(
  () => props.open,
  (o) => {
    if (!o) return
    Object.assign(form, props.connection
      ? { name: props.connection.name, site_url: props.connection.site_url, username: props.connection.username, app_password: '' }
      : { name: '', site_url: '', username: '', app_password: '' })
    result.value = null
    error.value = null
    showPassword.value = false
  },
)

const urlValid = computed(() => /^https?:\/\/[^\s/]+/.test(form.site_url.trim()))
const canTest = computed(() => urlValid.value && form.username.trim() && (form.app_password.trim() || editing.value))
const canSave = computed(() => form.name.trim() && urlValid.value && form.username.trim() && (editing.value || form.app_password.trim()))

async function test() {
  testing.value = true
  result.value = null
  try {
    result.value =
      editing.value && !form.app_password.trim()
        ? await api.connections.test(props.connection!.id)
        : await api.connections.testUnsaved({ site_url: form.site_url, username: form.username, app_password: form.app_password })
  } catch (e) {
    result.value = { ok: false, error: errorMessage(e) }
  } finally {
    testing.value = false
  }
}

async function save() {
  saving.value = true
  error.value = null
  try {
    const body = { name: form.name, site_url: form.site_url, username: form.username, ...(form.app_password.trim() ? { app_password: form.app_password } : {}) }
    const saved = editing.value ? await api.connections.update(props.connection!.id, body) : await api.connections.create(body as typeof form)
    emit('saved', saved)
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    saving.value = false
  }
}

function fillMock() {
  Object.assign(form, { name: 'Mock Shop (local)', site_url: 'http://127.0.0.1:8000/mockwp', username: 'admin', app_password: 'mock abcd 1234 efgh 5678' })
}
</script>

<template>
  <BaseModal :open="open" :title="editing ? t('connections.editTitle') : t('connections.newTitle')" size="lg" icon="add_link" @close="emit('close')">
    <form id="conn-form" class="grid gap-4 md:grid-cols-5" autocomplete="off" @submit.prevent="save">
      <div class="space-y-4 md:col-span-3">
        <label class="block"><span class="field-label">{{ t('connections.name') }}</span><input v-model="form.name" class="input" maxlength="100" :placeholder="t('connections.namePlaceholder')" required autofocus /></label>
        <label class="block">
          <span class="field-label">{{ t('connections.siteUrl') }}</span>
          <input v-model="form.site_url" class="input mono" type="url" placeholder="https://myshop.com" required />
          <span v-if="form.site_url && !urlValid" class="mt-1 block text-body-sm text-danger">{{ t('connections.urlInvalid') }}</span>
        </label>
        <label class="block"><span class="field-label">{{ t('connections.username') }}</span><input v-model="form.username" class="input" autocomplete="off" required /></label>
        <label class="block">
          <span class="field-label">{{ t('connections.appPassword') }}</span>
          <span class="relative block">
            <input v-model="form.app_password" :type="showPassword ? 'text' : 'password'" class="input mono pr-10" autocomplete="new-password" :placeholder="editing ? t('connections.keepPassword') : 'xxxx xxxx xxxx xxxx xxxx xxxx'" :required="!editing" />
            <button type="button" class="icon-btn absolute right-1 top-1/2 -translate-y-1/2" :aria-label="showPassword ? t('connections.hidePassword') : t('connections.showPassword')" @click="showPassword = !showPassword">
              <span class="icon text-[18px]">{{ showPassword ? 'visibility_off' : 'visibility' }}</span>
            </button>
          </span>
          <span class="mt-1 flex items-center gap-1 text-body-sm text-muted"><span class="icon text-[14px]">lock</span>{{ t('connections.encrypted') }}</span>
        </label>
      </div>
      <aside class="rounded-lg bg-surface-low p-4 text-body-sm md:col-span-2">
        <p class="flex items-center gap-2 text-title-md"><span class="icon text-accent">help</span>{{ t('connections.howTo') }}</p>
        <ol class="mt-3 list-decimal space-y-2 pl-5 text-ink-variant">
          <li v-for="n in 4" :key="n">{{ t(`connections.howToStep${n}`) }}</li>
        </ol>
        <p class="mt-3 text-muted">{{ t('connections.howToNote') }}</p>
        <button v-if="mockEnabled && !editing" type="button" class="btn-soft btn-sm mt-4 w-full" @click="fillMock"><span class="icon text-[16px]">science</span>{{ t('connections.useMock') }}</button>
      </aside>
    </form>

    <div class="mt-5 flex flex-wrap items-center gap-3 rounded-lg border border-border p-3" aria-live="polite">
      <button type="button" class="btn-secondary btn-sm" :disabled="!canTest || testing" @click="test">
        <span class="icon text-[18px]" :class="{ 'animate-spin': testing }">{{ testing ? 'progress_activity' : 'bolt' }}</span>{{ t('connections.test') }}
      </button>
      <span v-if="!result && !testing" class="text-body-sm text-muted">{{ t('connections.testHint') }}</span>
      <span v-else-if="result?.ok" class="flex flex-wrap items-center gap-2 text-body-sm text-success">
        <span class="icon icon-fill">check_circle</span>
        {{ t('connections.testOk', { site: result.site_name, media: formatNumber(result.media_total ?? 0), ms: result.latency_ms }) }}
        <span v-if="result.is_admin === false" class="badge-warning normal-case">{{ t('connections.notAdmin') }}</span>
      </span>
      <span v-else-if="result" class="flex items-start gap-2 text-body-sm text-danger">
        <span class="icon icon-fill">error</span>
        <span>{{ result.error }}<template v-if="result.hint"><br /><span class="text-ink-variant">{{ result.hint }}</span></template></span>
      </span>
    </div>
    <p v-if="error" class="mt-3 rounded-lg bg-danger-soft px-4 py-3 text-body-sm text-danger" role="alert">{{ error }}</p>

    <template #footer>
      <button class="btn-secondary" @click="emit('close')">{{ t('common.cancel') }}</button>
      <button type="submit" form="conn-form" class="btn-primary" :disabled="!canSave || saving"><span class="icon text-[18px]">save</span>{{ t('common.save') }}</button>
    </template>
  </BaseModal>
</template>
