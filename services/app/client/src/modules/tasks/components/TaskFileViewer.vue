<script setup lang="ts">
import {
  ref,
  computed,
  watch,
  nextTick,
  onBeforeUnmount,
  type ComponentPublicInstance,
} from 'vue';
import { useWindowSize } from '@vueuse/core';
import { useOverlayLayer } from '@/common/composables/useOverlayLayer';
import { useViewerDismiss } from '@/common/composables/useViewerDismiss';
import { useI18n } from 'vue-i18n';
import type { StoredFile } from '@/api/files';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  MoreIcon,
  ShareIcon,
} from '@/common/icons';
import { opensFilesNatively } from '@/common/utils/nativeFiles';
import TaskFileDownload from '@/modules/tasks/components/TaskFileDownload.vue';
import TaskFileThumbnail from '@/modules/tasks/components/TaskFileThumbnail.vue';
import TaskFileViewerPdf from '@/modules/tasks/components/TaskFileViewerPdf.vue';
import type { TaskFile } from '@/modules/tasks/types';
import { VIEWER_BACKDROP } from '@/modules/tasks/utils/fileViewerMotion';
import { isZoomable, readablePdf } from '@/modules/tasks/utils/taskFiles';
import { useNativeFile } from '@/modules/tasks/composables/useNativeFile';
import { useFileViewerControls } from '@/modules/tasks/composables/useFileViewerControls';
import { useFileViewerGestures } from '@/modules/tasks/composables/useFileViewerGestures';
import { useFileViewerTrack } from '@/modules/tasks/composables/useFileViewerTrack';
import { useFileViewerTransition } from '@/modules/tasks/composables/useFileViewerTransition';
import { useFileViewerZoom } from '@/modules/tasks/composables/useFileViewerZoom';

const props = defineProps<{
  visible: boolean;
  files: TaskFile[];
  initialIndex: number;
  // Resolves the grid tile an image was opened from, so the viewer can grow
  // out of it and shrink back into it.
  origin?: ((index: number) => HTMLElement | null) | null;
  // Opens the context menu of the image on show. The viewer only knows the
  // image, so the page that owns it says what the menu does with it. Without
  // this there is no menu button.
  menu?: ((event: MouseEvent, index: number) => void) | null;
}>();

const emit = defineEmits<{ cancel: [] }>();

const { t } = useI18n();

// The backdrop padding, which bounds the image box.
const VIEWPORT_PADDING = 16;

const currentIndex = ref(props.initialIndex);
const overlayRef = ref<ComponentPublicInstance | null>(null);
// Keyed by image index: the viewer keeps the neighbours mounted for the slide,
// and each of them loads and measures on its own.
const loadedSlides = ref<Record<number, boolean>>({});
const measuredSizes = ref<Record<number, { w: number; h: number }>>({});
let pendingSize: { index: number; w: number; h: number } | null = null;

const { width: windowWidth, height: windowHeight } = useWindowSize();
const viewport = { width: windowWidth, height: windowHeight };

const backdropEl = () => overlayRef.value?.$el as HTMLElement | undefined;

function focusOverlay() {
  backdropEl()?.focus();
}

const controls = useFileViewerControls();
const zoom = useFileViewerZoom({ currentIndex, viewport, root: backdropEl });
const dismiss = useViewerDismiss({
  viewport,
  backdrop: backdropEl,
  spec: VIEWER_BACKDROP,
});
const track = useFileViewerTrack({
  currentIndex,
  count: () => props.files.length,
  viewportWidth: windowWidth,
  hidesNeighbours: () => dismiss.active.value,
  // An image zoomed in on keeps its zoom until it has left the screen.
  onSettled: () => {
    if (zoom.zoomedIndex.value !== currentIndex.value) zoom.reset();
  },
  onTurn: focusOverlay,
});
const transition = useFileViewerTransition({
  originTile,
  fullLoaded: () => !!loadedSlides.value[currentIndex.value],
  onAlreadyLoaded: () => {
    loadedSlides.value[currentIndex.value] = true;
  },
  controls,
  onOpened: (completed) => {
    if (completed && pendingSize) {
      measuredSizes.value[pendingSize.index] = {
        w: pendingSize.w,
        h: pendingSize.h,
      };
    }
    pendingSize = null;
  },
});
const gestures = useFileViewerGestures({
  currentIndex,
  viewport,
  track,
  zoom,
  dismiss,
  controls,
  canZoom: () => isZoomable(props.files[currentIndex.value]),
  onDismissStart: () => {
    const dim = transition.interruptOpenDim(backdropEl());
    if (dim !== null) dismiss.setOpenDim(dim);
  },
  onDismiss: cancel,
});

