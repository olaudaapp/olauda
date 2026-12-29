<script setup lang="ts">
const { t, locale } = useI18n();
const { url } = useSiteConfig();
const previewImage = computed(() => {
  const suffix = locale.value === 'en' ? '' : `-${locale.value}`;
  return `${url}/og-image${suffix}.jpg`;
});
const previewImageAlt = () => t('common.link_preview_image');
useSeoMeta({
  ogImage: previewImage,
  ogImageAlt: previewImageAlt,
  twitterImage: previewImage,
  twitterImageAlt: previewImageAlt,
});
const i18nHead = useLocaleHead({ seo: true });

useHead({
  htmlAttrs: { lang: () => i18nHead.value.htmlAttrs.lang },
  link: () => i18nHead.value.link,
  meta: () => i18nHead.value.meta,
});
</script>

<template>
  <div class="flex min-h-dvh flex-col">
    <a
      href="#main-content"
      class="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-500 focus:rounded-full focus:bg-action focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-on-action"
    >
      {{ t('nav.skip_to_content') }}
    </a>
    <HomepageHeader />
    <main id="main-content" class="flex-1">
      <slot />
    </main>
    <HomepageFooter />
  </div>
</template>
