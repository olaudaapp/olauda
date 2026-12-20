<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import AdminAccessAppVersions from '@/modules/admin/components/AdminAccessAppVersions.vue';
import { useAccessControls } from '@/modules/admin/composables/useAccessControls';

const { t } = useI18n();
const { controls, loading, saving, load, setSwitch } = useAccessControls();
</script>

<template>
  <BasePageHeader>{{ t('admin.access.platform') }}</BasePageHeader>
  <div class="-mx-4">
    <div v-if="loading && !controls" class="flex justify-center p-4">
      <BaseSpinner on="ghost" size="20px" />
    </div>
    <div v-else-if="!controls" class="flex justify-center p-4">
      <BaseButton variant="ghost" @click="load">
        {{ t('common.actions.retry') }}
      </BaseButton>
    </div>
    <template v-else>
      <!-- Shutdown closes sign-ups without flipping the stored switch, so it
           shows as on and locked while the stored setting waits for its end. -->
      <BaseList
        toggle
        :checked="controls.registrationPaused || controls.shutdown"
        :disabled="controls.shutdown || saving !== null"
        @update:checked="(on: boolean) => setSwitch('registrationPaused', on)"
      >
        <template #label>{{ t('admin.access.registration.label') }}</template>
        <template #desc>{{
          t('admin.access.registration.description')
        }}</template>
      </BaseList>

      <BaseList
        toggle
        :checked="controls.shutdown"
        :disabled="saving !== null"
        :separator="false"
        @update:checked="(on: boolean) => setSwitch('shutdown', on)"
      >
        <template #label>
          <span class="text-danger">{{
            t('admin.access.shutdown.label')
          }}</span>
        </template>
        <template #desc>{{ t('admin.access.shutdown.description') }}</template>
      </BaseList>
    </template>
  </div>
  <AdminAccessAppVersions v-if="controls" :controls="controls" class="mt-6" />
</template>
