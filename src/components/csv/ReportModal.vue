<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { api, download } from '@/api/client'
import BaseModal from '@/components/ui/BaseModal.vue'

const props = defineProps<{ open: boolean; jobId: string; initialFormat?: 'csv' | 'json'; filename?: string | null }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const format = ref<'csv' | 'json'>('csv')
const scope = ref<'all' | 'failed' | 'uploaded' | 'invalid'>('all')
watch(
  () => props.open,
  (o) => o && (format.value = props.initialFormat ?? 'csv'),
)
const sample = {
  csv: 'row_number,category_id,category_name,google_storage_url,alt_text,is_valid,validation_errors,status,wp_attachment_id,error_message\n1,42,Fruit,https://storage.googleapis.com/…/fruit.jpg,Fresh fruit,True,,uploaded,4834,',
  json: '{\n  "job": { "id": "…", "original_filename": "…", "valid_rows": 42 },\n  "scope": "all",\n  "rows": [ { "row_number": 1, "status": "uploaded", "wp_attachment_id": 4834 } ]\n}',
}
function go() {
  download(api.csv.reportUrl(props.jobId, format.value, scope.value))
  emit('close')
}
</script>

<template>
  <BaseModal :open="open" :title="t('csv.report.title')" icon="download" @close="emit('close')">
    <p class="text-body-sm text-ink-variant">{{ t('csv.report.text', { file: filename ?? '' }) }}</p>
    <fieldset class="mt-4">
      <legend class="field-label">{{ t('csv.report.format') }}</legend>
      <div class="grid grid-cols-2 gap-3">
        <label v-for="f in (['csv', 'json'] as const)" :key="f" class="flex cursor-pointer items-center gap-3 rounded-lg border p-3" :class="format === f ? 'border-accent bg-accent-soft/60' : 'border-border'">
          <input v-model="format" type="radio" :value="f" class="accent-[rgb(var(--c-accent))]" />
          <span class="icon text-accent">{{ f === 'csv' ? 'table_view' : 'data_object' }}</span>
          <span><span class="block text-title-md uppercase">{{ f }}</span><span class="text-body-sm text-ink-variant">{{ t(`csv.report.${f}Hint`) }}</span></span>
        </label>
      </div>
    </fieldset>
    <label class="mt-4 block">
      <span class="field-label">{{ t('csv.report.scope') }}</span>
      <select v-model="scope" class="select">
        <option v-for="s in (['all', 'uploaded', 'failed', 'invalid'] as const)" :key="s" :value="s">{{ t(`csv.report.scopes.${s}`) }}</option>
      </select>
    </label>
    <p class="field-label mt-4">{{ t('csv.report.preview') }}</p>
    <pre class="code-block max-h-40 whitespace-pre-wrap">{{ sample[format] }}</pre>
    <template #footer>
      <button class="btn-secondary" @click="emit('close')">{{ t('common.cancel') }}</button>
      <button class="btn-primary" @click="go"><span class="icon text-[18px]">download</span>{{ t('csv.report.download') }}</button>
    </template>
  </BaseModal>
</template>
