<script setup lang="ts">
import type { ComponentRootRef, MenuRef } from '@/common/types';
import { ref, nextTick, computed, useAttrs, type StyleValue } from 'vue';
import { onClickOutside, useElementSize } from '@vueuse/core';
import { ChevronDown } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import { labelTextFor } from '@/common/utils/labelText';
import { useMenuPosition } from '@/common/composables/useMenuPosition';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import { useFieldDescription } from '@/common/composables/useFormField';

// `class` and `style` place the select; everything else, such as its id,
// belongs to the button people operate.
defineOptions({ inheritAttrs: false });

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
     * read it before the chosen option. Defaults to the title.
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

const menuStyles = useMenuPosition(triggerEl, menuEl, { strategy: 'absolute' });

const { width } = useElementSize(triggerEl, undefined, { box: 'border-box' });

const selectStyles = computed(() => ({
  ...menuStyles.value,
  width: `${width.value}px`,
}));

const attrs = useAttrs();
const describedBy = useFieldDescription(() => attrs.id as string | undefined);
const sheetTitle = ref<string>();

async function toggleMenu() {
  if (props.disabled) return;
  isOpen.value = !isOpen.value;
  if (!isOpen.value) return;

  sheetTitle.value = props.title ?? labelTextFor(attrs.id);
  await nextTick();
  const selected = menuEl.value?.querySelector('[aria-checked="true"]');
  if (selected) {
    requestAnimationFrame(() =>
      selected.scrollIntoView({ block: 'nearest', behavior: 'auto' }),
    );
  }
}

const { handlers: menuTrigger } = useMenuTrigger(
  isOpen,
  () => void toggleMenu(),
);

const selectedOption = computed(() =>
  props.options.find((o) => o.value === props.modelValue),
);

const shownLabel = computed(
  () => selectedOption.value?.label ?? t('common.select.placeholder'),
);

/** Without an id no label can point here, so the select names itself. */
const spokenName = computed(
  () => props.name ?? (attrs.id ? undefined : props.title),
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
  <div
    class="relative"
    :class="$attrs.class"
    :style="$attrs.style as StyleValue"
  >
    <BaseButton
      ref="wrapperRef"
      :disabled="disabled"
      :class="[
        form
          ? 'transition-focus ' + (isOpen ? 'field-focused!' : '')
          : isOpen
            ? 'bg-ghost-hover! text-on-ghost!'
            : '',
        classes,
      ]"
      aria-haspopup="true"
      :aria-expanded="isOpen"
      :aria-label="spokenName && `${spokenName}: ${shownLabel}`"
      :aria-labelledby="
        !spokenName && $attrs.id
          ? `${$attrs.id}-label ${$attrs.id}-value`
          : undefined
      "
      :aria-describedby="describedBy"
      v-bind="{ ...$attrs, class: undefined, style: undefined }"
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
      <span
        :id="$attrs.id ? `${$attrs.id}-value` : undefined"
        class="truncate"
        :class="{ 'text-on-ghost-subtle': !selectedOption }"
      >
        {{ shownLabel }}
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
