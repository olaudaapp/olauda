<script setup lang="ts">
import type { ComponentRootRef, MenuRef } from '@/common/types';
import { ref, nextTick, computed, useAttrs } from 'vue';
import { onClickOutside, useElementSize } from '@vueuse/core';
import { ChevronDown } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import { useFloating, offset, flip, shift, autoUpdate } from '@floating-ui/vue';
import { labelTextFor } from '@/common/utils/labelText';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import { unscaledReference } from '@/common/utils/unscaledReference';

const { t } = useI18n();

export interface UnitOption {
  label: string;
  value: string;
  hint?: string;
  disabled?: boolean;
}

const props = withDefaults(
  defineProps<{
    modelValue: string | null;
    options: UnitOption[];
    disabled?: boolean;
    form?: boolean;
    classes?: string;
    /** Mobile sheet title; defaults to the text of the select's label. */
    title?: string;
    /**
     * What is chosen, for a select without a visible label: screen readers
     * read it before the chosen option.
     */
    name?: string;
  }>(),
  {
    disabled: false,
    form: true,
  },
);

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
}>();

const isOpen = ref(false);
const wrapperRef = ref<ComponentRootRef | null>(null);
const floatingRef = ref<MenuRef | null>(null);

const triggerEl = computed(() => wrapperRef.value?.$el || null);
const menuEl = computed(() => floatingRef.value?.menuEl || null);
const sheetEl = computed(() => floatingRef.value?.sheetEl || null);

const triggerReference = computed(
  () => triggerEl.value && unscaledReference(triggerEl.value),
);

const { floatingStyles, isPositioned } = useFloating(triggerReference, menuEl, {
  placement: 'bottom-start',
  whileElementsMounted: autoUpdate,
  transform: false,
  middleware: [offset(4), flip(), shift({ padding: 8 })],
});

// The layout width, which the trigger's press scale leaves alone.
const { width } = useElementSize(triggerEl, undefined, { box: 'border-box' });

const selectStyles = computed(() => ({
  ...floatingStyles.value,
  width: `${width.value}px`,
  opacity: isPositioned.value ? undefined : 0,
}));

const attrs = useAttrs();
const sheetTitle = ref<string>();

const toggleMenu = async () => {
  if (!props.disabled) {
    isOpen.value = !isOpen.value;

    if (isOpen.value) {
      sheetTitle.value = props.title ?? labelTextFor(attrs.id);
      await nextTick();

      if (floatingRef.value) {
        const innerMenuEl = floatingRef.value.menuEl;

        const selectedElement = innerMenuEl?.querySelector(
          '[aria-checked="true"]',
        );

        if (selectedElement) {
          requestAnimationFrame(() => {
            selectedElement.scrollIntoView({
              block: 'nearest',
              behavior: 'auto',
            });
          });
        }
      }
    }
  }
};

const { handlers: menuTrigger } = useMenuTrigger(
  isOpen,
  () => void toggleMenu(),
);

const selectedOption = computed(() =>
  props.options.find((o) => o.value === props.modelValue),
);

const selectOption = (value: string) => {
  emit('update:modelValue', value);
  isOpen.value = false;
};

// A press on an option's submenu, which a phone shows in the sheet, keeps
// the menu open.
onClickOutside(
  triggerEl,
  () => {
    isOpen.value = false;
  },
  { ignore: [menuEl, sheetEl] },
);
</script>

<template>
  <div class="relative">
    <BaseButton
      ref="wrapperRef"
      :disabled="disabled"
      class="outline-none"
      :class="[
        form
          ? 'transition-focus ' +
            (isOpen ? 'border-focus! shadow-focus-ring!' : '')
          : isOpen
            ? 'bg-ghost-hover! text-on-ghost!'
            : '',
        classes,
      ]"
      aria-haspopup="true"
      :aria-expanded="isOpen"
      :aria-label="
        name && selectedOption ? `${name}: ${selectedOption.label}` : undefined
      "
      :variant="form ? 'input' : 'ghost'"
      :icon="ChevronDown"
      icon-placement="trailing"
      :icon-classes="
        'text-on-ghost-muted ml-auto shrink-0 transition duration-200 ease-in-out' +
        (isOpen ? ' rotate-180' : '')
      "
      v-on="menuTrigger"
    >
      <slot
        v-if="selectedOption && $slots.icon"
        name="icon"
        :option="selectedOption"
        :size="20"
      />
      <span class="truncate">
        {{ selectedOption?.label || t('common.select.placeholder') }}
        <span v-if="selectedOption?.hint" class="text-on-ghost-muted">{{
          selectedOption.hint
        }}</span>
      </span>
    </BaseButton>

    <Teleport to="body">
      <BaseMenu
        ref="floatingRef"
        :open="isOpen"
        :title="sheetTitle"
        :style="selectStyles"
        class="max-h-80"
        @close="isOpen = false"
      >
        <!-- An option can show as something else, such as a submenu that
             picks a value of its own; `select` chooses it and closes. -->
        <template v-for="option in options" :key="option.value">
          <slot
            name="option"
            :option="option"
            :active="modelValue === option.value"
            :select="() => selectOption(option.value)"
          >
            <BaseMenuButton
              type="button"
              is-select
              :active="modelValue === option.value"
              :disabled="option.disabled"
              @click="selectOption(option.value)"
            >
              <template v-if="$slots.icon" #icon="{ size }">
                <slot name="icon" :option="option" :size="size" />
              </template>
              {{ option.label }}
              <template v-if="option.hint" #value>{{ option.hint }}</template>
            </BaseMenuButton>
          </slot>
        </template>
      </BaseMenu>
    </Teleport>
  </div>
</template>
