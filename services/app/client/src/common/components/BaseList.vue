<script setup lang="ts">
import { computed, nextTick, watch, type CSSProperties } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import { ChevronRight, ChevronsUpDown } from '@lucide/vue';
import { useFloatingMenu } from '@/common/composables/useFloatingMenu';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import type { UnitOption } from './BaseSelect.vue';
import { haptic } from '@/common/utils/haptics';

const { t } = useI18n();

const props = withDefaults(
  defineProps<{
    disabled?: boolean;
    readonly?: boolean;
    separator?: boolean;
    to?: RouteLocationRaw;
    select?: boolean;
    toggle?: boolean;
    /** Only used with `select`. */
    options?: UnitOption[];
    modelValue?: string | null;
    /** Mobile sheet title of the select menu. */
    title?: string;
    /** Only used with `toggle`. */
    checked?: boolean;
  }>(),
  {
    disabled: false,
    readonly: false,
    separator: true,
    to: undefined,
    select: false,
    toggle: false,
    options: () => [],
    modelValue: null,
    checked: false,
  },
);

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

const selectMenuStyles = computed<CSSProperties>(() => ({
  ...menuStyles.value,
}));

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
    class="relative group flex items-center w-full py-3 px-6 md:p-3.5 md:pr-6 md:rounded-2xl bg-transparent text-left"
    :class="[
      readonly
        ? ''
        : 'cursor-pointer transition-hover hover:bg-ghost-hover active:bg-ghost-hover disabled:opacity-50 press:scale-99',
      $slots.icon ? '' : 'md:pl-6',
      $slots.icon && $slots.desc ? 'gap-4' : 'gap-2',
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
      v-if="$slots.icon"
      class="flex items-center justify-center"
      :class="$slots.desc ? 'size-10' : 'w-9 h-5'"
    >
      <slot name="icon"></slot>
    </span>

    <span class="flex flex-col flex-1 gap-1 min-w-0">
      <span
        class="text-on-ghost text-base/5 wrap-break-word"
        :class="$slots.desc ? 'font-semibold' : 'font-normal'"
      >
        <slot name="label"></slot>
      </span>
      <span
        v-if="$slots.desc"
        class="text-on-ghost-muted text-sm/4 font-normal"
      >
        <slot name="desc"></slot>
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
      v-else-if="$slots.value"
      class="flex items-center gap-1 shrink-0 text-on-ghost-muted text-base/5"
    >
      <slot name="value"></slot>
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
    class="separator mr-6"
    :class="
      $slots.icon
        ? $slots.desc
          ? 'ml-20 md:ml-17.5'
          : 'ml-17 md:ml-14.5'
        : 'ml-6'
    "
  ></div>

  <Teleport v-if="select && !readonly" to="body">
    <BaseMenu
      ref="menuComponentRef"
      :open="isOpen"
      :title="title"
      :style="selectMenuStyles"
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
