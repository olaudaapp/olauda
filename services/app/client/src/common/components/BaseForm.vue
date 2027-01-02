<script setup lang="ts">
import { computed, nextTick, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import { CheckIcon, CloseIcon } from '@/common/icons';
import { haptic } from '@/common/utils/haptics';
import { focusFirstInvalidField } from '@/common/utils/invalidField';

const { t } = useI18n();

const props = withDefaults(
  defineProps<{
    submit: () => void | Promise<void>;
    /** Defaults to "Confirm". */
    submitText?: string;
    cancel?: () => void;
    /** Defaults to "Cancel". */
    cancelText?: string;
    danger?: boolean;
    error?: string;
    loading?: boolean;
    requirement?: boolean;
    margin?: boolean;
    /**
     * Puts cancel, submit and the form's error into a row that stays at the
     * top, on both sides of the `toolbar` slot, instead of below the fields.
     */
    actionsOnTop?: boolean;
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

// BaseFormContent does this for the error it shows itself.
watch(
  () => props.actionsOnTop && props.error,
  (error) => {
    if (error) haptic('error');
  },
);

const form = useTemplateRef('form');

async function onSubmit() {
  await props.submit();
  await nextTick();
  // An error of the form as a whole is not about any one field.
  if (form.value && !props.error) focusFirstInvalidField(form.value);
}
</script>

<template>
  <form ref="form" novalidate @submit.prevent="onSubmit">
    <!-- Out to the sheet's edges, as this row is also what drags the sheet. -->
    <div
      v-if="actionsOnTop"
      class="solid-buttons-on-canvas sticky top-0 z-10 -mx-4 mb-5 px-4 pt-4 touch-none select-none"
      :class="{ 'bg-canvas': error }"
      data-drag-handle
    >
      <!-- Near its end the fade is too thin to read an error on, so it starts
           below one. -->
      <BaseScrollFade
        class="inset-x-0 -bottom-6"
        :class="error ? 'top-full' : 'top-0'"
      />

      <div class="flex items-center gap-2">
        <BaseButton
          v-if="cancel"
          type="button"
          surface
          :icon="CloseIcon"
          :aria-label="cancelText ?? t('common.actions.cancel')"
          @click="cancel"
        />
        <div class="flex min-w-0 flex-1 justify-center">
          <slot name="toolbar"></slot>
        </div>
        <BaseButton
          type="submit"
          :variant="danger ? 'danger' : 'action'"
          :icon="CheckIcon"
          :loading="loading"
          :disabled="loading || !requirement"
          :aria-label="submitText ?? t('common.actions.confirm')"
        />
      </div>

      <BaseFieldError :error="error" spacing="form" />
    </div>

    <BaseFormContent
      :error="actionsOnTop ? '' : error"
      :class="margin ? 'mx-4' : ''"
    >
      <slot name="content"></slot>
    </BaseFormContent>

    <!-- Stacked full width on mobile: German labels don't wrap and won't fit
         side by side. -->
    <div
      v-if="!actionsOnTop"
      class="flex flex-col gap-2 mt-4 md:flex-row md:justify-end"
    >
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
          {{ submitText ?? t('common.actions.confirm') }}
        </BaseButton>

        <BaseButton
          v-else-if="cancel"
          type="button"
          surface
          variant="ghost"
          form
          @click="cancel"
        >
          {{ cancelText ?? t('common.actions.cancel') }}
        </BaseButton>
      </template>
    </div>
  </form>
</template>
