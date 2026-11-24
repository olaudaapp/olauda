<script setup lang="ts">
import { ArrowRight } from '@lucide/vue';

const { t } = useI18n();
const appLinks = useAppLinks();
</script>

<template>
  <section class="pt-8 pb-14 md:pt-12 md:pb-20">
    <div class="page">
      <div class="grid gap-6 lg:grid-cols-12 lg:items-end">
        <div class="lg:col-span-7">
          <h1
            class="text-hero tracking-[-0.04em] text-on-ghost animate-enter"
            style="--enter-delay: 20ms"
          >
            {{ t('home.hero.title') }}
          </h1>
        </div>

        <div class="lg:col-span-5 lg:pb-1">
          <p class="text-lede text-on-ghost-muted animate-enter" style="--enter-delay: 70ms">
            {{ t('home.hero.lede') }}
          </p>

          <div
            class="mt-6 flex flex-wrap items-center gap-3 animate-enter"
            style="--enter-delay: 110ms"
          >
            <BaseButton :href="appLinks.register" variant="primary" size="lg" :icon="ArrowRight">
              {{ t('common.create_account') }}
            </BaseButton>
            <BaseButton :href="appLinks.login" variant="secondary" size="lg">
              {{ t('common.sign_in') }}
            </BaseButton>
          </div>

          <p
            class="mt-3 text-label text-on-ghost-subtle animate-enter"
            style="--enter-delay: 140ms"
          >
            {{ t('home.hero.invite_hint') }}
          </p>
        </div>
      </div>

      <div class="mt-8 md:mt-10 animate-enter" style="--enter-delay: 160ms">
        <HomeChaosOrder />
      </div>
    </div>
  </section>
</template>
