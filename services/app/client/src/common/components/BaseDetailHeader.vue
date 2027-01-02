<script setup lang="ts">
import { computed, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useElementSize, useWindowScroll } from '@vueuse/core';
import { useBackButton } from '@/common/composables/useBackButton';
import { useSplitDetailScroll } from '@/common/composables/useSplitDetailScroll';
import { useSplitViewList } from '@/common/composables/useSplitViewList';
import { ChevronLeftIcon, SidebarIcon } from '@/common/icons';

const props = defineProps<{ embedded?: boolean; hideBack?: boolean }>();

defineEmits<{
  back: [];
}>();

defineSlots<{
  actions?(): unknown;
}>();

const { t } = useI18n();
useBackButton(() => !props.hideBack);
const { y: scrollY } = useWindowScroll();
const { isDetailScrolled } = useSplitDetailScroll();
// Embedded in a split view's detail pane, which scrolls on its own.
const isScrolled = computed(() =>
  props.embedded ? isDetailScrolled.value : scrollY.value > 0,
);

const root = useTemplateRef('root');
const { width } = useElementSize(root);
const splitViewList = props.embedded ? useSplitViewList() : null;
/**
 * Whether hiding the list would widen the detail. The page caps its content
 * in the element around this header, so the detail grows only while that
 * element is narrower than its cap.
 */
const isNarrowerThanCap = computed(() => {
  const capped = root.value?.parentElement;
  if (!capped || !width.value) return false;
  const cap = parseFloat(getComputedStyle(capped).maxWidth);
  return Number.isNaN(cap) || width.value < cap;
});
const showsListToggle = computed(
  () =>
    !!splitViewList &&
    (splitViewList.isHidden.value || isNarrowerThanCap.value),
);
const listToggleLabel = computed(() =>
  splitViewList?.isHidden.value
    ? t('common.actions.show_list')
    : t('common.actions.hide_list'),
);
</script>

<template>
  <!-- Sticks right under AppHeader and extends the header's scroll fade down
       past the glass buttons so scrolled content blurs out behind them while
       the buttons stay crisp. Under a see-through header the fade starts at
       the screen's top edge, beneath the header's own, so the two read as
       one: starting at the header's bottom edge, its fully tinted top drew a
       second band there. Under an opaque header it starts at its edge. Only
       shown once scrolled, sparing the backdrop filters when there is nothing
       underneath. Only the buttons take pointer events, leaving the gap
       between them interactive for scrolled content. -->
  <!-- A button tall even while it has none, as in a split view while the
       detail loads, so what follows stays put once they arrive. -->
  <div
    ref="root"
    class="pointer-events-none sticky top-(--header-height) z-docked mb-3 flex min-h-11 items-center justify-between gap-2 pt-1"
  >
    <BaseScrollFade
      v-show="isScrolled"
      class="inset-x-[calc(50%-50vw)] -top-(--header-fade-overlap) -bottom-4"
    />

    <BaseTooltip
      v-if="!hideBack"
      :content="t('common.actions.back')"
      placement="bottom"
      class="pointer-events-auto"
    >
      <BaseButton
        variant="glass"
        :aria-label="t('common.actions.back')"
        :icon="ChevronLeftIcon"
        @click="$emit('back')"
      />
    </BaseTooltip>
    <BaseTooltip
      v-else-if="showsListToggle"
      :content="listToggleLabel"
      placement="bottom"
      class="pointer-events-auto"
    >
      <BaseButton
        variant="glass"
        :aria-label="listToggleLabel"
        :icon="SidebarIcon"
        @click="splitViewList?.toggle()"
      />
    </BaseTooltip>

    <BaseRow
      v-if="$slots.actions"
      class="pointer-events-auto ml-auto flex-nowrap!"
    >
      <slot name="actions"></slot>
    </BaseRow>
  </div>
</template>
