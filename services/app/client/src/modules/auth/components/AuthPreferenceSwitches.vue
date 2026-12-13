<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { Languages, Moon, Sun, SunMoon } from '@lucide/vue';
import { isThemeMode, useTheme } from '@/common/composables/useTheme';
import { isSupportedLocale, languageFollowsDevice, switchLocale } from '@/i18n';

// Before signing in there is no account to keep the choice with, so it
// stays in this browser, as it does in the app until the user signs in.
const { t, locale } = useI18n();
const { selectedThemeMode, applyTheme } = useTheme();

const themeIcons = { system: SunMoon, light: Sun, dark: Moon } as const;

const themeOptions = computed(() => [
  { value: 'system', label: t('account.settings.theme.options.system') },
  { value: 'light', label: t('account.settings.theme.options.light') },
  { value: 'dark', label: t('account.settings.theme.options.dark') },
]);

// Each language is named in itself, so it can be found from any other.
const localeOptions = [
  { value: 'de', label: 'Deutsch' },
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
  { value: 'fr', label: 'Français' },
  { value: 'tr', label: 'Türkçe' },
];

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
          :is="isThemeMode(option.value) ? themeIcons[option.value] : SunMoon"
          :size="size"
          aria-hidden="true"
        />
      </template>
    </BaseSelect>
    <BaseSelect
      v-if="!languageFollowsDevice"
      :model-value="locale"
      :options="localeOptions"
      :form="false"
      :title="t('account.settings.language')"
      :name="t('account.settings.language')"
      @update:model-value="setLocale"
    >
      <template #icon="{ size }">
        <Languages :size="size" aria-hidden="true" />
      </template>
    </BaseSelect>
  </div>
</template>
