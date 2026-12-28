<script setup lang="ts">
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { usePreferences } from '@/modules/account/composables/usePreferences';
import type { ThemeMode } from '@/common/composables/useTheme';
import AccountThemePreview from './AccountThemePreview.vue';
import { haptic } from '@/common/utils/haptics';

const { t } = useI18n();
const { currentTheme, setTheme } = usePreferences();

const headingId = useId();
const radioName = useId();

const themeOptions = computed<{ value: ThemeMode; label: string }[]>(() => [
  { value: 'light', label: t('account.settings.theme.options.light') },
  { value: 'dark', label: t('account.settings.theme.options.dark') },
  { value: 'system', label: t('account.settings.theme.options.system') },
]);

function selectTheme(theme: ThemeMode) {
  setTheme(theme);
  haptic('selection');
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <section class="flex flex-col gap-4">
      <h3 :id="headingId">{{ t('account.settings.theme.label') }}</h3>

      <div
        role="radiogroup"
        :aria-labelledby="headingId"
        class="flex justify-around"
      >
        <label
          v-for="option in themeOptions"
          :key="option.value"
          class="group flex flex-1 flex-col items-center gap-2.5 mx-1.5 max-w-30 sidebar:max-w-42 cursor-pointer rounded-xl has-focus-visible:focus-outline has-focus-visible:outline-offset-8"
        >
          <input
            type="radio"
            class="peer sr-only"
            :name="radioName"
            :value="option.value"
            :checked="option.value === currentTheme"
            @change="selectTheme(option.value)"
          />
          <AccountThemePreview
            :theme="option.value"
            class="w-full outline-2 outline-offset-2 outline-transparent transition-[outline-color] duration-(--duration-focus) ease-(--ease-focus) group-hover:outline-ghost-border peer-checked:outline-accent"
          />
          <span
            class="text-sm font-medium text-on-ghost-muted transition-colors duration-(--duration-focus) ease-(--ease-focus) peer-checked:text-on-ghost"
          >
            {{ option.label }}
          </span>
        </label>
      </div>
    </section>
  </div>
</template>
