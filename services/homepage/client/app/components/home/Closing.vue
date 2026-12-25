<script setup lang="ts">
const { t } = useI18n();
const app = useAppLinks();
</script>

<template>
  <section class="closing inverse relative isolate overflow-hidden bg-stage-ink">
    <picture class="absolute inset-0 -z-10">
      <source
        media="(max-aspect-ratio: 1/1), (max-width: 47.99rem)"
        srcset="/images/empty-bin-tall.webp"
      />
      <img src="/images/empty-bin.webp" alt="" loading="lazy" class="size-full object-cover" />
    </picture>
    <div class="page">
      <h2 class="max-w-[9.5em] text-hero">{{ t('home.closing.title') }}</h2>
      <p class="mt-6 max-w-[25em] text-lede tracking-[-0.015em]">
        {{ t('home.closing.description') }}
      </p>
      <div class="mt-8 flex flex-wrap items-center gap-x-8 gap-y-4">
        <a :href="app.register" class="cta">{{ t('common.create_account') }}</a>
        <a :href="app.login" class="text-link underline-offset-4 hover:underline">{{
          t('common.sign_in')
        }}</a>
      </div>
    </div>
  </section>
</template>

<style scoped>
.closing {
  display: grid;
  align-items: center;
  min-height: max(36rem, 47vw);
}
img {
  object-position: right bottom;
}
.closing::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background: linear-gradient(90deg, rgb(0 0 0 / 66%), rgb(0 0 0 / 44%) 36%, transparent 72%);
}
@media (max-aspect-ratio: 1/1), (max-width: 47.99rem) {
  .closing {
    align-items: start;
    min-height: clamp(46rem, 178vw, 62rem);
    padding-top: 4.5rem;
  }
  .closing::before {
    background: linear-gradient(170deg, rgb(8 8 8 / 74%), rgb(8 8 8 / 50%) 46%, transparent 72%);
  }
}
</style>
