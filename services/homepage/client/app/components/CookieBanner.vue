<script setup lang="ts">
const { t } = useI18n();
const localePath = useLocalePath();

const dismissed = useCookie<boolean>('cookie_notice_dismissed', { maxAge: 60 * 60 * 24 * 180 });
</script>

<template>
  <Transition leave-active-class="transition-opacity duration-200" leave-to-class="opacity-0">
    <div
      v-if="!dismissed"
      role="region"
      :aria-label="t('cookie.link')"
      class="flex items-center justify-between max-sm:flex-col max-sm:items-start gap-4 border-t border-ghost-border pt-5 text-label text-on-ghost-muted"
    >
      <p class="flex-1">
        {{ t('cookie.text') }}
        <NuxtLink :to="localePath('legal-privacy-policy')" class="link text-on-ghost">
          {{ t('cookie.link') }}
        </NuxtLink>
      </p>
      <button
        type="button"
        class="h-9 shrink-0 cursor-pointer rounded-full bg-surface-raised px-4 font-medium text-on-ghost hover:bg-action hover:text-on-action"
        @click="dismissed = true"
      >
        {{ t('cookie.dismiss') }}
      </button>
    </div>
  </Transition>
</template>
