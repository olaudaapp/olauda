<script setup lang="ts">
const { t } = useI18n();
const rootRef = ref<HTMLElement | null>(null);
const { revealed } = useReveal(rootRef);

const pillars = computed(() => [
  {
    figure: t('home.trust.items.free.figure'),
    label: t('home.trust.items.free.label'),
    body: t('home.trust.items.free.body'),
  },
  {
    figure: t('home.trust.items.ads.figure'),
    label: t('home.trust.items.ads.label'),
    body: t('home.trust.items.ads.body'),
  },
  {
    figure: t('home.trust.items.germany.figure'),
    label: t('home.trust.items.germany.label'),
    body: t('home.trust.items.germany.body'),
  },
  {
    figure: t('home.trust.items.direct.figure'),
    label: t('home.trust.items.direct.label'),
    body: t('home.trust.items.direct.body'),
  },
]);
</script>

<template>
  <section ref="rootRef" class="border-y border-ghost-border bg-surface-subtle py-16 md:py-24">
    <div class="page reveal-block" :class="{ 'reveal-hidden': !revealed }">
      <div
        class="grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-ghost-border"
      >
        <div
          v-for="(item, index) in pillars"
          :key="item.label"
          class="flex flex-col border-t border-ghost-border pt-6 sm:border-t-0 sm:pt-0"
          :class="index === 0 ? 'lg:pr-8' : index === pillars.length - 1 ? 'lg:pl-8' : 'lg:px-8'"
        >
          <p
            class="font-display text-[clamp(2.5rem,1.5rem+3.5vw,4.5rem)] leading-none font-bold tracking-[-0.04em] text-on-ghost tabular"
          >
            {{ item.figure }}
          </p>
          <h3 class="mt-4 font-display text-base font-bold text-on-ghost">{{ item.label }}</h3>
          <p class="mt-1.5 text-sm leading-relaxed text-on-ghost-muted">{{ item.body }}</p>
        </div>
      </div>
    </div>
  </section>
</template>
