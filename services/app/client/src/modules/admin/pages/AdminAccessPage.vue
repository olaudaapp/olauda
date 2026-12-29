<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import AdminAccessAppVersions from '@/modules/admin/components/AdminAccessAppVersions.vue';
import { useAccessControls } from '@/modules/admin/composables/useAccessControls';

const { t } = useI18n();
const { controls, loading, saving, load, setSwitch } = useAccessControls();
</script>

<template>
  <BasePageHeader>{{ t('admin.access.platform') }}</BasePageHeader>
  <BaseLoading v-if="loading && !controls" />
  <BaseLoadError v-else-if="!controls" @retry="load">
    {{ t('admin.access.errors.load') }}
  </BaseLoadError>
  <template v-else>
    <div class="list-bleed">
      <!-- Shutdown closes sign-ups without flipping the stored switch, so it
           shows as on and locked while the stored setting waits for its end. -->
      <BaseList
        :label="t('admin.access.registration.label')"
        :desc="t('admin.access.registration.description')"
        toggle
        :checked="controls.registrationPaused || controls.shutdown"
        :disabled="controls.shutdown || saving !== null"
        @update:checked="(on: boolean) => setSwitch('registrationPaused', on)"
      />

      <BaseList
        :desc="t('admin.access.shutdown.description')"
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
      </BaseList>
    </div>
    <AdminAccessAppVersions :controls="controls" class="mt-6" />
  </template>
</template>
