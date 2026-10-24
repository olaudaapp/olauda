<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import AdminEmailActivity from '@/modules/admin/components/AdminEmailActivity.vue';
import AdminEmailQuota from '@/modules/admin/components/AdminEmailQuota.vue';
import { useEmailStats } from '@/modules/admin/composables/useEmailStats';

const { t } = useI18n();
const { activity, quota } = useEmailStats();
</script>

<template>
  <BasePageHeader>{{ t('admin.email.title') }}</BasePageHeader>
  <div class="flex flex-col gap-7">
    <div v-if="quota" class="grid md:grid-cols-2 xl:grid-cols-3 px-4 gap-8">
      <AdminEmailQuota :quota="quota" />
    </div>

    <AdminEmailActivity v-if="activity" :activity="activity" />
  </div>
</template>
