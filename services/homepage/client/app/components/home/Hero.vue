<script setup lang="ts">
import { ArrowRight, ArrowUpRight } from '@lucide/vue';

const { t } = useI18n();
const app = useAppLinks();
const localePath = useLocalePath();
</script>

<template>
  <section class="hero inverse relative isolate flex items-center overflow-hidden">
    <div class="backdrop absolute inset-0 -z-10">
      <picture>
        <source
          media="(max-width: 47.99rem), (max-aspect-ratio: 1/1)"
          srcset="/images/campus-mobile.webp"
        />
        <img src="/images/hero-poster.webp" fetchpriority="high" alt="" class="object-cover" />
      </picture>
      <!-- The source's media query keeps phones and reduced motion from downloading the video;
           the poster frame beneath shows until it plays. -->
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
          src="/videos/hero.mp4"
          type="video/mp4"
          media="(min-width: 48rem) and (min-aspect-ratio: 1/1) and (prefers-reduced-motion: no-preference)"
        />
      </video>
    </div>
    <div class="page">
      <!-- Both texts are rendered so server rendering needs no screen size; CSS shows the one
           written for the scene on screen. -->
      <h1 class="text-hero whitespace-pre-line">
        <HomeHeroTitle class="basket-copy" :text="t('home.hero.title_video')" />
        <span class="campus-copy">{{ t('home.hero.title') }}</span>
      </h1>
      <p class="max-w-[25em] text-lede leading-[1.5] tracking-[-0.015em]">
        <span class="basket-copy">{{ t('home.hero.description_video') }}</span>
        <span class="campus-copy">{{ t('home.hero.description') }}</span>
      </p>
      <div class="actions flex flex-wrap items-center gap-x-8 gap-y-4">
        <a :href="app.register" class="cta">
          {{ t('common.start') }} <ArrowUpRight :size="19" aria-hidden="true" />
        </a>
        <NuxtLink :to="localePath('features')" class="text-link">
          {{ t('home.features') }} <ArrowRight :size="18" aria-hidden="true" />
        </NuxtLink>
      </div>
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
picture,
img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  max-width: none;
}
img,
video {
  /* Keeps the basket in frame when narrow screens crop the sides. */
  object-position: 80% 50%;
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
 * The text wraps before it reaches the basket. The video covers the hero (16:9, positioned at
 * 80%) and the basket's left edge sits at 60.7% of its width, so the edge lands at
 * 80% × hero − 20% × video width. The hero's height is taken as 100svh, its minimum.
 */
@media not ((max-aspect-ratio: 1/1) or (max-width: 47.99rem)) {
  .page {
    --video-width: max(100cqw, 100svh * 16 / 9);
    --basket-left: calc(80cqw - 0.2 * var(--video-width));
    --text-left: calc(max(0px, (100cqw - var(--container-page)) / 2) + var(--spacing-gutter));
    --basket-gap: 3rem;
    --text-max-width: calc(var(--basket-left) - var(--basket-gap) - var(--text-left));
  }
  h1,
  .actions {
    max-width: var(--text-max-width);
  }
  p {
    max-width: min(26em, var(--text-max-width));
  }
  .hero .campus-copy {
    display: none;
  }
}
@media (max-aspect-ratio: 1/1), (max-width: 47.99rem) {
  .hero {
    align-items: flex-start;
    padding-block: max(15svh, 6.25rem) max(41svh, 16rem);
  }
  img {
    height: 123%;
    transform: scaleX(-1);
    object-position: 46% top;
  }
  video,
  .hero .basket-copy {
    display: none;
  }
  .backdrop::after {
    background: linear-gradient(165deg, #101010b8, #10101092 44%, #10101005 73%);
  }
  h1 {
    font-size: min(11.55vw, 5rem);
  }
  p {
    max-width: 26em;
    margin-block: 1.5rem;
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
