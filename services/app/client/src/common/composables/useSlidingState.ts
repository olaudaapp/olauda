import { readonly, ref, type Ref } from 'vue';

/**
 * Whether a page is sliding, kept from its transition's hooks: the entering and
 * the leaving one end apart, so it holds until both have.
 */
export function useSlidingState(animates: Readonly<Ref<boolean>>) {
  const slidingEls = new Set<Element>();
  const isSliding = ref(false);

  function startSlide(el: Element) {
    if (!animates.value) return;
    slidingEls.add(el);
    isSliding.value = true;
  }

  function endSlide(el: Element) {
    slidingEls.delete(el);
    if (slidingEls.size === 0) isSliding.value = false;
  }

  return { isSliding: readonly(isSliding), startSlide, endSlide };
}
