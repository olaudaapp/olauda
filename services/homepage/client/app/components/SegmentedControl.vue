<script setup lang="ts" generic="T extends string">
const props = withDefaults(
  defineProps<{
    modelValue: T;
    options: readonly { value: T; label: string }[];
    label: string;
    tone?: 'surface' | 'ink';
    size?: 'sm' | 'md';
  }>(),
  {
    tone: 'surface',
    size: 'md',
  },
);

const emit = defineEmits<{
  'update:modelValue': [value: T];
}>();

const trackClass = computed(() =>
  props.tone === 'ink'
    ? 'bg-stage-ink-raised border border-stage-ink-border'
    : 'bg-surface-raised border border-ghost-border',
);

const activeClass = computed(() =>
  props.tone === 'ink'
    ? 'bg-white text-stage-ink shadow-input'
    : 'bg-surface text-on-ghost shadow-input',
);

const idleClass = computed(() =>
  props.tone === 'ink'
    ? 'text-on-ink-muted hover:text-on-ink'
    : 'text-on-ghost-muted hover:text-on-ghost',
);

const buttonPadding = computed(() =>
  props.size === 'sm' ? 'h-7 px-3 text-xs' : 'h-8 px-3.5 text-label',
);
</script>

<template>
  <div
    role="radiogroup"
    :aria-label="label"
    class="inline-flex items-center gap-0.5 rounded-full p-1"
    :class="trackClass"
  >
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      role="radio"
      :aria-checked="modelValue === option.value"
      class="cursor-pointer rounded-full font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-150 ease-out"
      :class="[buttonPadding, modelValue === option.value ? activeClass : idleClass]"
      @click="emit('update:modelValue', option.value)"
    >
      {{ option.label }}
    </button>
  </div>
</template>
