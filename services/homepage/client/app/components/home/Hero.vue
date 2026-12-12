<script setup lang="ts">
const { t } = useI18n();
const appLinks = useAppLinks();
</script>

<template>
  <section class="overflow-x-clip pt-8 pb-14 md:pt-12 md:pb-20">
    <div class="page">
      <div class="grid gap-6 lg:grid-cols-12 lg:items-end">
        <div class="lg:col-span-7">
          <h1 class="text-hero tracking-[-0.04em] text-on-ghost">
            {{ t('home.hero.title') }}
          </h1>
        </div>

        <div class="lg:col-span-5 lg:pb-1">
          <p class="text-lede text-on-ghost-muted">
            {{ t('home.hero.lede') }}
          </p>

          <div class="mt-6 flex flex-wrap items-center gap-3">
            <BaseButton :href="appLinks.register" variant="primary" size="lg">
              {{ t('common.create_account') }}
            </BaseButton>
            <BaseButton :href="appLinks.login" variant="secondary" size="lg">
              {{ t('common.sign_in') }}
            </BaseButton>
          </div>

          <p class="mt-3 text-label text-on-ghost-subtle">
            {{ t('home.hero.platforms') }}
          </p>
          <p class="mt-1 text-label text-on-ghost-subtle">
            {{ t('home.hero.invite_hint') }}
          </p>
        </div>
      </div>

      <div class="mt-8 md:mt-10">
        <HomeChaosOrder />
      </div>
    </div>
  </section>
</template>
