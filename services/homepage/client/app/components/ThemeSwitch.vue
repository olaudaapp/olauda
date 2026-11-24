<script setup lang="ts">
import { Monitor, Moon, Sun } from '@lucide/vue';

const { t } = useI18n();
const colorMode = useColorMode();

const modes = computed(() => [
  { value: 'system', label: t('nav.theme_system'), icon: Monitor },
  { value: 'light', label: t('nav.theme_light'), icon: Sun },
  { value: 'dark', label: t('nav.theme_dark'), icon: Moon },
]);
</script>

<template>
  <ClientOnly>
    <div
      role="radiogroup"
      :aria-label="t('nav.theme')"
      class="inline-flex items-center gap-0.5 rounded-full border border-ghost-border bg-surface-subtle p-1"
    >
      <button
        v-for="mode in modes"
        :key="mode.value"
        type="button"
        role="radio"
        :aria-checked="colorMode.preference === mode.value"
        :aria-label="mode.label"
        :title="mode.label"
        class="inline-flex h-7 w-8 cursor-pointer items-center justify-center rounded-full transition-colors duration-(--duration-hover)"
        :class="
          colorMode.preference === mode.value
            ? 'bg-surface text-on-ghost shadow-input'
            : 'text-on-ghost-muted hover:text-on-ghost'
        "
        @click="colorMode.preference = mode.value"
      >
        <component :is="mode.icon" :size="14" aria-hidden="true" />
      </button>
    </div>
    <template #fallback>
      <div
        aria-hidden="true"
        class="inline-flex h-9.5 w-[6.5rem] items-center rounded-full border border-ghost-border bg-surface-subtle p-1"
      />
    </template>
  </ClientOnly>
</template>
