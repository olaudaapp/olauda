<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { usePreferences } from '@/modules/account/composables/usePreferences';
import { isSupportedLocale } from '@/i18n';
import type { UnitOption } from '@/common/components/BaseSelect.vue';

const { t } = useI18n();
const { currentLanguage, setLanguage } = usePreferences();

function changeLanguage(language: string) {
  if (isSupportedLocale(language)) setLanguage(language);
}

const localeOptions: UnitOption[] = [
  { value: 'de', label: 'Deutsch' },
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
  { value: 'fr', label: 'Français' },
  { value: 'tr', label: 'Türkçe' },
];
</script>

<template>
  <div class="flex flex-col gap-8">
    <section class="flex flex-col gap-2">
      <h3>{{ t('account.settings.language') }}</h3>

      <div class="flex flex-col max-md:-mx-6">
        <BaseList
          select
          :separator="false"
          :model-value="currentLanguage"
          :options="localeOptions"
          :title="t('account.settings.language')"
          @update:model-value="changeLanguage"
        >
          <template #label>
            {{ t('account.settings.language') }}
          </template>
        </BaseList>
      </div>
    </section>
  </div>
</template>
