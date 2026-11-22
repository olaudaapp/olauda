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

export type ScrollFadeAxis = 'vertical' | 'horizontal';

const FADE_PX = 32;

interface ScrollFadeOptions {
  axis?: ScrollFadeAxis;
  /** Changes that lay the content out anew, such as another view or more rows. */
  relayout?: WatchSource[];
}

/**
 * Fades out the edges of `scroller` where more content lies beyond them.
 * `fadeMask` is a CSS `mask-image` value; `onScroll` goes on the scroller's
 * scroll event. Size changes of the scroller and its children are followed
 * on their own.
 */
export function useScrollFade(
  scroller: Readonly<Ref<HTMLElement | null>>,
  { axis = 'vertical', relayout = [] }: ScrollFadeOptions = {},
) {
  const fadeStart = ref(false);
  const fadeEnd = ref(false);

  function measure() {
    const el = scroller.value;
    if (!el) {
      fadeStart.value = false;
      fadeEnd.value = false;
      return;
    }
    if (axis === 'vertical') {
      fadeStart.value = el.scrollTop > 1;
      fadeEnd.value = el.scrollHeight - el.scrollTop - el.clientHeight > 1;
    } else {
      fadeStart.value = el.scrollLeft > 1;
      fadeEnd.value = el.scrollWidth - el.scrollLeft - el.clientWidth > 1;
    }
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
  if (relayout.length > 0) watch(relayout, () => nextTick(observe));
  onMounted(observe);
  onBeforeUnmount(() => observer?.disconnect());

  const fadeMask = computed(() => {
    const [toEnd, toStart] =
      axis === 'vertical' ? ['to bottom', 'to top'] : ['to right', 'to left'];
    if (fadeStart.value && fadeEnd.value) {
      return `linear-gradient(${toEnd}, transparent 0px, black ${FADE_PX}px, black calc(100% - ${FADE_PX}px), transparent 100%)`;
    }
    if (fadeStart.value) {
      return `linear-gradient(${toEnd}, transparent 0px, black ${FADE_PX}px)`;
    }
    if (fadeEnd.value) {
      return `linear-gradient(${toStart}, transparent 0px, black ${FADE_PX}px)`;
    }
    return 'none';
  });

  return { fadeMask, fadeStart, fadeEnd, onScroll };
}
