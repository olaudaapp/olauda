<script setup lang="ts">
import { Eye, Gift, PenLine } from '@lucide/vue';

const { t } = useI18n();
const appLinks = useAppLinks();

const facts = [
  { key: 'share', icon: PenLine },
  { key: 'see', icon: Eye },
  { key: 'free', icon: Gift },
] as const;
</script>

<template>
  <section class="page pt-[clamp(3.5rem,1.5rem+7vw,9rem)]">
    <div class="page-grid items-end gap-y-12">
      <h1 class="col-span-12 max-w-[12ch] text-display lg:col-span-7">
        {{ t('home.hero.title') }}
      </h1>

      <div class="col-span-12 flex max-w-prose flex-col gap-10 lg:col-span-5">
        <p class="text-lede text-on-ghost-muted">{{ t('home.hero.lede') }}</p>
        <div class="flex flex-col gap-5">
          <div class="flex flex-wrap items-center gap-3">
            <BaseButton :href="appLinks.register" target="_self" variant="action" size="lg">
              {{ t('common.register') }}
            </BaseButton>
            <BaseButton :href="appLinks.login" target="_self" variant="surface" size="lg">
              {{ t('common.login') }}
            </BaseButton>
          </div>
          <p class="text-label text-on-ghost-muted">{{ t('home.hero.invite_hint') }}</p>
        </div>
      </div>
    </div>

    <ul
      class="mt-[clamp(4rem,2.5rem+6vw,8rem)] grid gap-y-5 border-t border-ghost-border pt-8 sm:grid-cols-3 sm:gap-x-8"
    >
      <li v-for="fact in facts" :key="fact.key" class="flex items-center gap-3 text-on-ghost-muted">
        <component :is="fact.icon" :size="20" class="shrink-0 text-on-ghost" aria-hidden="true" />
        <span>{{ t(`home.hero.facts.${fact.key}`) }}</span>
      </li>
    </ul>
  </section>
</template>
