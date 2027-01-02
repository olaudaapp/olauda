<script setup lang="ts">
import { useIsMobileViewport } from '@/common/composables/useViewport';
import { computed, useId, useSlots, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useOverlayLayer } from '@/common/composables/useOverlayLayer';
import { CloseIcon } from '@/common/icons';
import { expandFrom, type MorphOrigin } from '@/common/utils/morph';

// Two roots (dialog and sheet), so attributes and listeners such as drag and
// drop handlers are forwarded to whichever one is shown.
defineOptions({ inheritAttrs: false });

const emit = defineEmits<{
  cancel: [];
}>();

const props = withDefaults(
  defineProps<{
    open: boolean;
    /** The slot of the same name can hold more than text. */
    title?: string;
    /** Shows a narrower card, for little content. Nothing changes in a sheet. */
    narrow?: boolean;
    submit?: () => void | Promise<void>;
    submitText?: string;
    cancel?: () => void;
    cancelText?: string;
    danger?: boolean;
    error?: string;
    loading?: boolean;
    requirement?: boolean;
    /**
     * Opens as a sheet on mobile. With a `toolbar` slot it fills the screen,
     * and that slot takes the title's place, between cancel and submit.
     */
    sheet?: boolean;
    /** See BaseSheet. */
    asksBeforeCancel?: boolean;
    /**
     * Opens the modal, in both its shapes, above a fullscreen overlay that
     * already sits above the normal layers, such as the image viewer. See
     * BaseSheet's own `elevated`.
     */
    elevated?: boolean;
    /** The sheet is dismissed by dragging it down, so it never has one. */
    closeButton?: boolean;
    /**
     * On mobile, moves the form's cancel and submit into the title row, in
     * place of the close button and the buttons below the form. Like `sheet`,
     * it changes nothing on desktop.
     */
    headerActions?: boolean;
    /** Grows the modal, in both its shapes, out of this on open. */
    origin?: MorphOrigin | null;
  }>(),
  {
    error: '',
    requirement: true,
    closeButton: true,
    origin: null,
  },
);

const slots = useSlots();
const { t } = useI18n();

const dismiss = () => emit('cancel');
// Only the form's cancel button can be given another action; Escape, the
// backdrop and the close button always just dismiss.
const handleCancel = () => {
  if (props.cancel) {
    props.cancel();
  } else {
    dismiss();
  }
};

const formProps = computed(() => ({
  submitText: props.submitText,
  cancel: handleCancel,
  cancelText: props.cancelText,
  error: props.error,
  danger: props.danger,
  loading: props.loading,
  requirement: props.requirement,
}));

const isMobile = useIsMobileViewport();
const titleId = useId();

const showHeaderActions = computed(
  () => props.headerActions && isMobile.value && !!props.submit,
);
const showCornerCloseButton = computed(
  () => props.closeButton && !showHeaderActions.value,
);

const titleRowClasses = computed(() => {
  if (showHeaderActions.value) return 'flex-nowrap! mb-4';
  if (!props.closeButton) return 'items-start mx-4 mb-2 mt-1';
  // Reserves the width of the corner's buttons plus a gap.
  return `items-start mb-4 ${slots.corner ? 'pr-22' : 'pr-12'}`;
});

// Blurs in without fade-scale's scale and blur on the dialog, which its own
// growth replaces. It closes with fade-scale like any other.
const dialogTransition = computed(() => ({
  name: 'fade-scale',
  ...(props.origin && {
    enterFromClass: 'backdrop-fade-enter-from',
    enterActiveClass: 'backdrop-fade-enter-active',
    onEnter: (root: Element) => {
      const dialog = root.querySelector<HTMLElement>('[role="dialog"]');
      if (dialog && props.origin) expandFrom(dialog, props.origin);
    },
  }),
}));

const card = useTemplateRef<{ dialogEl: HTMLElement | null }>('card');
const sheetComponent = useTemplateRef<{ sheetEl: HTMLElement | null }>(
  'sheetComponent',
);
useOverlayLayer(() => props.open, {
  dismiss,
  element: () => card.value?.dialogEl ?? sheetComponent.value?.sheetEl,
  trapFocus: true,
});
</script>

