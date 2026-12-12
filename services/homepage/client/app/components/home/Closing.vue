<script setup lang="ts">
import { ArrowRight } from '@lucide/vue';

const { t } = useI18n();
const appLinks = useAppLinks();
</script>

<template>
  <section class="relative overflow-hidden bg-stage-ink py-(--spacing-section) text-on-ink">
    <div class="page relative z-10">
      <div class="max-w-3xl">
        <p class="text-xs font-semibold tracking-[0.08em] text-ink-accent uppercase">
          {{ t('home.closing.eyebrow') }}
        </p>
        <h2 class="mt-4 text-display text-on-ink">
          {{ t('home.closing.title') }}
        </h2>
        <p class="mt-5 max-w-xl text-lede text-on-ink-muted">
          {{ t('home.closing.lede') }}
        </p>

        <div class="mt-8 flex flex-wrap items-center gap-3">
          <BaseButton :href="appLinks.register" variant="inverted" size="lg" :icon="ArrowRight">
            {{ t('common.create_account') }}
          </BaseButton>
          <BaseButton :href="appLinks.login" variant="inverted-ghost" size="lg">
            {{ t('common.sign_in') }}
          </BaseButton>
        </div>

        <p class="mt-8 text-label text-on-ink-muted">
          {{ t('home.closing.apps') }}
        </p>
        <StoreBadges class="mt-3 text-on-ink-muted" />
      </div>
    </div>

    <BrandLogo
      class="pointer-events-none absolute -right-24 -bottom-24 size-[26rem] text-white opacity-[0.045] md:-right-16 md:-bottom-28 md:size-[34rem]"
    />
  </section>
</template>
