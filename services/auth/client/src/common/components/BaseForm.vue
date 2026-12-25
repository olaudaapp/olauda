<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useIsMobileViewport } from '@/common/composables/useViewport';

const { t } = useI18n();

defineEmits<{
  cancel: [];
}>();

withDefaults(
  defineProps<{
    submit: () => void;
    cancel?: () => void;
    danger?: boolean;
    error?: string;
    loading?: boolean;
    requirement?: boolean;
    margin?: boolean;
  }>(),
  {
    error: '',
    requirement: true,
  },
);

// Ordered in the DOM, never with CSS, so Tab follows what is on screen (WCAG
// 2.4.3). Mobile stacks the action on top; desktop puts it at the far right.
const DESKTOP_ORDER = ['secondary', 'cancel', 'alternative', 'submit'] as const;

const isMobile = useIsMobileViewport();
const actions = computed(() =>
  isMobile.value ? [...DESKTOP_ORDER].reverse() : DESKTOP_ORDER,
);
</script>

<template>
  <form novalidate @submit.prevent="submit">
    <BaseFormContent :error="error" :class="margin ? 'mx-4' : ''">
      <slot name="content"></slot>
    </BaseFormContent>

    <!-- Stacked full width on mobile: German labels don't wrap and won't fit
         side by side. -->
    <div class="flex flex-col gap-2 mt-4 md:flex-row md:justify-end">
      <template v-for="action in actions" :key="action">
        <!-- A way back, set apart from the pair that finishes the form. -->
        <slot v-if="action === 'secondary'" name="secondary-action"></slot>

        <!-- Another way to finish the form, next to the action that Enter
             submits. -->
        <slot
          v-else-if="action === 'alternative'"
          name="alternative-action"
        ></slot>

        <BaseButton
          v-else-if="action === 'submit'"
          type="submit"
          :variant="danger ? 'danger' : 'action'"
          :full="!cancel"
          :loading="loading"
          :disabled="loading || !requirement"
          form
        >
          <slot name="action-text">
            {{ t('common.actions.confirm') }}
          </slot>
        </BaseButton>

        <BaseButton
          v-else-if="cancel"
          type="button"
          surface
          variant="ghost"
          form
          @click="cancel"
        >
          <slot name="cancel-text">
            {{ t('common.actions.cancel') }}
          </slot>
        </BaseButton>
      </template>
    </div>
  </form>
</template>
