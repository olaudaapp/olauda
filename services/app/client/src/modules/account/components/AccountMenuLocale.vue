<script setup lang="ts">
import { LanguageIcon } from '@/common/icons';
import { usePreferences } from '@/modules/account/composables/usePreferences';
import { isSupportedLocale, LOCALE_OPTIONS } from '@/i18n';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

const { currentLanguage, setLanguage } = usePreferences();

function updateLocale(loc: string) {
  if (isSupportedLocale(loc)) setLanguage(loc);
}
</script>

<template>
  <BaseMenuSelect
    :model-value="currentLanguage"
    :options="LOCALE_OPTIONS"
    :prefix="t('account.settings.language')"
    :icon="LanguageIcon"
    @update:model-value="updateLocale"
  />
</template>
