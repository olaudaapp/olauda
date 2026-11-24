<script setup lang="ts">
import { CONTACT_EMAIL } from '~/utils/site';

type Message = Parameters<ReturnType<typeof useI18n>['rt']>[0];

interface RawPrinciple {
  refusal: Message;
  detail: Message;
}

const { t, tm, rt } = useI18n();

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

const principles = computed(() =>
  (tm('about.principles.items') as RawPrinciple[]).map((item) => ({
    refusal: rt(item.refusal),
    detail: rt(item.detail),
  })),
);
</script>

<template>
  <PageIntro :eyebrow="t('about.eyebrow')" :title="t('about.title')" :lede="t('about.lede')" />

  <section class="page page-grid gap-y-6 py-16 md:py-24">
    <h2 class="col-span-12 text-title text-on-ghost lg:col-span-4">
      {{ t('about.story.title') }}
    </h2>
    <div
      class="col-span-12 flex max-w-prose flex-col gap-5 text-lede text-on-ghost-muted lg:col-span-7 lg:col-start-6"
    >
      <p>{{ t('about.story.p1') }}</p>
      <p>{{ t('about.story.p2') }}</p>
    </div>
  </section>

  <section class="bg-stage-ink py-16 text-on-ink md:py-24">
    <div class="page">
      <div class="max-w-2xl">
        <p class="text-xs font-semibold tracking-[0.08em] text-ink-accent uppercase">
          {{ t('about.principles.eyebrow') }}
        </p>
        <h2 class="mt-4 text-title text-on-ink">{{ t('about.principles.title') }}</h2>
      </div>

      <ul class="mt-12 border-t border-stage-ink-border">
        <li
          v-for="item in principles"
          :key="item.refusal"
          class="grid gap-x-gutter gap-y-2 border-b border-stage-ink-border py-7 lg:grid-cols-12 lg:items-baseline"
        >
          <p
            class="font-display text-xl font-bold text-on-ink-subtle line-through decoration-ink-danger decoration-[0.08em] sm:text-2xl lg:col-span-6"
          >
            {{ item.refusal }}
          </p>
          <p class="max-w-prose text-sm leading-relaxed text-on-ink-muted lg:col-span-6">
            {{ item.detail }}
          </p>
        </li>
      </ul>
    </div>
  </section>

  <section class="page page-grid gap-y-6 py-16 md:py-24">
    <h2 class="col-span-12 text-title text-on-ghost lg:col-span-4">
      {{ t('about.team.title') }}
    </h2>
    <div class="col-span-12 flex flex-col items-start gap-6 lg:col-span-7 lg:col-start-6">
      <p class="max-w-prose text-lede text-on-ghost-muted">{{ t('about.team.body') }}</p>
      <BaseButton :href="`mailto:${CONTACT_EMAIL}`" variant="secondary" size="lg">
        {{ CONTACT_EMAIL }}
      </BaseButton>
    </div>
  </section>

  <HomeClosing />
</template>
