<script setup lang="ts">
import type { Component } from 'vue';
import type { Props as ButtonProps } from './BaseButton.vue';

/**
 * A button that shows only an icon, so its name comes as a tooltip and is read
 * out. Everything BaseButton takes goes to the button, a class to what is
 * around it.
 */
interface Props extends /* @vue-ignore */ Omit<ButtonProps, 'icon' | 'chip'> {
  icon: Component;
  label: string;
  /** Read out instead of the label where the button also says how things are. */
  stateLabel?: string;
  placement?: 'top' | 'bottom' | 'left' | 'right';
  shortcut?: string[];
}

defineOptions({ inheritAttrs: false });

withDefaults(defineProps<Props>(), {
  stateLabel: undefined,
  placement: 'bottom',
  shortcut: undefined,
});
</script>

<template>
  <BaseTooltip
    :content="label"
    :placement="placement"
    :shortcut="shortcut"
    :class="$attrs.class"
  >
    <BaseButton
      v-bind="{ ...$attrs, class: undefined }"
      :icon="icon"
      :aria-label="stateLabel ?? label"
    />
  </BaseTooltip>
</template>
