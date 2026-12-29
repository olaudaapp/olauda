<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { usePreferences } from '@/modules/account/composables/usePreferences';
import { isSupportedLocale, LOCALE_OPTIONS } from '@/i18n';

const { t } = useI18n();
const { currentLanguage, setLanguage } = usePreferences();

function changeLanguage(language: string) {
  if (isSupportedLocale(language)) setLanguage(language);
}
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
          :options="LOCALE_OPTIONS"
          @update:model-value="changeLanguage"
        />
      </div>
    </BaseSection>
  </div>
</template>
