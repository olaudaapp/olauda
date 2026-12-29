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
    <BaseSection :title="t('account.settings.language')">
      <div class="list-bleed">
        <BaseList
          :label="t('account.settings.language')"
          select
          :separator="false"
          :model-value="currentLanguage"
          :options="localeOptions"
          @update:model-value="changeLanguage"
        />
      </div>
    </BaseSection>
  </div>
</template>
