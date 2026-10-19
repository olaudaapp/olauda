<script setup lang="ts">
import type { Component } from 'vue';
import { computed, ref } from 'vue';
import { X } from '@lucide/vue';

export interface Props {
  type?: 'button' | 'submit' | 'reset';
  variant?: 'action' | 'ghost' | 'danger' | 'success' | 'input' | 'glass';
  on?: 'ghost' | 'action' | 'danger';
  full?: boolean;
  form?: boolean;
  formId?: string;
  icon?: Component;
  iconPlacement?: 'leading' | 'trailing';
  iconClasses?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  chip?: boolean;
  loading?: boolean;
  disabled?: boolean;
  surface?: boolean;
  /**
   * Insets an action-coloured pill into a glass button, for one whose
   * setting is on.
   */
  highlighted?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  type: 'button',
  variant: 'ghost',
  on: 'ghost',
  full: false,
  form: false,
  formId: undefined,
  icon: undefined,
  iconPlacement: 'leading',
  iconClasses: '',
  size: 'md',
  chip: false,
  loading: false,
  disabled: false,
  surface: false,
  highlighted: false,
});

const buttonEl = ref<HTMLButtonElement | null>(null);

const iconSize = computed(
  () => ({ xs: 16, sm: 18, md: 20, lg: 24, xl: 24 })[props.size],
);

const classes = computed(() => {
  const onClasses: Record<NonNullable<Props['on']>, string> = {
    ghost: props.surface
      ? 'bg-ghost-hover hover-overlay text-on-ghost'
      : 'bg-transparent text-on-ghost hover:bg-ghost-hover active:bg-ghost-hover',
    action:
      'bg-transparent text-on-action hover:bg-action-hover active:bg-action-hover',
    danger:
      'bg-transparent text-on-danger hover:bg-danger-highlight active:bg-danger-highlight',
  };

  const variantClasses: Record<NonNullable<Props['variant']>, string> = {
    ghost: onClasses[props.on],
    input: [
      'bg-surface text-on-ghost border border-ghost-border',
      'shadow-input rounded-lg! px-3! py-2! w-full',
      'hover:bg-surface-highlight active:bg-surface-highlight',
    ].join(' '),
    action: [
      'bg-action text-on-action',
      'hover:bg-action-hover active:bg-action-hover',
    ].join(' '),
    danger: [
      'bg-danger text-on-danger',
      'hover:bg-danger-highlight active:bg-danger-highlight',
    ].join(' '),
    success: [
      'bg-success text-on-success',
      'hover:bg-success-hover active:bg-success-hover',
    ].join(' '),
    // The hover tint is a layer of its own, between the glass and the contents.
    glass: [
      'bg-transparent hover-overlay',
      props.highlighted ? 'text-on-action' : 'text-on-ghost',
    ].join(' '),
  };

  return variantClasses[props.variant ?? 'ghost'];
});

defineExpose({
  focus: () => buttonEl.value?.focus(),
  blur: () => buttonEl.value?.blur(),
});
</script>

<template>
  <button
    ref="buttonEl"
    v-wave="!(disabled || loading)"
    :type="type"
    :form="formId"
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
              !chip && !loading && icon && $slots.default
                ? iconPlacement === 'leading'
                  ? 'pl-3 pr-5 py-2'
                  : 'pl-5 pr-3 py-2'
                : chip
                  ? 'px-2.5 py-2'
                  : loading || icon
                    ? 'px-2 py-2'
                    : 'px-5 py-2',
            ],
      size === 'lg' || size === 'xl' ? 'text-base/5' : 'text-sm/4',
    ]"
    class="relative inline-flex items-center justify-center gap-2 rounded-full cursor-pointer select-none whitespace-nowrap transition-hover disabled:opacity-50 disabled:cursor-not-allowed touch-target after:min-w-12 after:min-h-12"
    :aria-busy="loading"
    :aria-disabled="disabled"
  >
    <BaseGlass v-if="variant === 'glass'" class="-z-2" />
    <Transition
      enter-active-class="transition-[scale,opacity] duration-500 ease-(--ease-spring)"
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
    <BaseSpinner
      v-if="loading"
      :on="variant === 'glass' ? 'ghost' : variant"
      :size="`${iconSize}`"
    />
    <template v-else-if="!chip">
      <component
        :is="icon"
        v-if="icon && iconPlacement === 'leading'"
        :size="iconSize"
        :class="iconClasses"
      />
      <slot></slot>
      <component
        :is="icon"
        v-if="icon && iconPlacement === 'trailing'"
        :size="iconSize"
        :class="iconClasses"
      />
    </template>

    <template v-else>
      <component :is="icon" v-if="icon" :size="iconSize" :class="iconClasses" />
      <slot></slot>
      <X :size="iconSize" />
    </template>
  </button>
</template>
