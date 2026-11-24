import type { MaybeComputedElementRef } from '@vueuse/core';

/**
 * Progressive-enhancement scroll reveal.
 * Renders visibly during SSR and for above-the-fold content; only animates elements
 * that sit below the fold on mount, never trapping content invisible if JS or IO lags.
 */
export const useReveal = (target: MaybeComputedElementRef) => {
  const revealed = ref(true);
  const reducedMotion = usePreferredReducedMotion();

  onMounted(() => {
    if (reducedMotion.value === 'reduce') return;
    const el = unrefElement(target);
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const rect = el.getBoundingClientRect();
    if (rect.top <= window.innerHeight * 0.92) return;

    revealed.value = false;
  });

  useIntersectionObserver(
    target,
    ([entry]) => {
      if (entry?.isIntersecting) {
        revealed.value = true;
      }
    },
    { rootMargin: '0px 0px -60px 0px', threshold: 0.05 },
  );

  return { revealed };
};
