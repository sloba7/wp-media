<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

/** Password field with a show/hide toggle. */
defineProps<{ id: string; autocomplete: string; invalid?: boolean; describedby?: string }>()
const model = defineModel<string>({ required: true })
const { t } = useI18n()
const visible = ref(false)
</script>

<template>
  <div class="relative">
    <input
      :id="id"
      v-model="model"
      :type="visible ? 'text' : 'password'"
      class="input pr-11"
      :class="invalid && '!border-danger'"
      :autocomplete="autocomplete"
      :aria-invalid="invalid || undefined"
      :aria-describedby="describedby"
      required
      maxlength="200"
    />
    <button
      type="button"
      class="icon-btn absolute right-1 top-1/2 -translate-y-1/2"
      :aria-label="visible ? t('auth.hidePassword') : t('auth.showPassword')"
      :aria-pressed="visible"
      @click="visible = !visible"
    >
      <span class="icon text-[20px] text-muted">{{ visible ? 'visibility_off' : 'visibility' }}</span>
    </button>
  </div>
</template>
