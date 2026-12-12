<script setup lang="ts">
const { t } = useI18n();
const appLinks = useAppLinks();
</script>

<template>
  <section class="overflow-x-clip pt-8 pb-14 md:pt-12 md:pb-20">
    <div class="page">
      <div class="grid gap-12 lg:grid-cols-12 lg:items-center lg:gap-8">
        <div class="min-w-0 lg:col-span-7">
          <h1 class="text-hero tracking-[-0.04em] text-on-ghost">
            {{ t('home.hero.title') }}
          </h1>

          <p class="mt-6 max-w-xl text-lede text-on-ghost-muted md:mt-8">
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

        <div class="min-w-0 lg:col-span-5">
          <HomeHeroPhone class="lg:items-end" />
        </div>
      </div>
    </div>
  </section>
</template>