const { visible: controlsVisible } = controls;
const { trackRef, slides, slideStyle, hasNext, hasPrev } = track;
const { zoomedIndex } = zoom;
const { stageRef } = dismiss;

// The thumbnail is already in the browser cache, so it stands in for the full
// image while that one loads and the zoom runs.
function thumbSrc(file: StoredFile): string | undefined {
  return file.previewUrl ?? undefined;
}

// Only images reach the frame; PDFs and documents have their own views.
function imageUrl(file: StoredFile): string | undefined {
  return file.kind === 'image' ? file.url : undefined;
}

// Only a known aspect ratio lets the final frame be laid out before the full
// image arrives, which is what the zoom animates towards. The stored size
// can disagree with what the image really is, for example when it was rotated
// on delivery, so the loaded image corrects it.
function naturalSize(index: number) {
  const measured = measuredSizes.value[index];
  if (measured) return measured;

  const file = props.files[index];
  const w = (file?.kind === 'image' && file.width) || 0;
  const h = (file?.kind === 'image' && file.height) || 0;
  return w > 0 && h > 0 ? { w, h } : null;
}

function frameSize(index: number) {
  const natural = naturalSize(index);
  if (!natural) return null;

  const availableW = Math.max(0, windowWidth.value - VIEWPORT_PADDING * 2);
  const availableH = Math.max(0, windowHeight.value - VIEWPORT_PADDING * 2);
  // Matches max-w-full/max-h-full: contain, never upscaled.
  const scale = Math.min(availableW / natural.w, availableH / natural.h, 1);

  return { w: natural.w * scale, h: natural.h * scale };
}

function frameStyle(index: number) {
  const size = frameSize(index);
  if (!size) return undefined;

  return {
    width: `${size.w}px`,
    height: `${size.h}px`,
  };
}

const currentFrameSize = computed(() => frameSize(currentIndex.value));

// The tile to grow out of, or null when there is nothing sensible to grow
// from: no origin, a missing tile, or one scrolled out of the viewport.
function originTile(): HTMLElement | null {
  if (!currentFrameSize.value) return null;

  const el = props.origin?.(currentIndex.value) ?? null;
  if (!el) return null;

  const rect = el.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  if (rect.bottom <= 0 || rect.top >= window.innerHeight) return null;

  return el;
}

function conversionStatus(file: StoredFile): string {
  return file.kind === 'document' && file.conversion.status === 'pending'
    ? t('tasks.files.converting')
    : t('tasks.files.preview_unavailable');
}

function onPointerMove(event: PointerEvent) {
  if (event.pointerType !== 'mouse' || transition.isLeaving()) return;
  controls.show();
}

function onContentClick() {
  if (gestures.endedRecently()) return;
  controls.toggle();
}

function onBackdropClick() {
  // The tap that ends a drag is the drag's, not a close.
  if (gestures.endedRecently()) return;
  cancel();
}

function cancel() {
  emit('cancel');
}

/** The file on show and its place among the others, for screen readers. */
const currentFileLabel = computed(() => {
  const name = fileName(props.files[currentIndex.value]);
  return `${name}, ${currentIndex.value + 1} / ${props.files.length}`;
});

function fileName(file: StoredFile | undefined): string {
  return file?.name ?? t('tasks.files.document');
}

const { loading: isSharing, share } = useNativeFile();

async function shareCurrent(event: MouseEvent) {
  const file = props.files[currentIndex.value];
  if (!file) return;
  await share(file, event.currentTarget as Element | null);
  // The button loses the focus while it loads, and the arrow keys with it.
  focusOverlay();
}

function openMenu(event: MouseEvent) {
  props.menu?.(event, currentIndex.value);
}

useOverlayLayer(() => props.visible, {
  dismiss: cancel,
  element: backdropEl,
  trapFocus: true,
});

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'ArrowRight') track.next();
  if (e.key === 'ArrowLeft') track.prev();
}

function onFullLoad(event: Event, index: number) {
  const img = event.target as HTMLImageElement;
  loadedSlides.value[index] = true;

  if (!img.naturalWidth || !img.naturalHeight) return;

  const natural = naturalSize(index);
  const loaded = { w: img.naturalWidth, h: img.naturalHeight };
  const matches =
    natural && Math.abs(natural.w / natural.h - loaded.w / loaded.h) < 0.01;

  if (matches) return;

  // The frame is the wrong shape for this image, so the picture would sit in
  // it with a margin that the tile does not have. Resize it, but not while the
  // zoom is running off the rect it started with.
  if (transition.isZooming() && index === currentIndex.value) {
    pendingSize = { index, ...loaded };
  } else {
    measuredSizes.value[index] = loaded;
  }
}

