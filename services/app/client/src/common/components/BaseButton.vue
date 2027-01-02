<script setup lang="ts">
import type { Component } from 'vue';
import { computed, ref } from 'vue';
import { clientPlatform } from '@/api/platform';
import { CloseIcon } from '@/common/icons';
import { sfSymbolOf } from '@/common/utils/nativeMenu';

export interface Props {
  type?: 'button' | 'submit' | 'reset';
  variant?: 'action' | 'ghost' | 'danger' | 'success' | 'input' | 'glass';
  full?: boolean;
  form?: boolean;
  icon?: Component;
  iconPlacement?: 'leading' | 'trailing';
  iconClasses?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  chip?: boolean;
  loading?: boolean;
  disabled?: boolean;
  surface?: boolean;
  highlighted?: boolean;
  /** Set for a choice that is on or off: a filled button or a grey one. */
  pressed?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  type: 'button',
  variant: 'ghost',
  full: false,
  form: false,
  icon: undefined,
  iconPlacement: 'leading',
  iconClasses: '',
  size: 'md',
  chip: false,
  loading: false,
  disabled: false,
  surface: false,
  highlighted: false,
  // Not `false`, which would make every button a toggle that is off.
  pressed: undefined,
});

const variant = computed(() =>
  props.pressed === undefined
    ? props.variant
    : props.pressed
      ? 'action'
      : 'ghost',
);
const hasSurface = computed(() => props.surface || props.pressed === false);

const buttonEl = ref<HTMLButtonElement | null>(null);

/** Marks what it shows for the iOS app's system controls that stand in for it. */
const sfSymbol = computed(() => sfSymbolOf(props.icon));

// On iOS a symbol takes half of its round button. Lucide's drawings are smaller
// in their box, so in the smallest button they need more of it.
const XS_ICON_SIZE = clientPlatform === 'ios' ? 12 : 16;

const iconSize = computed(
  () => ({ xs: XS_ICON_SIZE, sm: 18, md: 20, lg: 24, xl: 24 })[props.size],
);

/** Filled at rest, so a floating bar's backing goes behind it (solid-buttons-on-canvas). */
const isSolid = computed(
  () =>
    variant.value !== 'glass' &&
    (variant.value !== 'ghost' || hasSurface.value),
);

const classes = computed(() => {
  const variantClasses: Record<NonNullable<Props['variant']>, string> = {
    ghost: hasSurface.value
      ? 'bg-(--button-backing) bg-linear-to-r from-ghost-hover to-ghost-hover hover-overlay disabled:before:hidden text-on-ghost'
      : 'bg-transparent text-on-ghost enabled:hover:bg-ghost-hover enabled:active:bg-ghost-hover press:bg-ghost-press',
    input: [
      'field-surface rounded-lg! px-3! py-2! w-full text-on-ghost',
      // Reaches under the border too, which has no color of its own at rest.
      'hover-overlay before:-inset-px disabled:before:hidden',
    ].join(' '),
    action: [
      'bg-action text-on-action',
      // Forced colors drop the fill, which often marks the chosen option.
      'forced-colors:bg-[ButtonText] forced-colors:text-[ButtonFace] forced-colors:forced-color-adjust-none',
      'enabled:hover:bg-action-hover enabled:active:bg-action-hover press:bg-action-press',
    ].join(' '),
    danger: [
      'bg-danger text-on-danger',
      'enabled:hover:bg-danger-highlight enabled:active:bg-danger-highlight press:bg-danger-shade',
    ].join(' '),
    success: [
      'bg-success text-on-success',
      'enabled:hover:bg-success-shade enabled:active:bg-success-shade',
    ].join(' '),
    glass: [
      'bg-transparent hover-overlay disabled:before:hidden',
      props.highlighted ? 'text-on-action' : 'text-on-ghost',
    ].join(' '),
  };

  return variantClasses[variant.value];
});

defineExpose({
  focus: () => buttonEl.value?.focus(),
  blur: () => buttonEl.value?.blur(),
});
</script>

<template>
  <button
    ref="buttonEl"
    :type="type"
    :disabled="disabled || loading"
    :class="[
      classes,
      full
        ? 'w-full justify-center font-semibold'
        : [
            variant === 'input' ? 'font-normal' : 'font-medium shrink-0',
            form ? 'max-md:w-full max-md:justify-center md:w-fit' : 'w-fit',
          ],
      size === 'xs'
        ? ['min-h-6 min-w-6 py-1', $slots.default ? 'px-2.5' : 'px-1']
        : size === 'sm'
          ? ['min-h-8 min-w-8 py-1.5', $slots.default ? 'px-3' : 'px-1.5']
          : [
              {
                md: 'min-h-10 min-w-10',
                lg: 'min-h-12 min-w-12',
                xl: 'min-h-15 min-w-15',
              }[size],
              !chip && icon && $slots.default
                ? iconPlacement === 'leading'
                  ? 'pl-3 pr-5 py-2'
                  : 'pl-5 pr-3 py-2'
                : chip
                  ? 'px-2.5 py-2'
                  : icon
                    ? 'px-2 py-2'
                    : 'px-5 py-2',
            ],
      variant === 'input' || size === 'lg' || size === 'xl'
        ? 'text-base/5'
        : 'text-sm/4',
      loading
        ? 'cursor-default'
        : [
            'disabled:cursor-not-allowed',
            isSolid
              ? 'disabled:opacity-(--button-disabled-opacity,50%)'
              : 'disabled:opacity-50',
          ],
    ]"
    class="relative inline-flex items-center justify-center gap-2 rounded-full select-none whitespace-nowrap transition-hover touch-target"
    :aria-busy="loading"
    :aria-disabled="disabled"
    :aria-pressed="pressed"
    :data-sf-symbol="sfSymbol"
    :data-highlighted="highlighted || undefined"
  >
    <BaseGlass v-if="variant === 'glass'" class="-z-2" />
    <Transition
      enter-active-class="transition-[scale,opacity] duration-500 ease-spring"
      leave-active-class="transition-[scale,opacity] duration-200 ease-out"
      enter-from-class="scale-50 opacity-0"
      leave-to-class="scale-50 opacity-0"
    >
      <span
        v-if="variant === 'glass' && highlighted"
        class="pointer-events-none absolute inset-1 -z-1 rounded-full bg-action"
        aria-hidden="true"
      ></span>
    </Transition>
    <!-- Hidden rather than gone while loading, so the button keeps its size. It
         does not fade then either: it is at work, not out of reach. -->
    <span class="contents" :class="{ invisible: loading }">
      <component
        :is="icon"
        v-if="icon && (chip || iconPlacement === 'leading')"
        :size="iconSize"
        :class="iconClasses"
      />
      <slot></slot>
      <CloseIcon v-if="chip" :size="iconSize" />
      <component
        :is="icon"
        v-else-if="icon && iconPlacement === 'trailing'"
        :size="iconSize"
        :class="iconClasses"
      />
    </span>
    <span v-if="loading" class="absolute inset-0 grid place-items-center">
      <BaseSpinner
        :on="variant === 'glass' ? 'ghost' : variant"
        :size="`${iconSize}`"
      />
    </span>
    <!-- Fades a disabled button towards the backing where its own opacity would
         let the content behind it through. Shows nothing without a backing. -->
    <span
      v-if="isSolid && disabled && !loading"
      class="pointer-events-none absolute inset-0 rounded-[inherit] bg-(--button-backing) opacity-50"
      aria-hidden="true"
    ></span>
  </button>
</template>
