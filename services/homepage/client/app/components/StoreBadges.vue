<script setup lang="ts">
import { ArrowUpRight } from '@lucide/vue';
import { STORE_LISTINGS, storeOfDevice, type AppStore } from '~/utils/appStores';

const { t } = useI18n();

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
  <div class="flex flex-col items-start gap-3">
    <a
      v-for="{ store, url } in badges"
      :key="store"
      :href="url"
      class="inline-flex max-w-full items-center gap-1.5 rounded-full border border-ghost-border px-4 py-2.5 text-sm font-medium transition-colors hover:bg-ghost-hover"
    >
      {{ t(`stores.${store}.badge`) }}
      <ArrowUpRight :size="16" class="shrink-0" aria-hidden="true" />
    </a>
  </div>
</template>
