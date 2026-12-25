<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useMutationObserver, useTimeoutFn } from '@vueuse/core';
import { useRouter } from 'vue-router';
import { focusMainContent } from '@/shell/utils/mainContent';

/*
 * What a page load does for screen readers and the keyboard by itself, and a
 * change of route does not: the new page's title is read out, and focus that
 * went away with the page before starts over at the new one's content.
 */

/** Until a page has settled: its transition is over and its own title is set. */
const SETTLE_MS = 500;

const router = useRouter();
const announcement = ref('');
/** The title already read out, which the page load does for the first one. */
let knownTitle = '';
let focusMayBeLost = false;

const pageTitle = () => document.title.replace(/ \| Olauda$/, '');

const { start: settle } = useTimeoutFn(
  () => {
    if (focusMayBeLost && document.activeElement === document.body) {
      focusMainContent();
    }
    focusMayBeLost = false;

    const title = pageTitle();
    if (title === knownTitle) return;
    knownTitle = title;
    announcement.value = title;
  },
  SETTLE_MS,
  { immediate: false },
);

router.afterEach((to, from, failure) => {
  if (failure || to.path === from.path || from.matched.length === 0) return;
  focusMayBeLost = true;
  settle();
});

onMounted(() => {
  void router.isReady().then(() => {
    knownTitle = pageTitle();
  });
});

// A page that opens one thing, such as a task, sets its title once loaded.
useMutationObserver(
  () => document.querySelector('title'),
  () => {
    if (knownTitle) settle();
  },
  { childList: true, characterData: true, subtree: true },
);
</script>

<template>
  <p class="sr-only" aria-live="polite">{{ announcement }}</p>
</template>
