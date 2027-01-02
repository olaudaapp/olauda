<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useResizeObserver } from '@vueuse/core';
import type { Toast } from '@/common/composables/useToast';
import { CloseIcon, FailureIcon } from '@/common/icons';
import type { ToastHeights, ToastPlacement } from '@/common/utils/toastStack';

/**
 * One toast of the stack `BaseToast` keeps, which says where it goes and
 * learns from here how tall it is. Everything that moves here is a transform
 * or an opacity, so the compositor carries it without the main thread; only
 * the card's height has to be laid out as its message opens.
 */
const props = defineProps<{
  toast: Toast;
  placement: ToastPlacement;
  /** Shows the whole message rather than its first line. */
  expanded: boolean;
}>();

const emit = defineEmits<{
  dismiss: [];
  measure: [heights: ToastHeights];
}>();

const { t } = useI18n();

const root = useTemplateRef('root');
const textBox = useTemplateRef('textBox');
const firstLine = useTemplateRef('firstLine');
const wholeMessage = useTemplateRef('wholeMessage');

const firstLineHeight = ref<number>();
const wholeMessageHeight = ref<number>();
let measured: ToastHeights | undefined;

const isError = computed(() => props.toast.type === 'error');

const progressPercent = computed(() => {
  const progress = props.toast.progress;
  if (!progress?.total) return 0;
  return (progress.current / progress.total) * 100;
});

const isMessageOpen = computed(
  () =>
    props.expanded &&
    wholeMessageHeight.value !== undefined &&
    firstLineHeight.value !== undefined &&
    wholeMessageHeight.value > firstLineHeight.value,
);

// Unset until measured: the first line, the only part in the flow, then
// gives the box its height, and a toast that appears in an expanded stack
// starts out open rather than growing into it.
const textBoxHeight = computed(() => {
  const height = props.expanded
    ? wholeMessageHeight.value
    : firstLineHeight.value;
  return height === undefined ? undefined : `${height}px`;
});

function report(heights: ToastHeights) {
  if (
    measured?.collapsed === heights.collapsed &&
    measured.expanded === heights.expanded
  ) {
    return;
  }
  measured = heights;
  emit('measure', heights);
}

// The text box may be mid-transition, so both heights are derived from what
// the card adds around it rather than read off the card.
function measure() {
  const toast = root.value;
  if (!toast) return;

  const box = textBox.value;
  const line = firstLine.value;
  const message = wholeMessage.value;
  if (!box || !line || !message) {
    firstLineHeight.value = undefined;
    wholeMessageHeight.value = undefined;
    report({ collapsed: toast.offsetHeight, expanded: toast.offsetHeight });
    return;
  }

  const around = toast.offsetHeight - box.offsetHeight;
  firstLineHeight.value = line.offsetHeight;
  wholeMessageHeight.value = message.offsetHeight;
  report({
    collapsed: around + line.offsetHeight,
    expanded: around + message.offsetHeight,
  });
}

// Before the first paint, so the stack never draws a toast it has no height
// for. From then on the message only changes height by wrapping differently
// or by being replaced, which is also when a progress toast settles into one.
onMounted(measure);
useResizeObserver(wholeMessage, measure);
</script>

