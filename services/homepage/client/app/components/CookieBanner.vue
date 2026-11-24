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
      class="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-(--z-notice) flex items-center gap-4 rounded-3xl border border-ghost-border bg-glass py-2.5 pr-2.5 pl-5 text-label text-on-ghost shadow-menu backdrop-blur-xl sm:right-auto sm:left-4 sm:max-w-md"
    >
      <p class="flex-1">
        {{ t('cookie.text') }}
        <NuxtLink
          :to="localePath('legal-privacy-policy')"
          class="link whitespace-nowrap text-on-ghost"
        >
          {{ t('cookie.link') }}
        </NuxtLink>
      </p>
      <button
        type="button"
        class="h-9 shrink-0 cursor-pointer rounded-full bg-action px-4 font-medium text-on-action transition-colors hover:bg-action-hover"
        @click="dismissed = true"
      >
        {{ t('cookie.dismiss') }}
      </button>
    </div>
  </Transition>
</template>
