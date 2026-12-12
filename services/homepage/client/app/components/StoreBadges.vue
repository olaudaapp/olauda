<script setup lang="ts">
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

const deviceListing = computed(() =>
  STORE_LISTINGS.find(({ store }) => store === deviceStore.value),
);
/** On a device whose store is listed only that store gets a badge; the others stay as plain links. */
const badges = computed(() => (deviceListing.value ? [deviceListing.value] : STORE_LISTINGS));
const textLinks = computed(() =>
  deviceListing.value ? STORE_LISTINGS.filter((listing) => listing !== deviceListing.value) : [],
);
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-5 gap-y-3">
    <a
      v-for="{ store, url } in badges"
      :key="store"
      :href="url"
      class="inline-flex shrink-0 rounded-lg"
    >
      <img
        :src="`/images/badges/${store}-${locale}.${BADGE_ARTWORK[store].format}`"
        :alt="t(`stores.${store}.badge`)"
        :width="BADGE_ARTWORK[store].width"
        :height="BADGE_ARTWORK[store].height"
        loading="lazy"
        decoding="async"
        class="h-10 w-auto"
      />
    </a>
    <a v-for="{ store, url } in textLinks" :key="store" :href="url" class="link text-label">
      {{ t(`stores.${store}.also`) }}
    </a>
  </div>
</template>
