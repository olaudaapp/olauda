<script setup lang="ts">
import { computed, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { RotateCwSquare, ZoomIn, ZoomOut } from '@lucide/vue';
import { useCropView } from '@/common/composables/useCropView';
import { cropPicture, type LoadedPicture } from '@/common/utils/cropPicture';
import {
  cropFrame,
  maxZoomOf,
  sliderToZoom,
  zoomToSlider,
} from '@/common/utils/cropView';

const props = defineProps<{ picture: LoadedPicture }>();

const { t, locale } = useI18n();

const { naturalWidth, naturalHeight } = props.picture.image;
const frame = cropFrame(naturalWidth, naturalHeight);
const maxZoom = maxZoomOf(naturalWidth, naturalHeight);

const circle = useTemplateRef<HTMLElement>('circle');
const { view, target, angle, quarterTurns, isMoving, zoomTo, turn, handlers } =
  useCropView({ frame, maxZoom, circle: () => circle.value });

// Both layers lie centred on the circle, so one transform places them alike.
// It turns first: the offsets are measured along the picture's own edges.
const pictureStyle = computed(() => {
  const { x, y, zoom } = view.value;
  return {
    width: `calc(var(--crop-size) * ${frame.width})`,
    height: `calc(var(--crop-size) * ${frame.height})`,
    transform: `translate(-50%, -50%) rotate(${angle.value}deg) translate(calc(var(--crop-size) * ${x}), calc(var(--crop-size) * ${y})) scale(${zoom})`,
  };
});

const sliderPosition = computed({
  get: () => zoomToSlider(target.value.zoom, maxZoom),
  set: (position) => zoomTo(sliderToZoom(position, maxZoom)),
});

const zoomText = computed(() =>
  new Intl.NumberFormat(locale.value, { style: 'percent' }).format(
    target.value.zoom,
  ),
);

/** What the circle shows, or will once the picture comes to rest. */
function crop(): Promise<Blob> {
  return cropPicture(
    props.picture.image,
    frame,
    target.value,
    quarterTurns.value,
  );
}

defineExpose({ crop });
</script>

<template>
  <div class="@container select-none">
    <!-- The picture runs out softly into the dialog on every side, so the
         circle is the only shape in it. An application, so that a screen
         reader hands the arrow keys on. -->
    <div
      role="application"
      tabindex="0"
      :aria-label="t('common.picture.crop.move')"
      class="crop-stage relative cursor-grab touch-none overflow-hidden rounded-2xl active:cursor-grabbing"
      v-on="handlers"
    >
      <img
        :src="picture.url"
        alt=""
        draggable="false"
        class="pointer-events-none absolute top-1/2 left-1/2 max-w-none transition-opacity duration-300"
        :class="isMoving ? 'opacity-50' : 'opacity-20'"
        :style="pictureStyle"
      />
      <div
        ref="circle"
        class="absolute top-1/2 left-1/2 size-(--crop-size) -translate-1/2 overflow-hidden rounded-full bg-ghost-hover after:absolute after:inset-0 after:rounded-full after:border after:border-ghost-border"
      >
        <img
          :src="picture.url"
          alt=""
          draggable="false"
          class="pointer-events-none absolute top-1/2 left-1/2 max-w-none bg-white"
          :style="pictureStyle"
        />
      </div>
    </div>

    <div class="mx-auto mt-4 flex max-w-84 items-center gap-3">
      <ZoomOut :size="20" class="shrink-0 text-on-ghost-muted" aria-hidden />
      <BaseSlider
        v-model="sliderPosition"
        :step="0.005"
        :aria-label="t('common.picture.crop.zoom')"
        :aria-valuetext="zoomText"
        class="min-w-0 flex-1"
      />
      <ZoomIn :size="20" class="shrink-0 text-on-ghost-muted" aria-hidden />
      <BaseTooltip :content="t('common.actions.rotate')" placement="top">
        <BaseButton
          :icon="RotateCwSquare"
          :aria-label="t('common.actions.rotate')"
          @click="turn"
        />
      </BaseTooltip>
    </div>
  </div>
</template>

<style scoped>
.crop-stage {
  /* As large as the dialog allows, but low enough to leave its buttons on a
     phone's screen. */
  --crop-size: max(
    10rem,
    min(100cqw - var(--spacing) * 12, 21rem, 100dvh - 25rem)
  );
  --edge: calc(var(--spacing) * 6);

  height: calc(var(--crop-size) + 2 * var(--edge));
  mask:
    linear-gradient(
      to right,
      transparent,
      black var(--edge) calc(100% - var(--edge)),
      transparent
    ),
    linear-gradient(
      transparent,
      black var(--edge) calc(100% - var(--edge)),
      transparent
    );
  mask-composite: intersect;
}
</style>
