<script setup lang="ts">
import { CONTACT_EMAIL } from '~/utils/site';

const { t } = useI18n();

useSeoMetaWithI18n({
  title: () => t('pages.about.title'),
  description: () => t('pages.about.description'),
  structuredData: () => ({
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    name: t('pages.about.title'),
    description: t('pages.about.description'),
    isPartOf: { '@id': 'https://olauda.com/#website' },
  }),
});
</script>

<template>
  <div class="page grid items-start gap-12 py-16 md:grid-cols-2 md:gap-[7%] md:py-24">
    <div>
      <p class="mb-6 text-sm font-medium text-on-ghost-muted">{{ t('about.eyebrow') }}</p>
      <h1 class="text-display">{{ t('about.title') }}</h1>
      <p class="mt-7 mb-14 text-lede">{{ t('about.lede') }}</p>
      <section
        v-for="part in ['story', 'principles', 'team']"
        :key="part"
        class="mt-9 border-t border-ghost-border pt-7"
      >
        <h2 class="text-2xl">{{ t(`about.${part}.title`) }}</h2>
        <p class="mt-3 text-on-ghost-muted lg:text-lg">{{ t(`about.${part}.body`) }}</p>
        <a
          v-if="part === 'team'"
          :href="`mailto:${CONTACT_EMAIL}`"
          class="link mt-3 inline-block font-medium"
        >
          {{ CONTACT_EMAIL }}
        </a>
      </section>
    </div>
    <img
      class="max-h-[88svh] w-full object-cover md:sticky md:top-10"
      src="/images/campus-mobile.webp"
      alt=""
      width="960"
      height="1440"
    />
  </div>
  <HomeClosing />
</template>
