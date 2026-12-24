import { computed, watch, type Ref } from 'vue';
import { StorageSerializers, useLocalStorage } from '@vueuse/core';
import { storeToRefs } from 'pinia';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { continueVisit, type HomeVisit } from '@/modules/home/utils/visits';

// Only on this device: a greeting is not worth saving to the account.
const STORAGE_KEY = 'olauda:home-visit';

/** When the member had home open before, kept up to date while it is. */
export function useHomeVisit(now: Readonly<Ref<Date>>) {
  const { user } = storeToRefs(useUserStore());
  const stored = useLocalStorage<HomeVisit | null>(STORAGE_KEY, null, {
    serializer: StorageSerializers.object,
  });

  watch(
    [now, () => user.value?.id],
    ([seenAt, userId]) => {
      if (userId) stored.value = continueVisit(stored.value, userId, seenAt);
    },
    { immediate: true },
  );

  const visitId = computed(() => stored.value?.startedAt ?? null);
  const lastVisit = computed(() => {
    const seenAt = stored.value?.previousSeenAt;
    return seenAt ? new Date(seenAt) : null;
  });

  return { visitId, lastVisit };
}
