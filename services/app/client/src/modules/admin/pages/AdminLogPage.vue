<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import AdminEventLog from '@/modules/admin/components/AdminEventLog.vue';

const { t } = useI18n();
</script>

<template>
  <p class="type-secondary mb-4">
    {{ t('admin.log.hint') }}
  </p>
  <AdminEventLog />
</template>
