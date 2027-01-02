<script setup lang="ts">
import { computed } from 'vue';
import { DarkThemeIcon, LightThemeIcon, ThemeIcon } from '@/common/icons';
import { usePreferences } from '@/modules/account/composables/usePreferences';
import { isThemeMode } from '@/common/composables/useTheme';
import type { MenuOption } from '@/common/types';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

const themeOptions = computed<MenuOption[]>(() => [
  {
    value: 'system',
    label: t('account.settings.theme.options.system'),
    icon: ThemeIcon,
  },
  {
    value: 'dark',
    label: t('account.settings.theme.options.dark'),
    icon: DarkThemeIcon,
  },
  {
    value: 'light',
    label: t('account.settings.theme.options.light'),
    icon: LightThemeIcon,
  },
]);

const { currentTheme, setTheme } = usePreferences();

function updateTheme(mode: string) {
  if (isThemeMode(mode)) setTheme(mode);
}
</script>

<template>
  <BaseMenuSelect
    :model-value="currentTheme"
    :options="themeOptions"
    :prefix="t('account.settings.theme.label')"
    @update:model-value="updateTheme"
  />
</template>
