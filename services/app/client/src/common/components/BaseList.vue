<script setup lang="ts">
import { computed, nextTick, useSlots, watch, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import { ChevronRight, ChevronsUpDown } from '@lucide/vue';
import { useFloatingMenu } from '@/common/composables/useFloatingMenu';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import type { UnitOption } from './BaseSelect.vue';
import { haptic } from '@/common/utils/haptics';

const { t } = useI18n();

/*
 * A row fills its container edge to edge and insets its content by
 * `--list-inset`, 24px unless a wrapper sets another. A wrapper that reaches
 * out by as much lines the content up with the text around the list.
 */
const props = withDefaults(
  defineProps<{
    /** What a slot of the same name can also hold in richer form. */
    icon?: Component;
    label?: string;
    desc?: string;
    value?: string;
    disabled?: boolean;
    readonly?: boolean;
    separator?: boolean;
    to?: RouteLocationRaw;
    select?: boolean;
    toggle?: boolean;
    /** Only used with `select`. */
    options?: UnitOption[];
    modelValue?: string | null;
    /** Mobile sheet title of the select menu; defaults to the label. */
    title?: string;
    /** Only used with `toggle`. */
    checked?: boolean;
    /**
     * How wide the icon slot is, in spacing units. By default an icon's 20px,
     * or 40px beside a description.
     */
    iconWidth?: number;
  }>(),
  {
    icon: undefined,
    label: undefined,
    desc: undefined,
    value: undefined,
    disabled: false,
    readonly: false,
    separator: true,
    to: undefined,
    select: false,
    toggle: false,
    options: () => [],
    modelValue: null,
    title: undefined,
    checked: false,
    iconWidth: undefined,
  },
);

const slots = useSlots();
// Called while rendering, as slots are not reactive.
const hasIcon = () => !!(props.icon || slots.icon);
const hasDesc = () => !!(props.desc || slots.desc);
const hasValue = () => !!(props.value || slots.value);
const iconWidthStyle = () => ({
  '--icon-width': `calc(var(--spacing) * ${props.iconWidth ?? (hasDesc() ? 10 : 5)})`,
});

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
  (e: 'update:checked', value: boolean): void;
}>();

const {
  isOpen,
  triggerRef,
  menuComponentRef,
  menuStyles,
  toggle: toggleMenu,
  close,
} = useFloatingMenu({ placement: 'bottom-end', offset: 4 });

const selectedOption = computed(() =>
  props.options.find(({ value }) => value === props.modelValue),
);

watch(isOpen, async (open) => {
  if (!open) return;
  await nextTick();
  const selected = menuComponentRef.value?.menuEl?.querySelector(
    '[aria-checked="true"]',
  );
  if (selected) {
    requestAnimationFrame(() => selected.scrollIntoView({ block: 'nearest' }));
  }
});

const { handlers: menuTrigger } = useMenuTrigger(isOpen, toggleMenu);

function handlePointerDown(event: PointerEvent) {
  if (props.readonly) return;
  if (props.select) menuTrigger.pointerdown(event);
}

function handleClick(event: MouseEvent) {
  if (props.readonly) return;
  if (props.select) menuTrigger.click(event);
  else if (props.toggle) {
    emit('update:checked', !props.checked);
    haptic(props.checked ? 'toggleOff' : 'toggleOn');
  }
}

function selectOption(value: string) {
  emit('update:modelValue', value);
  close();
}
</script>

<template>
  <component
    :is="readonly ? 'div' : to ? RouterLink : 'button'"
    ref="triggerRef"
    v-bind="$attrs"
    :to="readonly ? undefined : to"
    :style="iconWidthStyle()"
    class="relative group flex items-center w-full px-[var(--list-inset,--spacing(6))] py-3 md:py-3.5 md:rounded-2xl bg-transparent text-left"
    :class="[
      readonly ? '' : 'cursor-pointer hover-fill disabled:opacity-50',
      hasIcon() ? 'gap-4' : 'gap-2',
      { 'bg-ghost-hover': select && !readonly && isOpen },
    ]"
    :disabled="readonly || to ? undefined : disabled"
    :role="toggle && !readonly ? 'switch' : undefined"
    :aria-checked="toggle && !readonly ? checked : undefined"
    :aria-haspopup="select && !readonly ? 'menu' : undefined"
    :aria-expanded="select && !readonly ? isOpen : undefined"
    @pointerdown="handlePointerDown"
    @click="handleClick"
  >
    <span
      v-if="hasIcon()"
      class="flex w-(--icon-width) shrink-0 items-center justify-center"
      :class="hasDesc() ? 'h-(--icon-width)' : 'h-5'"
    >
      <slot name="icon"><component :is="icon" :size="20" /></slot>
    </span>

    <span class="flex flex-col flex-1 gap-1 min-w-0">
      <span
        class="text-on-ghost text-base/5 wrap-break-word"
        :class="hasDesc() ? 'font-semibold' : 'font-normal'"
      >
        <slot name="label">{{ label }}</slot>
      </span>
      <span
        v-if="hasDesc()"
        class="text-sm/4 wrap-anywhere text-on-ghost-muted"
      >
        <slot name="desc">{{ desc }}</slot>
      </span>
    </span>

    <span
      v-if="select"
      class="flex items-center gap-1 shrink-0 text-on-ghost-muted"
      :class="{ 'text-base/5': readonly }"
    >
      <span>{{ selectedOption?.label ?? t('common.select.placeholder') }}</span>
      <ChevronsUpDown v-if="!readonly" :size="20" />
    </span>

    <span
      v-else-if="hasValue()"
      class="flex items-center gap-1 shrink-0 text-on-ghost-muted text-base/5"
    >
      <slot name="value">{{ value }}</slot>
      <ChevronRight v-if="to && !readonly" :size="20" />
    </span>

    <BaseToggle
      v-else-if="toggle"
      :model-value="checked"
      decorative
      class="shrink-0"
    />

    <ChevronRight
      v-else-if="to && !readonly"
      :size="20"
      class="shrink-0 text-on-ghost-muted"
    />
    <slot></slot>
  </component>

  <div
    v-if="separator"
    v-bind="$attrs"
    :style="iconWidthStyle()"
    class="separator mr-[var(--list-inset,--spacing(6))]"
    :class="
      hasIcon()
        ? 'ml-[calc(var(--list-inset,--spacing(6))+var(--icon-width)+--spacing(4))]'
        : 'ml-[var(--list-inset,--spacing(6))]'
    "
  ></div>

  <Teleport v-if="select && !readonly" to="body">
    <BaseMenu
      ref="menuComponentRef"
      :open="isOpen"
      :title="title ?? label"
      :style="menuStyles"
      @close="close"
    >
      <BaseMenuButton
        v-for="option in options"
        :key="option.value"
        is-select
        :active="option.value === modelValue"
        :disabled="option.disabled"
        @click="selectOption(option.value)"
      >
        {{ option.label }}
        <template v-if="option.hint" #value>{{ option.hint }}</template>
      </BaseMenuButton>
    </BaseMenu>
  </Teleport>
</template>