<template>
  <div
    ref="root"
    class="toast absolute top-0 left-0 w-full origin-top"
    :class="`is-${placement.layer}`"
    :style="{
      transform: `translateY(${placement.y}px) scale(${placement.scale})`,
    }"
    :data-toast-id="toast.id"
    :inert="placement.layer !== 'exposed'"
    :role="toast.progress ? 'status' : 'alert'"
    aria-atomic="true"
  >
    <!-- Swiped by `useToastSwipe`, which writes this element's style itself:
         nothing here may bind it. -->
    <div
      data-toast-card
      class="relative isolate rounded-[20px] text-on-ghost touch-pan-y"
    >
      <!-- No refraction: its map would be repainted for every frame of a
           message opening. -->
      <BaseGlass clouded corners="inherit" :refraction="false" class="-z-10" />

      <div class="toast-content flex items-start gap-2 p-1 text-base/none">
        <span
          v-if="toast.progress || isError"
          class="ml-1.5 my-1.5 shrink-0 flex items-center justify-center size-5"
        >
          <BaseSpinner v-if="toast.progress" size="20px" color="currentColor" />
          <FailureIcon v-else class="text-danger" :size="20" />
        </span>

        <div
          v-if="toast.progress"
          class="my-1.5 flex-1 min-w-0 flex items-center gap-2.5"
          role="progressbar"
          :aria-label="toast.message"
          :aria-valuemin="0"
          :aria-valuemax="toast.progress.total"
          :aria-valuenow="toast.progress.current"
        >
          <span
            class="h-1.5 flex-1 min-w-0 rounded-full bg-ghost-press overflow-hidden"
          >
            <!-- Slid in from the left rather than widened, so progress costs
                 no layout. -->
            <span
              class="toast-progress-fill block h-full rounded-full bg-current"
              :style="{ transform: `translateX(${progressPercent - 100}%)` }"
            ></span>
          </span>
          <BaseNumericText
            :value="`${toast.progress.current}/${toast.progress.total}`"
            class="shrink-0 text-sm leading-5"
          />
        </div>

        <!-- The message twice, in the same place: its first line, cut off
             with an ellipsis, and all of it. They share every glyph up to
             where the line is cut, so fading from one to the other changes
             nothing but that end. Blended by adding up, a letter both draw
             keeps its full weight halfway through. -->
        <div
          v-else
          ref="textBox"
          class="toast-text relative isolate my-1.5 flex-1 min-w-0 overflow-hidden text-base leading-5"
          :class="{ 'ml-3': !isError, 'is-open': isMessageOpen }"
          :style="{ height: textBoxHeight }"
        >
          <span
            ref="firstLine"
            class="toast-first-line line-clamp-1 break-words"
            aria-hidden="true"
          >
            {{ toast.message }}
          </span>
          <span
            ref="wholeMessage"
            class="toast-whole-message absolute inset-x-0 top-0 block break-words mix-blend-plus-lighter"
          >
            {{ toast.message }}
          </span>
        </div>

        <span v-if="toast.progress" class="w-2.5 shrink-0"></span>
        <BaseButton
          v-else
          size="sm"
          :icon="toast.action ? undefined : CloseIcon"
          :aria-label="toast.action ? undefined : t('common.actions.close')"
          @click="toast.action ? toast.action.run() : emit('dismiss')"
        >
          <!-- A conditional slot, so the X keeps its icon-only padding. -->
          <template v-if="toast.action" #default>
            {{ t(toast.action.labelKey) }}
          </template>
        </BaseButton>
      </div>

      <div
        class="toast-shade absolute inset-0 rounded-[inherit] pointer-events-none bg-depth"
        :style="{ opacity: placement.shade }"
      ></div>
    </div>
  </div>
</template>

<style scoped>
/* Everything a toast animates, each as one property: nothing else may ease,
   least of all by `all`. `--toast-duration` comes from the stack, which also
   times how long a leaving toast stays. */
.toast,
.toast-progress-fill {
  transition: transform var(--toast-duration) var(--ease-settle);
}

.toast-text {
  transition: height var(--toast-duration) var(--ease-settle);
}

/* A toast fades by its parts rather than as a whole: opacity below 1 on an
   ancestor of the glass cuts the glass off from the page behind it, so the
   blur would only appear once the fade ended. */
.toast-content,
.toast-shade,
.toast-first-line,
.toast-whole-message,
.toast :deep([data-glass] > *) {
  transition: opacity var(--toast-duration) var(--ease-settle);
}

/* Promoted for as long as it lives: a toast moves the moment it appears and
   whenever another comes or goes, and a layer made only then would stutter
   into its first frames. */
.toast {
  pointer-events: none;
  will-change: transform;
}

.toast.is-exposed {
  pointer-events: auto;
}

/* The toast in front is glass too: what a covered one says would show
   through it as a smear under its own message. */
.toast.is-covered .toast-content,
.toast.is-hidden .toast-content,
.toast.is-hidden .toast-shade,
.toast.is-hidden :deep([data-glass] > *) {
  opacity: 0 !important;
}

.toast-whole-message,
.toast-text.is-open .toast-first-line {
  opacity: 0;
}

.toast-text.is-open .toast-whole-message {
  opacity: 1;
}

/* The states the stack's TransitionGroup puts a toast in: `is-entering` for
   its first frame, `is-leaving` from when it is dismissed until it is gone. */
.toast.is-entering {
  transform: translateY(-24px) scale(0.9) !important;
}

.toast.is-leaving {
  pointer-events: none;
}

.toast.is-entering .toast-content,
.toast.is-entering .toast-shade,
.toast.is-entering :deep([data-glass] > *),
.toast.is-leaving .toast-content,
.toast.is-leaving .toast-shade,
.toast.is-leaving :deep([data-glass] > *) {
  opacity: 0 !important;
}

/* Never on a toast: TransitionGroup tries it on a copy to learn whether
   moves are animated. They are not, since every toast is placed by a
   transform that eases on its own, which a move laid over it would fight. */
.toast.is-moved {
  transition: none !important;
}
</style>
