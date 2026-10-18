<script setup lang="ts">
import { useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAccessControls } from '@/modules/admin/composables/useAccessControls';

const I18N_BASE = 'admin.overview.access_controls';

const { t } = useI18n();
const { controls, loading, saving, load, setSwitch } = useAccessControls();
const titleId = useId();
</script>

<template>
  <section :aria-labelledby="titleId">
    <h3 class="mb-2!" :id="titleId">{{ t(`${I18N_BASE}.title`) }}</h3>

    <div class="-mx-4">
      <div v-if="loading && !controls" class="flex justify-center p-4">
        <BaseSpinner on="ghost" size="20px" />
      </div>
      <div v-else-if="!controls" class="flex justify-center p-4">
        <BaseButton variant="ghost" @click="load">
          {{ t(`${I18N_BASE}.retry`) }}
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
          <template #label>{{ t(`${I18N_BASE}.registration.label`) }}</template>
          <template #desc>{{ t(`${I18N_BASE}.registration.hint`) }}</template>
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
              t(`${I18N_BASE}.shutdown.label`)
            }}</span>
          </template>
          <template #desc>{{ t(`${I18N_BASE}.shutdown.hint`) }}</template>
        </BaseList>
      </template>
    </div>
  </section>
</template>