<template>
  <Teleport to="body">
    <Transition v-bind="dialogTransition" appear>
      <BaseModalCard
        v-if="open && (!isMobile || !sheet)"
        ref="card"
        v-bind="$attrs"
        :labelledby="titleId"
        :elevated="elevated"
        :round="!showCornerCloseButton"
        :narrow="narrow"
        @cancel="dismiss"
      >
        <BaseRow
          class="sticky top-0 z-10"
          :class="titleRowClasses"
          :justify="showHeaderActions ? 'between' : 'start'"
        >
          <!-- Firefox leaves backdrop filters outside the scroller's clip
               path, so the blur would square off the card's top corners.
               The fade clips itself there instead: a rounded overflow clip
               drops its masks in Chromium, and on the scroller or card it
               drops the blur in Firefox. -->
          <BaseScrollFade
            class="-top-4 -bottom-4 firefox:overflow-hidden firefox:rounded-t-(--card-radius)"
            :class="
              showHeaderActions || closeButton ? '-inset-x-4' : '-inset-x-8'
            "
          />

          <BaseRow class="min-w-0" :class="{ 'mx-auto': headerActions }">
            <h3 :id="titleId" class="min-w-0">
              <slot name="title">{{ title }}</slot>
            </h3>

            <slot name="title-infopop"></slot>
          </BaseRow>
        </BaseRow>

        <template v-if="showCornerCloseButton" #corner>
          <div class="flex items-center">
            <!-- What acts on the whole dialog but is rarely needed, such as
                 a menu; it sits beside the close button. -->
            <slot name="corner"></slot>
            <BaseButton
              type="button"
              variant="ghost"
              :icon="CloseIcon"
              :aria-label="t('common.actions.close')"
              @click="dismiss"
            />
          </div>
        </template>

        <BaseForm
          v-if="submit"
          v-bind="formProps"
          :submit="submit"
          :margin="!showCornerCloseButton && !showHeaderActions"
        >
          <template v-for="(_, name) in $slots" #[name]="slotProps">
            <slot :name="name" v-bind="slotProps || {}"></slot>
          </template>
        </BaseForm>

        <slot v-else name="content"></slot>
      </BaseModalCard>
    </Transition>
  </Teleport>

  <BaseSheet
    v-if="sheet && isMobile"
    ref="sheetComponent"
    v-bind="$attrs"
    :open="open"
    role="dialog"
    aria-modal="true"
    :aria-label="$slots.toolbar ? title : undefined"
    :aria-labelledby="$slots.toolbar ? undefined : titleId"
    :elevated="elevated"
    :origin="origin"
    :tall="!!$slots.toolbar"
    :asks-before-cancel="asksBeforeCancel"
    @cancel="dismiss"
  >
    <!-- Shows only once the keyboard reaches it. A screen reader on a phone can
         neither drag the sheet down nor press the backdrop; a form has its
         cancel button. -->
    <div v-if="!submit" class="sr-only focus-within:not-sr-only">
      <BaseButton
        :icon="CloseIcon"
        :aria-label="t('common.actions.close')"
        @click="dismiss"
      />
    </div>

    <div class="px-4 pb-4">
      <!-- Sticks below the drag handle. The fade reaches up under the handle
           to the scroller's edges, like the modal's fade covers its padding;
           the scroller's clip rounds its corners. -->
      <BaseRow v-if="!$slots.toolbar" class="sticky top-0 z-10 mb-4">
        <BaseScrollFade
          color="var(--color-surface)"
          class="-inset-x-4 -top-6 -bottom-4"
        />

        <h3 :id="titleId">
          <slot name="title">{{ title }}</slot>
        </h3>
      </BaseRow>

      <BaseForm
        v-if="submit"
        v-bind="formProps"
        :submit="submit"
        :actions-on-top="!!$slots.toolbar"
      >
        <template v-for="(_, name) in $slots" #[name]="slotProps">
          <slot :name="name" v-bind="slotProps || {}"></slot>
        </template>
      </BaseForm>

      <slot v-else name="content"></slot>
    </div>
  </BaseSheet>
</template>
