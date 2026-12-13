<script setup lang="ts">
import { ArrowUpRight } from '@lucide/vue';
import { STORE_LISTINGS, storeOfDevice, type AppStore } from '~/utils/appStores';

const { t, locale } = useI18n();

/**
 * Apple and Google allow their badges only unchanged, so each keeps its own
 * artwork and aspect ratio (width and height only reserve the space) and all
 * are shown at the same height.
 */
const BADGE_ARTWORK: Record<AppStore, { format: 'svg' | 'png'; width: number; height: number }> = {
  'app-store': { format: 'svg', width: 120, height: 40 },
  'google-play': { format: 'png', width: 135, height: 40 },
};

// The server cannot tell the device, so every visitor first gets the same
// page, and a phone or tablet narrows it down after mounting.
const deviceStore = shallowRef<AppStore | null>(null);
onMounted(() => {
  deviceStore.value = storeOfDevice(navigator);
});

/** A device whose store is listed sees only that store's badge; any other sees them all. */
const badges = computed(() => {
  const deviceListing = STORE_LISTINGS.find(({ store }) => store === deviceStore.value);
  return deviceListing ? [deviceListing] : STORE_LISTINGS;
});
</script>

<template>
  <div class="flex flex-wrap items-center gap-3">
    <a
      v-for="{ store, url } in badges"
      :key="store"
      :href="url"
      class="inline-flex max-w-full items-center gap-1 rounded-lg text-sm font-medium hover:text-accent"
    >
      <img
        v-if="locale === 'en' || locale === 'de'"
        :src="`/images/badges/${store}-${locale}.${BADGE_ARTWORK[store].format}`"
        :alt="t(`stores.${store}.badge`)"
        :width="BADGE_ARTWORK[store].width"
        :height="BADGE_ARTWORK[store].height"
        loading="lazy"
        decoding="async"
        class="h-10 w-auto"
      />
      <template v-else>
        {{ t(`stores.${store}.badge`) }}
        <ArrowUpRight :size="16" class="shrink-0" aria-hidden="true" />
      </template>
    </a>
  </div>
</template>
