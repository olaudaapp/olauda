<script setup lang="ts">
import { usePreferences } from '@/modules/account/composables/usePreferences';
import { isSupportedLocale } from '@/i18n';
import { Languages } from '@lucide/vue';
import type { MenuOption } from '@/common/types';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

const localeOptions: MenuOption[] = [
  { value: 'de', label: 'Deutsch', icon: Languages },
  { value: 'en', label: 'English', icon: Languages },
  { value: 'es', label: 'Español', icon: Languages },
  { value: 'fr', label: 'Français', icon: Languages },
  { value: 'tr', label: 'Türkçe', icon: Languages },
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
    @update:model-value="updateLocale"
  />
</template>
