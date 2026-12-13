<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useWindowScroll } from '@vueuse/core';
import { ChevronLeft } from '@lucide/vue';

defineProps<{ embedded?: boolean; hideBack?: boolean }>();

defineEmits<{
  back: [];
}>();

defineSlots<{
  actions?(): unknown;
}>();

const { t } = useI18n();
const { y: scrollY } = useWindowScroll();
const isScrolled = computed(() => scrollY.value > 0);
</script>

<template>
  <!-- Sticks right under AppHeader and extends the header's scroll fade down
       past the glass buttons so scrolled content blurs out behind them while
       the buttons stay crisp. Only shown once scrolled, sparing the backdrop
       filters when there is nothing underneath. Only the buttons take pointer
       events, leaving the gap between them interactive for scrolled content. -->
  <div
    :class="embedded ? 'top-0 bg-canvas' : 'top-(--header-height)'"
    class="pointer-events-none sticky z-(--z-docked) mb-3 flex items-center justify-between gap-2 pt-1"
  >
    <BaseScrollFade
      v-if="!embedded"
      v-show="isScrolled"
      class="inset-x-[calc(50%-50vw)] top-0 -bottom-4"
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
        :icon="ChevronLeft"
        @click="$emit('back')"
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
