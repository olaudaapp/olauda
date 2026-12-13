<script setup lang="ts">
import { ArrowDown, ArrowRight, ArrowUpRight } from '@lucide/vue';

const { t } = useI18n();
const app = useAppLinks();
const localePath = useLocalePath();

function scrollToOverview() {
  const overview = document.getElementById('overview');
  overview?.focus({ preventScroll: true });
  overview?.scrollIntoView({
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  });
}
</script>

<template>
  <section class="hero inverse relative isolate flex items-center overflow-hidden">
    <picture class="absolute inset-0 -z-10">
      <source
        media="(max-width: 47.99rem), (max-aspect-ratio: 1/1)"
        srcset="/images/campus-mobile.webp"
      />
      <img src="/images/campus.webp" fetchpriority="high" alt="" class="h-full object-cover" />
    </picture>
    <div class="page">
      <h1 class="text-hero whitespace-pre-line">{{ t('home.hero.title') }}</h1>
      <p class="max-w-[25em] text-lede leading-[1.5] tracking-[-0.015em]">
        {{ t('home.hero.description') }}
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
    <div class="page absolute inset-x-0 bottom-[5svh] hidden sm:block">
      <button
        type="button"
        class="group grid size-11 cursor-pointer place-items-center rounded-full border border-white/40 transition-colors hover:border-white"
        :aria-label="t('home.overview.title')"
        @click="scrollToOverview"
      >
        <ArrowDown
          :size="19"
          :stroke-width="1.6"
          class="transition-transform group-hover:translate-y-0.5"
          aria-hidden="true"
        />
      </button>
    </div>
  </section>
</template>
<style scoped>
.hero {
  background: #30271f;
  min-height: 100svh;
  padding-block: calc(var(--spacing-header) + 4rem) 8rem;
}
picture {
  animation: focus-in 1.4s ease-out backwards;
}
img {
  width: 117%;
  max-width: none;
  transform: scaleX(-1);
  object-position: 50% 49%;
}
picture::after {
  content: '';
  position: absolute;
  inset: 0;
  background:
    linear-gradient(
      to bottom,
      rgb(15 14 12 / 57%),
      transparent 25%,
      transparent 72%,
      rgb(15 14 12 / 24%)
    ),
    linear-gradient(90deg, rgb(16 15 13 / 70%), rgb(20 18 14 / 48%) 34%, transparent 75%);
}
h1 {
  font-size: clamp(3rem, min(6.4vw, 13svh), 6.65rem);
}
p {
  margin-block: clamp(1.4rem, 3.5svh, 2.25rem) clamp(1.7rem, 4.1svh, 2.5rem);
}
/* The heading is the page's largest contentful paint: it moves into place but never starts hidden, so the browser counts it as painted with the first frame. */
h1 {
  animation: settle 0.8s var(--ease-settle) backwards;
}
p,
.actions {
  animation: rise 0.8s var(--ease-settle) backwards;
}
p {
  animation-delay: 80ms;
}
.actions {
  animation-delay: 160ms;
}
@keyframes settle {
  from {
    transform: translateY(1.25rem);
  }
}
@keyframes focus-in {
  from {
    transform: scale(1.045);
  }
}
@media (min-aspect-ratio: 5/3) {
  img {
    object-position: 50% 41%;
  }
}
@media (min-aspect-ratio: 2/1) {
  img {
    object-position: 50% 34%;
  }
}
@media (min-width: 48rem) {
  p {
    max-width: min(26em, 44vw);
  }
}
@media (max-aspect-ratio: 1/1), (max-width: 47.99rem) {
  .hero {
    align-items: flex-start;
    padding-block: max(15svh, 6.25rem) max(41svh, 16rem);
  }
  img {
    width: 100%;
    height: 123%;
    object-position: 46% top;
  }
  picture::after {
    background: linear-gradient(165deg, #151411b8, #15141192 44%, #15141105 73%);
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
