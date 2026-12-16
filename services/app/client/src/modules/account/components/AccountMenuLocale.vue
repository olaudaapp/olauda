<script setup lang="ts">
import { usePreferences } from '@/modules/account/composables/usePreferences';
import { isSupportedLocale } from '@/i18n';
import { Languages } from '@lucide/vue';
import type { MenuOption } from '@/common/types';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

const localeOptions: MenuOption[] = [
  { value: 'de', label: 'Deutsch' },
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
  { value: 'fr', label: 'Français' },
  { value: 'tr', label: 'Türkçe' },
];

const { currentLanguage, setLanguage } = usePreferences();

function updateLocale(loc: string) {
  if (isSupportedLocale(loc)) setLanguage(loc);
}
</script>

<template>
  <BaseMenuSelect
    :model-value="currentLanguage"
    :options="localeOptions"
    :prefix="t('account.settings.language')"
    :icon="Languages"
    @update:model-value="updateLocale"
  />
</template>
