<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import EmptyState from '@/components/ui/EmptyState.vue'
const { t } = useI18n()
</script>

<template>
  <div class="card">
    <EmptyState icon="travel_explore" :title="t('common.notFound')" :text="t('common.notFoundText')">
      <RouterLink to="/" class="btn-primary">{{ t('nav.dashboard') }}</RouterLink>
    </EmptyState>
  </div>
</template>
