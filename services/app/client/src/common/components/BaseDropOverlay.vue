<script setup lang="ts">
import { FilesIcon } from '@/common/icons';

defineProps<{
  /** Whether files are being dragged over what this covers. */
  active: boolean;
  /**
   * Says what dropping does, for a page. A dialog or a card only glows, with
   * its layer and corners as a class.
   */
  label?: string;
}>();
</script>

<!-- Fills its positioned parent. An inset shadow on that itself would paint
     beneath its content. -->
<template>
  <Transition
    enter-active-class="transition-[opacity,inset] duration-focus ease-focus"
    leave-active-class="transition-[opacity,inset] duration-focus ease-focus"
    enter-from-class="inset-0! opacity-0"
    leave-to-class="inset-0! opacity-0"
  >
    <!-- On a page it grows in from the view's edges to keep clear of them. -->
    <div
      v-if="active"
      aria-hidden="true"
      class="pointer-events-none absolute flex flex-col items-center justify-end inset-shadow-drop-target"
      :class="
        label
          ? 'inset-1 z-docked rounded-xl outline-2 -outline-offset-2 outline-accent'
          : 'inset-0'
      "
    >
      <!-- Kept in sight while the page runs on below the screen. -->
      <div
        v-if="label"
        class="sticky bottom-[calc(var(--tab-bar-height)+--spacing(8))] mb-8 flex items-center gap-2 rounded-full bg-action px-4 py-2 font-semibold text-on-action shadow-input"
      >
        <FilesIcon :size="18" />
        {{ label }}
      </div>
    </div>
  </Transition>
</template>
