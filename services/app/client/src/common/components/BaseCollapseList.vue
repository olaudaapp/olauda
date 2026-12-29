<script setup lang="ts">
import { collapseHeight } from '@/common/utils/collapse';

const props = withDefaults(
  defineProps<{
    /** Off while the list changes as a whole, as between two tabs. */
    animated?: boolean;
    tag?: string;
  }>(),
  { animated: true, tag: undefined },
);

// Stays in the flow while it folds away, so the rows below follow it up.
function collapse(el: Element, done: () => void) {
  if (!props.animated) done();
  else collapseHeight(el as HTMLElement, done);
}
</script>

<!-- Rows that leave one by one, such as a task ticked off. The slot's own
     elements need keys. The styles are in style.css. -->
<template>
  <TransitionGroup
    :css="animated"
    name="collapse-list"
    :tag="tag"
    @leave="collapse"
  >
    <slot></slot>
  </TransitionGroup>
</template>