// Deleting a file moves the later ones into its place, so what was loaded and
// measured there no longer holds.
watch(
  () => props.files,
  (files, before) => {
    before.forEach((file, index) => {
      if (files[index]?.id === file.id) return;
      delete loadedSlides.value[index];
      delete measuredSizes.value[index];
    });
    zoom.reset();
    // The question about deleting took the focus, and the arrow keys with it.
    void nextTick(focusOverlay);
  },
);

// Keep the active index valid if the currently viewed file is deleted while open.
watch(
  () => props.files.length,
  (length) => {
    if (!props.visible) return;
    if (length === 0) {
      cancel();
    } else if (currentIndex.value >= length) {
      currentIndex.value = length - 1;
      zoom.reset();
      track.reset();
    }
  },
);

watch(
  () => props.visible,
  (val, prev) => {
    if (val) {
      currentIndex.value = Math.min(
        Math.max(0, props.initialIndex),
        Math.max(0, props.files.length - 1),
      );
      loadedSlides.value = {};
      measuredSizes.value = {};
      pendingSize = null;
      track.reset();
      dismiss.reset();
      zoom.reset();
      gestures.reset();
      // The controls arrive with the frame, driven by the open animation, so
      // they are up from the first render and start out transparent.
      controlsVisible.value = true;
      document.body.style.overflow = 'hidden';
      void nextTick(focusOverlay);
    } else if (prev) {
      document.body.style.overflow = '';
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  document.body.style.overflow = '';
});
</script>

<template>
  <Transition
    :css="false"
    appear
    @enter="transition.onEnter"
    @leave="transition.onLeave"
  >
    <BaseBackdrop
      v-if="visible"
      ref="overlayRef"
      tint="shade"
      class="z-viewer! p-4 outline-none"
      role="dialog"
      aria-modal="true"
      :aria-label="currentFileLabel"
      tabindex="0"
      @pointermove="onPointerMove"
      @cancel="cancel"
      @keydown="handleKeydown"
    >
      <!-- Turning to another file moves nothing a screen reader follows. -->
      <p class="sr-only" aria-live="polite">{{ currentFileLabel }}</p>

      <div
        class="size-full touch-pan-y"
        @click.self="onBackdropClick"
        @touchstart.passive="gestures.onTouchStart"
        @touchmove="gestures.onTouchMove"
        @touchend="gestures.onTouchEnd"
        @touchcancel="gestures.onTouchEnd"
      >
        <!-- Pushed away as one piece by the downward swipe, so the track
             underneath only ever deals with the horizontal offset. -->
        <div ref="stageRef" data-viewer-stage class="absolute inset-0">
          <!-- Every mounted image keeps its own place on the track, and the
               track is what the gesture and the keyboard move. -->
          <div ref="trackRef" data-viewer-track class="absolute inset-0">
            <div
              v-for="index in slides"
              :key="index"
              class="absolute inset-0"
              :style="slideStyle(index)"
              :aria-hidden="index === currentIndex ? undefined : 'true'"
            >
              <!-- Covers the whole slide, so the zoom scales around the
                   viewport centre. -->
              <div
                v-if="files[index]"
                :data-viewer-slide="index"
                :data-viewer-zoom="index === zoomedIndex ? '' : null"
                class="absolute inset-0 flex items-center justify-center"
                @click.self="onBackdropClick"
              >
                <!-- Office documents are read as the PDF the server converted
                     them to. -->
                <TaskFileViewerPdf
                  v-if="readablePdf(files[index])"
                  :pdf="readablePdf(files[index])!"
                  :file="files[index]"
                  @tap="onContentClick"
                />
                <!-- Until the conversion is done, or if it failed, the
                     document can only be downloaded. -->
                <div
                  v-else-if="files[index].kind === 'document'"
                  class="flex flex-col items-center gap-4 text-white"
                  @click.stop="onContentClick"
                >
                  <span class="block size-48 overflow-hidden rounded-xl">
                    <TaskFileThumbnail :file="files[index]" />
                  </span>
                  <p class="text-sm">
                    {{ conversionStatus(files[index]) }}
                  </p>
                  <TaskFileDownload
                    :file="files[index]"
                    class="bg-transparent text-on-ghost hover-overlay"
                  >
                    <BaseGlass class="-z-2" />
                  </TaskFileDownload>
                </div>
                <div
                  v-else-if="frameSize(index)"
                  :data-viewer-frame="index === currentIndex ? '' : null"
                  class="relative max-w-full max-h-full overflow-hidden rounded-xl"
                  :style="frameStyle(index)"
                  @click.stop="onContentClick"
                >
                  <div
                    :data-viewer-inner="index === currentIndex ? '' : null"
                    class="absolute inset-0"
                  >
                    <img
                      :src="imageUrl(files[index])"
                      class="absolute inset-0 size-full object-contain"
                      draggable="false"
                      :alt="fileName(files[index])"
                      @load="onFullLoad($event, index)"
                    />
                  </div>

                  <!-- Sits on top of the image and outside the counter scaled
                   layer. object-fill, because the frame is squashed onto the
                   tile at that end of the zoom and the two stretches cancel
                   out: the square thumbnail then lands on the tile exactly as
                   the tile draws it. That is what makes the handover
                   invisible. -->
                  <img
                    v-if="thumbSrc(files[index])"
                    :src="thumbSrc(files[index])"
                    :data-viewer-thumb="index === currentIndex ? '' : null"
                    class="absolute inset-0 size-full object-fill transition-opacity duration-200 ease-out"
                    :class="loadedSlides[index] ? 'opacity-0' : 'opacity-100'"
                    draggable="false"
                    aria-hidden="true"
                    alt=""
                  />
                </div>
                <img
                  v-else
                  :src="imageUrl(files[index])"
                  class="max-w-full max-h-full rounded-xl object-contain"
                  draggable="false"
                  :alt="fileName(files[index])"
                  @click.stop="onContentClick"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <Transition
        :css="false"
        @enter="controls.onEnter"
        @leave="controls.onLeave"
      >
        <div
          v-show="controlsVisible"
          data-viewer-controls
          class="fixed inset-0 pointer-events-none"
        >
          <!-- On a phone the close button sits where the thumb reaches it and
               leaves the right corner to the menu. On desktop both sit in the
               top-right corner. -->
          <div
            class="absolute top-[max(--spacing(4),env(safe-area-inset-top))] right-[max(--spacing(4),env(safe-area-inset-right))] left-[max(--spacing(4),env(safe-area-inset-left))] flex items-center justify-between gap-2 md:flex-row-reverse md:justify-start pointer-events-none"
          >
            <div class="pointer-events-auto" data-viewer-control>
              <BaseButton
                variant="glass"
                :icon="CloseIcon"
                :aria-label="t('common.actions.close')"
                @click.stop="cancel"
              />
            </div>

            <div class="flex gap-2">
              <!-- The share sheet also saves the file and prints it. -->
              <div
                v-if="opensFilesNatively"
                class="pointer-events-auto"
                data-viewer-control
              >
                <BaseButton
                  variant="glass"
                  :icon="ShareIcon"
                  :loading="isSharing"
                  :aria-label="t('common.actions.share')"
                  @click.stop="shareCurrent"
                />
              </div>

              <div v-if="menu" class="pointer-events-auto" data-viewer-control>
                <BaseButton
                  variant="glass"
                  :icon="MoreIcon"
                  :aria-label="t('common.actions.more')"
                  @click.stop="openMenu"
                />
              </div>
            </div>
          </div>

          <!-- A pointer has no swipe, so the arrows stay on the desktop. -->
          <div
            v-if="hasPrev"
            class="absolute top-1/2 left-4 -translate-y-1/2 pointer-events-auto max-md:hidden"
            data-viewer-control
          >
            <BaseButton
              variant="glass"
              :icon="ChevronLeftIcon"
              :aria-label="t('tasks.actions.previous_file')"
              @click.stop="track.prev()"
            />
          </div>

          <div
            v-if="hasNext"
            class="absolute top-1/2 right-4 -translate-y-1/2 pointer-events-auto max-md:hidden"
            data-viewer-control
          >
            <BaseButton
              variant="glass"
              :icon="ChevronRightIcon"
              :aria-label="t('tasks.actions.next_file')"
              @click.stop="track.next()"
            />
          </div>

          <div
            class="absolute bottom-[max(--spacing(4),env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 isolate text-on-ghost px-3 py-1 rounded-full text-sm pointer-events-auto"
            data-viewer-control
            @click.stop
          >
            <BaseGlass class="-z-10" />
            <BaseNumericText :value="`${currentIndex + 1} / ${files.length}`" />
          </div>
        </div>
      </Transition>
    </BaseBackdrop>
  </Transition>
</template>
