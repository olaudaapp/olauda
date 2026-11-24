<script setup lang="ts">
import type { Component } from 'vue';

const props = withDefaults(
  defineProps<{
    href?: string;
    to?: string | Record<string, unknown>;
    variant?: 'primary' | 'secondary' | 'ghost' | 'inverted' | 'inverted-ghost';
    size?: 'sm' | 'md' | 'lg';
    icon?: Component;
    target?: string;
    type?: 'button' | 'submit';
  }>(),
  {
    href: undefined,
    to: undefined,
    variant: 'primary',
    size: 'md',
    icon: undefined,
    target: undefined,
    type: 'button',
  },
);

const isExternal = computed(
  () =>
    typeof props.href === 'string' &&
    (props.href.startsWith('http') || props.href.startsWith('mailto:')),
);

const variantClass: Record<NonNullable<typeof props.variant>, string> = {
  primary: 'bg-action text-on-action hover:bg-action-hover shadow-input',
  secondary: 'bg-surface-subtle text-on-ghost border border-ghost-border hover:bg-surface-raised',
  ghost: 'text-on-ghost-muted hover:text-on-ghost hover:bg-ghost-hover',
  inverted: 'bg-white text-stage-ink hover:bg-white-highlight shadow-input',
  'inverted-ghost': 'text-on-ink border border-stage-ink-border hover:bg-stage-ink-raised',
};

const sizeClass: Record<NonNullable<typeof props.size>, string> = {
  sm: 'h-9 px-4 text-label gap-1.5',
  md: 'h-11 px-5 text-sm gap-2',
  lg: 'h-12 px-6 text-[0.9375rem] gap-2.5',
};

const classes = computed(() => [
  'relative inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full font-medium whitespace-nowrap transition-[background-color,color,border-color,transform] duration-(--duration-hover) ease-out active:scale-[0.98] touch-target',
  variantClass[props.variant],
  sizeClass[props.size],
]);
</script>

<template>
  <a
    v-if="isExternal"
    :href="href"
    :target="target"
    :rel="target === '_blank' ? 'noopener noreferrer' : undefined"
    :class="classes"
  >
    <component :is="icon" v-if="icon" :size="16" aria-hidden="true" />
    <slot />
  </a>
  <NuxtLink v-else-if="to || href" :to="to ?? href!" :class="classes">
    <component :is="icon" v-if="icon" :size="16" aria-hidden="true" />
    <slot />
  </NuxtLink>
  <button v-else :type="type" :class="classes">
    <component :is="icon" v-if="icon" :size="16" aria-hidden="true" />
    <slot />
  </button>
</template>
