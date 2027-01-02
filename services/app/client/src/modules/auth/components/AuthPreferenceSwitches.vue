<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { isThemeMode, useTheme } from '@/common/composables/useTheme';
import {
  DarkThemeIcon,
  LanguageIcon,
  LightThemeIcon,
  ThemeIcon,
} from '@/common/icons';
import {
  isSupportedLocale,
  languageFollowsDevice,
  LOCALE_OPTIONS,
  switchLocale,
} from '@/i18n';

// Before signing in there is no account to keep the choice with, so it
// stays in this browser, as it does in the app until the user signs in.
const { t, locale } = useI18n();
const { selectedThemeMode, applyTheme } = useTheme();

const themeIcons = {
  system: ThemeIcon,
  light: LightThemeIcon,
  dark: DarkThemeIcon,
} as const;

const themeOptions = computed(() => [
  { value: 'system', label: t('account.settings.theme.options.system') },
  { value: 'light', label: t('account.settings.theme.options.light') },
  { value: 'dark', label: t('account.settings.theme.options.dark') },
]);

function setTheme(mode: string): void {
  if (isThemeMode(mode)) applyTheme(mode);
}

function setLocale(value: string): void {
  if (isSupportedLocale(value)) void switchLocale(value);
}
</script>

<template>
  <div class="flex flex-wrap items-center justify-center gap-2">
    <BaseSelect
      :model-value="selectedThemeMode"
      :options="themeOptions"
      :form="false"
      :title="t('account.settings.theme.label')"
      :name="t('account.settings.theme.label')"
      @update:model-value="setTheme"
    >
      <template #icon="{ option, size }">
        <component
          :is="isThemeMode(option.value) ? themeIcons[option.value] : ThemeIcon"
          :size="size"
          aria-hidden="true"
        />
      </template>
    </BaseSelect>
    <BaseSelect
      v-if="!languageFollowsDevice"
      :model-value="locale"
      :options="LOCALE_OPTIONS"
      :form="false"
      :title="t('account.settings.language')"
      :name="t('account.settings.language')"
      @update:model-value="setLocale"
    >
      <template #icon="{ size }">
        <LanguageIcon :size="size" aria-hidden="true" />
      </template>
    </BaseSelect>
  </div>
</template>
