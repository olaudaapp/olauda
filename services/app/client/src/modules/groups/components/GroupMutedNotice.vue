<script setup lang="ts">
import { computed, onScopeDispose, useTemplateRef, watchEffect } from 'vue';
import { useI18n } from 'vue-i18n';
import { useElementSize } from '@vueuse/core';
import { MicOff } from '@lucide/vue';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useIsSidebarViewport } from '@/common/composables/useViewport';
import { useHeaderNoticeHost } from '@/shell/composables/useHeaderNotice';

const { t } = useI18n();
const { findGroup } = useGroups();
const groupId = useGroupPageId();
const hasSidebar = useIsSidebarViewport();
const headerNotice = useHeaderNoticeHost();

// Stays for as long as the mute does: it is the only explanation for the
// actions missing from every page of the group.
const show = computed(() => findGroup(groupId)?.muted === true);

const measureRef = useTemplateRef('measureRef');
const { width: measuredWidth } = useElementSize(measureRef, undefined, {
  box: 'border-box',
});

watchEffect(() => {
  headerNotice.contentWidth.value =
    show.value && hasSidebar.value ? measuredWidth.value : 0;
});

onScopeDispose(() => {
  headerNotice.contentWidth.value = 0;
});

const inHeader = computed(
  () =>
    show.value &&
    hasSidebar.value &&
    headerNotice.fits.value &&
    headerNotice.target.value !== null,
);
</script>

<template>
  <span
    v-if="show && hasSidebar"
    ref="measureRef"
    aria-hidden="true"
    class="invisible pointer-events-none fixed left-0 top-0 -z-50 inline-flex items-center gap-2 text-sm whitespace-nowrap"
  >
    <MicOff :size="16" class="shrink-0" />
    <span>{{ t('groups.notices.muted') }}</span>
  </span>

  <Teleport v-if="inHeader" :to="headerNotice.target.value">
    <div
      class="flex items-center gap-2 text-sm text-on-ghost-muted whitespace-nowrap"
    >
      <MicOff :size="16" class="shrink-0" aria-hidden="true" />
      <span>{{ t('groups.notices.muted') }}</span>
    </div>
  </Teleport>
  <BaseNotice
    v-else
    :show="show"
    :icon="MicOff"
    :dismissible="false"
    centered
    class="mx-4 mt-4"
  >
    {{ t('groups.notices.muted') }}
  </BaseNotice>
</template>
