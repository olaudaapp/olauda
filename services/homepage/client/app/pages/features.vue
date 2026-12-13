<script setup lang="ts">
import { ArrowDown, ArrowRight } from '@lucide/vue';

const { t } = useI18n();
const localePath = useLocalePath();

useSeoMetaWithI18n({
  title: () => t('pages.features.title'),
  description: () => t('pages.features.description'),
});

const sections = [
  { photo: 'classmates', topics: ['home', 'tasks', 'schedule'] },
  { photo: 'notes', topics: ['notes', 'search', 'ai'] },
  { photo: 'campus-mobile', topics: ['groups', 'assistant', 'security'] },
] as const;
const featureLinks = sections.flatMap((section) => section.topics);
</script>

<template>
  <section class="intro inverse relative isolate flex items-end overflow-hidden bg-stage-ink">
    <img
      class="absolute inset-0 -z-20 size-full object-cover object-[50%_28%] md:object-[50%_64%] -scale-x-100"
      src="/images/library.webp"
      alt=""
      fetchpriority="high"
    />
    <div class="page">
      <h1 class="text-hero whitespace-pre-line">{{ t('features.title') }}</h1>
      <p class="mt-6 max-w-lg md:max-w-[min(42vw,31rem)] text-lede tracking-tight">
        {{ t('features.lede') }}
      </p>
    </div>
  </section>
  <nav class="border-b border-ghost-border" :aria-label="t('features.index_label')">
    <div
      class="page grid grid-cols-3 gap-x-3 gap-y-4 py-6 sm:gap-x-5 lg:flex lg:flex-wrap lg:justify-between"
    >
      <a
        v-for="id in featureLinks"
        :key="id"
        :href="`#${id}`"
        class="group inline-flex items-center gap-2 text-[0.81rem] tracking-tight hover:underline underline-offset-4 sm:text-sm"
      >
        {{ t(`features.chapters.${id}.label`) }}
        <ArrowDown
          :size="14"
          class="hidden shrink-0 text-on-ghost-subtle transition-transform sm:block group-hover:translate-y-0.5"
          aria-hidden="true"
        />
      </a>
    </div>
  </nav>

  <div class="page">
    <div
      v-for="({ photo, topics }, index) in sections"
      :key="photo"
      class="grid gap-10 border-ghost-border py-16 not-last:border-b md:grid-cols-2 md:gap-[9%] md:py-28"
    >
      <div class="relative aspect-[3/2] md:aspect-auto" :class="{ 'md:order-last': index === 1 }">
        <img
          :src="`/images/${photo}.webp`"
          alt=""
          loading="lazy"
          class="absolute size-full object-cover md:sticky md:top-8 md:max-h-[90svh]"
        />
      </div>
      <div class="divide-y divide-ghost-border">
        <section v-for="id in topics" :id="id" :key="id" class="py-9 first:pt-0 last:pb-0">
          <p class="text-sm font-medium text-on-ghost-subtle">
            {{ t(`features.chapters.${id}.label`) }}
          </p>
          <h2 :id="`${id}-title`" class="mt-3 text-title">
            {{ t(`features.chapters.${id}.title`) }}
          </h2>
          <p class="mt-4 max-w-prose text-on-ghost-muted lg:text-lg">
            {{ t(`features.chapters.${id}.body`) }}
          </p>
          <NuxtLink
            v-if="id === 'assistant'"
            :to="localePath('docs-ai-assistants')"
            class="text-link mt-4"
          >
            {{ t('features.assistant') }}<ArrowRight :size="17" aria-hidden="true" />
          </NuxtLink>
        </section>
      </div>
    </div>
  </div>
  <HomeClosing />
</template>
<style scoped>
.intro {
  min-height: 66svh;
  padding-block: calc(var(--spacing-header) + 4rem) clamp(3rem, 6vw, 6rem);
}
.intro::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background:
    linear-gradient(90deg, #171711da, #17171177 39%, #1717110d 74%),
    linear-gradient(#171711aa, transparent 52%);
}
h1 {
  font-size: clamp(2.75rem, 6.1vw, 6.25rem);
  animation: rise 0.7s var(--ease-settle) backwards;
}
@media (max-width: 48rem) {
  .intro {
    align-items: flex-start;
    padding-block: 7rem 40svh;
  }
  .intro::before {
    background: linear-gradient(#171711b8, #17171196 48%, #17171112 79%);
  }
  h1 {
    font-size: min(11.25vw, 4rem);
  }
}
</style>
