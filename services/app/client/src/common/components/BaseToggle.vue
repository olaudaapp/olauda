<script setup lang="ts">
import { computed } from 'vue';
import { clientPlatform } from '@/api/platform';
import { haptic } from '@/common/utils/haptics';

/**
 * The iOS app shows the system's own switch, which WebKit draws for a
 * checkbox with the `switch` attribute (iOS 17.4 and later), animates and
 * gives its haptic itself. Older versions and every other platform keep the
 * app's own.
 */
const systemSwitch =
  clientPlatform === 'ios' && 'switch' in HTMLInputElement.prototype;

/**
 * WebKit draws iOS 26's switch in a 71 × 31 box by default, larger than
 * UIKit's 64 × 28 (WebKit's own `idealSwitchSize`), so it gets UIKit's size.
 * The switch of earlier versions already has UIKit's size, 51 × 31. The
 * user agent names no version past 18, so the default box tells them apart.
 */
const LIQUID_GLASS_SWITCH_MIN_WIDTH = 60;
let systemSwitchSize: string | undefined;

function systemSwitchSizeClass(): string {
  if (systemSwitchSize !== undefined) return systemSwitchSize;
  const probe = document.createElement('input');
  probe.type = 'checkbox';
  probe.setAttribute('switch', '');
  probe.style.position = 'absolute';
  probe.style.visibility = 'hidden';
  document.body.append(probe);
  const liquidGlass =
    probe.getBoundingClientRect().width > LIQUID_GLASS_SWITCH_MIN_WIDTH;
  probe.remove();
  systemSwitchSize = liquidGlass ? 'w-[64px] h-[28px]' : '';
  return systemSwitchSize;
}

const model = defineModel<boolean>({ default: false });

const props = withDefaults(
  defineProps<{
    id?: string;
    disabled?: boolean;
    /**
     * Visual only, for rows that are themselves the switch: buttons can't
     * nest, and the row's `group` drives the hover and press states.
     */
    decorative?: boolean;
  }>(),
  {
    id: undefined,
    disabled: false,
    decorative: false,
  },
);

const toggle = () => {
  if (!props.disabled) {
    model.value = !model.value;
    haptic(model.value ? 'toggleOn' : 'toggleOff');
  }
};

const buttonClasses = computed(() => {
  return [
    props.decorative ? '' : 'group',
    'relative inline-flex h-6 w-14 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 ease-in-out disabled:cursor-not-allowed disabled:opacity-50 touch-target after:min-h-12 after:min-w-12',
    model.value ? 'bg-accent' : 'bg-ghost',
  ];
});

const dotWrapperClasses = computed(() => {
  return [
    'pointer-events-none relative inline-block h-5 w-8 transform transition-transform duration-150 ease-in-out',
    model.value ? 'translate-x-5' : 'translate-x-0',
  ];
});

const hoverClasses = computed(() => {
  return 'absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-8 w-11 rounded-full bg-[oklch(0.8_0_0/40%)] opacity-0 scale-70 group-hover:opacity-100 group-hover:scale-100 group-disabled:opacity-0 transition duration-150 ease-in-out';
});

const dotClasses = computed(() => {
  return 'absolute inset-0 bg-white transform rounded-full ring-0 transition-transform scale-100 group-active:scale-80 duration-200 ease-in-out';
});
</script>

<template>
  <div class="inline-flex items-center gap-3">
    <!-- A row that is itself the switch keeps the clicks and tells assistive
         technology the state; this one only shows it. -->
    <input
      v-if="systemSwitch"
      :id="decorative ? undefined : id"
      v-bind="{ switch: '' }"
      type="checkbox"
      :checked="model"
      :disabled="disabled"
      :tabindex="decorative ? -1 : undefined"
      :aria-hidden="decorative ? 'true' : undefined"
      class="scheme-light [.dark_&]:scheme-dark"
      :class="[
        systemSwitchSizeClass(),
        decorative ? 'pointer-events-none' : 'cursor-pointer',
      ]"
      @change="model = ($event.target as HTMLInputElement).checked"
    />

    <span v-else-if="decorative" aria-hidden="true" :class="buttonClasses">
      <span :class="dotWrapperClasses">
        <span :class="hoverClasses"></span>
        <span :class="dotClasses"></span>
      </span>
    </span>

    <button
      v-else
      :id="id"
      type="button"
      role="switch"
      :aria-checked="model"
      :disabled="disabled"
      :class="buttonClasses"
      @click="toggle"
    >
      <span aria-hidden="true" :class="dotWrapperClasses">
        <span :class="hoverClasses"></span>
        <span :class="dotClasses"></span>
      </span>
    </button>
  </div>
</template>
