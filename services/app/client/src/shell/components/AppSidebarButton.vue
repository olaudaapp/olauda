<script setup lang="ts">
import type { Component } from 'vue';
import { RouterLink, type RouteLocationRaw } from 'vue-router';

defineOptions({
  inheritAttrs: false,
});

withDefaults(
  defineProps<{
    icon?: Component;
    label?: string;
    shortcut?: string[];
    page?: boolean;
    /** Makes it a link to that page, which can open in a new tab. */
    to?: RouteLocationRaw;
    expanded?: boolean;
    active?: boolean;
    tooltipDisabled?: boolean;
  }>(),
  {
    expanded: true,
    active: false,
    page: true,
    tooltipDisabled: false,
  },
);
</script>

<template>
  <BaseTooltip
    :content="label"
    placement="right"
    :shortcut="shortcut"
    :disabled="!label || tooltipDisabled"
  >
    <component
      :is="to ? RouterLink : 'button'"
      v-bind="$attrs"
      :to="to"
      :aria-current="page && active ? 'page' : undefined"
      class="relative gap-0 items-center flex p-2.5 min-h-10 min-w-10 text-on-ghost-muted hover:text-on-ghost rounded-full bg-transparent transition-hover cursor-pointer outline-none w-full touch-target after:min-w-[calc(100%+24px)] press:scale-98"
      :class="{
        'text-on-ghost! bg-ghost-hover!': active && (icon || expanded),
      }"
    >
      <span
        class="sidebar-shift flex items-center"
        :class="{ 'translate-x-1.5': expanded }"
      >
        <span v-if="icon" class="shrink-0">
          <component :is="icon" :size="20" />
        </span>

        <span
          v-if="label"
          class="sidebar-fade text-sm/5 font-medium whitespace-nowrap ml-2"
          :class="[
            expanded ? 'opacity-100' : 'opacity-0 blur-xs',
            !icon ? 'ml-1!' : '',
          ]"
        >
          {{ label }}
        </span>
      </span>
    </component>
  </BaseTooltip>
</template>
