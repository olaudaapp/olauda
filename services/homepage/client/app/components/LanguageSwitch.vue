<script setup lang="ts">
const { locale, locales, t } = useI18n();
const switchLocalePath = useSwitchLocalePath();
</script>

<template>
  <nav
    :aria-label="t('nav.language')"
    class="inline-flex items-center gap-0.5 rounded-full border border-ghost-border bg-surface-subtle p-1"
  >
    <NuxtLink
      v-for="item in locales"
      :key="item.code"
      :to="switchLocalePath(item.code)"
      :aria-current="locale === item.code ? 'true' : undefined"
      class="inline-flex h-7 items-center rounded-full px-3 text-xs font-medium transition-colors duration-(--duration-hover)"
      :class="
        locale === item.code
          ? 'bg-surface text-on-ghost shadow-input'
          : 'text-on-ghost-muted hover:text-on-ghost'
      "
    >
      {{ item.name }}
    </NuxtLink>
  </nav>
</template>
