import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
  type Ref,
  type WatchSource,
} from 'vue';

const FADE_PX = 32;

/**
 * Fades out the top and bottom of `scroller` where more content lies beyond
 * them. `fadeMask` is a CSS `mask-image` value; `onScroll` goes on the
 * scroller's scroll event. Size changes of the scroller and its children are
 * followed on their own; `relayout` changes when the content is laid out anew.
 */
export function useScrollFade(
  scroller: Readonly<Ref<HTMLElement | null>>,
  relayout: WatchSource,
) {
  const fadeStart = ref(false);
  const fadeEnd = ref(false);

  function measure() {
    const el = scroller.value;
    fadeStart.value = !!el && el.scrollTop > 1;
    fadeEnd.value =
      !!el && el.scrollHeight - el.scrollTop - el.clientHeight > 1;
  }

  // One measurement per frame, however often the scroller reports.
  let measuring = false;
  function onScroll() {
    if (measuring) return;
    measuring = true;
    requestAnimationFrame(() => {
      measuring = false;
      measure();
    });
  }

  let observer: ResizeObserver | null = null;
  function observe() {
    observer?.disconnect();
    observer = null;
    measure();
    const el = scroller.value;
    if (!el) return;
    observer = new ResizeObserver(measure);
    observer.observe(el);
    for (const child of el.children) observer.observe(child);
  }

  watch(scroller, observe);
  watch(relayout, () => nextTick(observe));
  onMounted(observe);
  onBeforeUnmount(() => observer?.disconnect());

  const fadeMask = computed(() => {
    if (fadeStart.value && fadeEnd.value) {
      return `linear-gradient(to bottom, transparent 0px, black ${FADE_PX}px, black calc(100% - ${FADE_PX}px), transparent 100%)`;
    }
    if (fadeStart.value) {
      return `linear-gradient(to bottom, transparent 0px, black ${FADE_PX}px)`;
    }
    if (fadeEnd.value) {
      return `linear-gradient(to top, transparent 0px, black ${FADE_PX}px)`;
    }
    return 'none';
  });

  return { fadeMask, fadeStart, onScroll };
}
