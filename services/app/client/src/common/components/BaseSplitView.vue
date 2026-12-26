<script setup lang="ts">
import {
  computed,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  ref,
  useTemplateRef,
  watch,
} from 'vue';
import { useSplitDetailScroll } from '@/common/composables/useSplitDetailScroll';
import { provideSplitViewList } from '@/common/composables/useSplitViewList';

const props = defineProps<{
  /** A change starts the new detail at the top without moving the list. */
  detailKey?: string;
  /**
   * The list is still loading what the detail will show: its half is held, so
   * the list does not move once the detail arrives.
   */
  pendingDetail?: boolean;
  /**
   * The pane that takes half the screen at most and never more than
   * `max-w-160`; the other one takes all the rest. With the list beside the
   * screen's start edge and the detail beside its end, both stay glued there.
   * On an iPhone Duo they meet on the hinge instead (nativeScreenShape.ts).
   */
  narrowPane: 'list' | 'detail';
  /** The detail can hide the list to take the whole width (see BaseDetailHeader). */
  expandable?: boolean;
}>();

const hasDetail = computed(() => !!props.detailKey || props.pendingDetail);

const pane = useTemplateRef('pane');
const { isDetailScrolled } = useSplitDetailScroll();

function updateDetailScrolled() {
  isDetailScrolled.value = (pane.value?.scrollTop ?? 0) > 0;
}

// A new detail starts at the top.
watch(() => props.detailKey, updateDetailScrolled, { flush: 'post' });
onActivated(updateDetailScrolled);
onDeactivated(() => (isDetailScrolled.value = false));
onBeforeUnmount(() => (isDetailScrolled.value = false));

const isListHidden = ref(false);
// Stays false while the list slides away, so the detail keeps its edge till then.
const isListGone = ref(false);
// Without a detail, nothing could bring the list back.
watch(
  () => props.detailKey,
  (key) => {
    if (!key) isListHidden.value = false;
  },
);
if (props.expandable) {
  provideSplitViewList({
    isHidden: isListHidden,
    toggle: () => (isListHidden.value = !isListHidden.value),
  });
}
</script>

<template>
  <!-- An expandable view is a container, so the list can keep the width it
       has beside the detail while it slides away or back. -->
  <div class="flex w-full flex-1" :class="{ '@container': expandable }">
    <!-- The list keeps the window scroll used by the schedule's day and month
         views. Hidden rather than removed, so it comes back as it was. Its
         content keeps its width and the right edge while the column narrows,
         so it slides out instead of squeezing. -->
    <Transition
      enter-from-class="w-0! max-w-0!"
      leave-to-class="w-0! max-w-0!"
      enter-active-class="transition-[width,max-width] duration-(--duration-split-list) ease-(--ease-split-list) motion-reduce:transition-none"
      leave-active-class="transition-[width,max-width] duration-(--duration-split-list) ease-(--ease-split-list) motion-reduce:transition-none"
      @before-enter="isListGone = false"
      @after-leave="isListGone = true"
    >
      <div
        v-show="!isListHidden"
        class="flex min-w-0 flex-col overflow-x-clip"
        :class="
          narrowPane === 'list' && hasDetail
            ? 'w-(--split-list-width,50%) max-w-160 flex-none items-end'
            : 'flex-1'
        "
      >
        <div
          class="flex flex-1 flex-col"
          :class="{
            'w-[min(var(--split-list-width,50cqw),--spacing(160))]':
              expandable && narrowPane === 'list' && hasDetail,
            'pr-(--split-clearance)': hasDetail,
          }"
        >
          <slot />
        </div>
      </div>
    </Transition>
    <!-- Runs from the screen's top to its bottom like the list, so content
         scrolls on under the header and the tab bar instead of ending at
         their edges. The negative margins keep the row as tall as before. -->
    <div
      v-if="hasDetail"
      ref="pane"
      :key="detailKey"
      class="sticky top-0 -mt-(--header-height) -mb-(--tab-bar-height) flex h-dvh min-w-0 scroll-pt-(--header-height) scroll-pb-(--tab-bar-height) flex-col self-start overflow-x-hidden overflow-y-auto overscroll-contain border-ghost-border scrollbar-gutter-stable xl:px-3"
      :class="[
        narrowPane === 'detail' && !isListHidden
          ? 'w-(--split-detail-width,50%) max-w-160 flex-none'
          : 'flex-1',
        { 'border-l': !isListGone },
      ]"
      @scroll.passive="updateDetailScrolled"
    >
      <div
        class="flex flex-1 flex-col pt-(--header-height) pb-(--tab-bar-height)"
        :class="{ 'pl-(--split-clearance)': !isListHidden }"
      >
        <slot v-if="detailKey" name="detail" />
      </div>
    </div>
  </div>
</template>
