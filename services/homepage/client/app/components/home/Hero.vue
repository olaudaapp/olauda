<script setup lang="ts">
const { t } = useI18n();
const app = useAppLinks();
const localePath = useLocalePath();
</script>

<template>
  <section class="hero inverse relative isolate grid items-center overflow-hidden">
    <div class="backdrop absolute inset-0 -z-10">
      <img
        src="/images/hero-bin.webp"
        fetchpriority="high"
        alt=""
        class="absolute inset-0 size-full max-w-none object-cover"
      />
      <!-- The poster frame beneath shows until the video plays; the source's media query keeps
           reduced motion from downloading the video. -->
      <video
        autoplay
        muted
        loop
        playsinline
        disablepictureinpicture
        aria-hidden="true"
        class="absolute inset-0 size-full object-cover"
      >
        <source
          src="/videos/hero-bin.mp4"
          type="video/mp4"
          media="(prefers-reduced-motion: no-preference)"
        />
      </video>
    </div>
    <div class="page">
      <h1 class="text-hero">
        <HomeHeroTitle class="title" :text="t('home.hero.title')" />
      </h1>
      <p class="max-w-[25em] text-lede leading-[1.5] tracking-[-0.015em]">
        {{ t('home.hero.description') }}
      </p>
      <div class="actions flex flex-wrap items-center gap-x-8 gap-y-4">
        <a :href="app.register" class="cta">
          {{ t('common.create_account') }}
        </a>
        <NuxtLink :to="localePath('features')" class="text-link">
          {{ t('home.features') }}
        </NuxtLink>
      </div>
      <small class="mt-4 block text-sm text-white/70">{{ t('home.hero.free_note') }}</small>
    </div>
  </section>
</template>
<style scoped>
.hero {
  container-type: inline-size;
  background: var(--color-stage-ink);
  min-height: 100svh;
  padding-block: calc(var(--spacing-header) + 4rem) 8rem;
}
/*
 * One square video serves every screen. The bin stands in its lower right corner, so wide screens
 * crop the wall above it and tall screens the wall beside it.
 */
img,
video {
  object-position: right bottom;
}
.backdrop::after {
  content: '';
  position: absolute;
  inset: 0;
  background:
    linear-gradient(
      to bottom,
      rgb(0 0 0 / 57%),
      transparent 25%,
      transparent 72%,
      rgb(0 0 0 / 24%)
    ),
    linear-gradient(90deg, rgb(0 0 0 / 70%), rgb(0 0 0 / 48%) 34%, transparent 75%);
}
h1 {
  font-size: clamp(3rem, min(6.4vw, 13svh), 6.65rem);
}
p {
  margin-block: clamp(1.4rem, 3.5svh, 2.25rem) clamp(1.7rem, 4.1svh, 2.5rem);
}
/*
 * The text wraps before it reaches the bin. On wide screens the video is as wide as the hero, and
 * the bin's left edge sits at 62% of its width.
 */
@media not ((max-aspect-ratio: 1/1) or (max-width: 47.99rem)) {
  .page {
    --bin-left: 62cqw;
    --text-left: calc(max(0px, (100cqw - var(--container-page)) / 2) + var(--spacing-gutter));
    --bin-gap: 3rem;
    --text-max-width: calc(var(--bin-left) - var(--bin-gap) - var(--text-left));
  }
  h1,
  .actions {
    max-width: var(--text-max-width);
  }
  p {
    max-width: min(26em, var(--text-max-width));
  }
}
/*
 * The text stands above the bin, whose rim sits at 63% of the video's height. The rows keep that
 * ratio when a longer text makes the hero taller than the screen, since the video grows with it.
 */
@media (max-aspect-ratio: 1/1), (max-width: 47.99rem) {
  .hero {
    grid-template-rows: 61fr 39fr;
    align-items: flex-start;
    padding-block: 0;
  }
  .page {
    padding-top: max(13svh, 5.5rem);
  }
  .backdrop::after {
    background: linear-gradient(165deg, #101010b8, #10101092 44%, #10101005 73%);
  }
  .hero .title {
    --fit-max-size: min(10svh, 6.65rem);
  }
  p {
    max-width: 26em;
    margin-block: clamp(1rem, 2.8svh, 1.5rem);
  }
}
@media (max-width: 39.99rem) {
  .actions {
    gap: 1rem;
  }
  p {
    font-size: 1rem;
  }
  .actions a {
    font-size: 0.9rem;
    gap: 0.6rem;
  }
  .cta {
    min-height: 3.125rem;
    padding-inline: 1.125rem;
  }
  .text-link {
    display: none;
  }
}
</style>
